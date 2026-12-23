import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Checks that a call really comes from the academy. Both apps hold the same
 * CERT_BRIDGE_SECRET; the academy signs the time, the address and the body, so a
 * caught request cannot be changed, sent elsewhere or used later.
 */
const MAX_AGE_MS = 5 * 60_000;
const MIN_SECRET = 32;

export function signBridge(secret: string, timestamp: string, path: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${path}.${body}`).digest("hex");
}

const refuse = () => ({ ok: false as const, response: Response.json({ error: "Unauthorized" }, { status: 401 }) });

export async function readBridgeRequest(
  req: Request,
  now: number = Date.now()
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const secret = process.env.CERT_BRIDGE_SECRET ?? "";
  if (secret.length < MIN_SECRET) {
    console.error("CERT_BRIDGE_SECRET is not set or too short: automatic certificate calls are refused.");
    return refuse();
  }
  const timestamp = req.headers.get("x-pz-timestamp") ?? "";
  if (!/^\d{1,15}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > MAX_AGE_MS) return refuse();

  const text = await req.text();
  const expected = Buffer.from(signBridge(secret, timestamp, new URL(req.url).pathname, text));
  const given = Buffer.from(req.headers.get("x-pz-signature") ?? "");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return refuse();

  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, response: Response.json({ error: "The request is not valid JSON." }, { status: 400 }) };
  }
}
