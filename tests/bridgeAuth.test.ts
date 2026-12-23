import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHmac } from "node:crypto";
import { readBridgeRequest, signBridge } from "@/lib/auto/bridgeAuth";

const SECRET = "s".repeat(40);
const NOW = 1_800_000_000_000;
const PATH = "/api/auto/issue";
const BODY = JSON.stringify({ kind: "workshop" });

function call(o: { body?: string; path?: string; ts?: string | null; sig?: string | null } = {}) {
  const ts = o.ts === undefined ? String(NOW) : o.ts;
  const sig = o.sig === undefined ? signBridge(SECRET, ts ?? "", PATH, BODY) : o.sig;
  const headers = new Headers();
  if (ts !== null) headers.set("x-pz-timestamp", ts);
  if (sig !== null) headers.set("x-pz-signature", sig);
  return readBridgeRequest(new Request(`https://x${o.path ?? PATH}`, { method: "POST", body: o.body ?? BODY, headers }), NOW);
}

beforeEach(() => { vi.stubEnv("CERT_BRIDGE_SECRET", SECRET); });
afterEach(() => { vi.unstubAllEnvs(); });

describe("signed calls from the academy", () => {
  it("signs timestamp.path.body with HMAC-SHA256, in hex", () => {
    expect(signBridge(SECRET, "1", "/p", "b")).toBe(createHmac("sha256", SECRET).update("1./p.b").digest("hex"));
  });
  it("accepts a good request", async () => {
    expect(await call()).toEqual({ ok: true, body: { kind: "workshop" } });
  });

  const signedAt = (ms: number) => ({ ts: String(NOW + ms), sig: signBridge(SECRET, String(NOW + ms), PATH, BODY) });
  it.each([
    ["a changed body", { body: `${BODY} ` }],
    ["another address", { path: "/api/auto/prepare" }],
    ["6 minutes old", signedAt(-6 * 60_000)],
    ["6 minutes ahead", signedAt(6 * 60_000)],
    ["no timestamp", { ts: null }],
    ["a timestamp that is not a number", { ts: "NaN", sig: signBridge(SECRET, "NaN", PATH, BODY) }],
    ["no signature", { sig: null }],
    ["a short signature", { sig: "ab" }],
  ])("refuses %s, without saying why", async (_, o) => {
    const r = await call(o);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.response.status).toBe(401);
    expect(await r.response.json()).toEqual({ error: "Unauthorized" });
  });

  it.each(["", "short"])("refuses everything when the secret is %j", async (secret) => {
    vi.stubEnv("CERT_BRIDGE_SECRET", secret);
    const r = await call({ sig: signBridge(secret || "x", String(NOW), PATH, BODY) });
    expect(!r.ok && r.response.status).toBe(401);
  });
  it("answers 400 to a signed body that is not JSON", async () => {
    const r = await call({ body: "{", sig: signBridge(SECRET, String(NOW), PATH, "{") });
    expect(!r.ok && r.response.status).toBe(400);
  });
});
