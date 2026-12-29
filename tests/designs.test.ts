import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { fakeFirestore } from "./helpers/fakeFirestore";

const h = vi.hoisted(() => ({
  fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>,
  role: "super_admin" as "" | "admin" | "super_admin", drawn: [] as { positions: { customElements: { id: string; text: string }[] }; recipientName: string; fieldValues: Record<string, string>; strict: boolean }[],
  problem: "", whileDrawing: null as null | (() => void),
}));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/requireAdmin", () => {
  const no = (status: number) => ({ ok: false, response: Response.json({ error: "no" }, { status }) });
  const session = () => ({ ok: true, session: { role: h.role, displayName: "Sana", email: "sana@example.com" } });
  return { requireAdmin: async () => (h.role ? session() : no(401)), requireSuperAdmin: async () => (h.role === "super_admin" ? session() : no(403)) };
});
vi.mock("@/lib/templateBytes", () => ({ fetchTemplatePdf: async () => Buffer.from("%PDF") }));
vi.mock("@/lib/certificateRender", () => {
  class RenderProblem extends Error {}
  return { RenderProblem, renderCertificatePdf: async (p: (typeof h.drawn)[number]) => {
    h.whileDrawing?.();
    if (h.problem) throw new RenderProblem(h.problem);
    h.drawn.push(p);
    return new Uint8Array([37, 80, 68, 70]);
  } };
});

import { PUT } from "@/app/api/admin/auto/designs/route";
import { POST } from "@/app/api/admin/auto/designs/sample/route";

const call = (fn: typeof PUT, body: unknown) => fn(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }) as unknown as NextRequest);
const save = (over: Record<string, unknown> = {}) => call(PUT, { kind: "webinar", templateId: "w1", wording: { line: "Attended the webinar", ending: false }, was: { line: "Participated in the webinar", ending: true }, ...over });
const sample = (over: Record<string, unknown> = {}) => call(POST, { kind: "webinar", templateId: "w1", wording: { line: "Attended the webinar", ending: false }, size: "short", ...over });
const box = (sourceField: string) => ({ id: sourceField, text: "", x: 1, y: 1, sourceField });
const signature = { x: 1, y: 1, width: 9, height: 9 };
const needed = [box("Program Title"), box("Signer Name")];
const line = () => (h.fs.docs.get("certificateTemplates/w1") as { positions: { customElements: { id: string; text: string }[] } }).positions.customElements[0].text;
const settings = () => h.fs.docs.get("certSettings/automatic") as { mode: string; slots: Record<string, string> };

beforeEach(() => {
  Object.assign(h, { role: "super_admin", drawn: [], problem: "", whileDrawing: null });
  h.fs = fakeFirestore({
    "certSettings/automatic": { mode: "test", testEmails: ["a@example.com"], slots: { course_completion: "c1" } },
    "certificateTemplates/w1": { name: "Auto - Webinar", forKind: "webinar", pdfBase64: "PDF", positions: { signature, customElements: [
      { id: "wording-line", text: "Participated in the webinar", x: 1, y: 1 }, { id: "wording-ending", text: "demonstrating dedication to accuracy and clinical excellence", x: 1, y: 1 }, ...needed] } },
    "certificateTemplates/own": { name: "Own wording", positions: { signature, customElements: needed } },
    "certificateTemplates/bare": { name: "Bare", positions: { customElements: [] } },
    "certSigners/s1": { name: "Dr Ali", title: "Mentor", pngBase64: Buffer.from([1, 2, 3]).toString("base64") },
  });
});

describe("a sample in the wizard", () => {
  it("prints the wording that is not saved yet, and saves nothing", async () => {
    h.role = "admin";
    const r = await sample();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(h.drawn[0].strict).toBe(true);
    expect(h.drawn[0].positions.customElements.slice(0, 2).map((e) => e.text)).toEqual(["Attended the webinar", ""]);
    expect(h.fs.writes).toEqual([]);
  });
  it("shows short or long text, and the chosen signer", async () => {
    await sample({ signerId: "s1" });
    await sample({ size: "long" });
    expect(h.drawn[0].fieldValues["Signer Name"]).toBe("Dr Ali");
    expect(h.drawn[1].fieldValues["Program Title"].length).toBeGreaterThan(h.drawn[0].fieldValues["Program Title"].length + 20);
    expect(h.drawn[1].recipientName.length).toBeGreaterThan(h.drawn[0].recipientName.length + 10);
    expect(h.drawn[1].fieldValues["Signer Name"]).toBeTruthy();
  });
  it("explains what is wrong", async () => {
    expect((await sample({ wording: { line: "\u{1F389}\u{1F389}\u{1F389}\u{1F389}", ending: false } })).status).toBe(400);
    expect((await sample({ templateId: "bare", wording: undefined })).status).toBe(400);
    expect((await sample({ templateId: "none" })).status).toBe(400);
    expect((await sample({ templateId: "a/b" })).status).toBe(400);
    expect((await sample({ kind: "nope" })).status).toBe(400);
    expect((await call(POST, null)).status).toBe(400);
    h.problem = "\"Attended the webinar\" is too long for its place on the template.";
    const r = await sample();
    expect([r.status, (await r.json()).error]).toEqual([422, h.problem]);
    h.role = "";
    expect((await sample()).status).toBe(401);
  });
});

describe("saving in the wizard", () => {
  it("stores the wording and chooses the design together, and touches nothing else", async () => {
    const r = await save();
    expect(r.status).toBe(200);
    expect((await r.json()).settings.slots).toEqual({ course_completion: "c1", webinar: "w1" });
    expect(line()).toBe("Attended the webinar");
    expect(h.fs.docs.get("certificateTemplates/w1")).toMatchObject({ name: "Auto - Webinar", forKind: "webinar", pdfBase64: "PDF" });
    expect(settings()).toMatchObject({ mode: "test", testEmails: ["a@example.com"], slots: { course_completion: "c1", webinar: "w1" } });
    expect(h.drawn).toHaveLength(2); // short and long, before anything was stored
    const logs = [...h.fs.docs].filter(([k]) => k.startsWith("activity_logs/")).map(([, v]) => v);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ type: "wording_changed", adminName: "Sana", details: "Webinar: “Participated in the webinar” is now “Attended the webinar”, ending removed (Auto - Webinar)" });
  });
  it("is for the main admin only", async () => {
    h.role = "admin";
    expect((await save()).status).toBe(403);
    expect(h.fs.writes).toEqual([]);
  });
  it("saves nothing when a sample cannot be made", async () => {
    h.problem = "too long";
    expect((await save()).status).toBe(422);
    expect(h.fs.writes).toEqual([]);
  });
  it("refuses when someone else changed it, before or during the check", async () => {
    expect((await save({ was: { line: "Something older", ending: true } })).status).toBe(409);
    expect((await save({ was: undefined })).status).toBe(409);
    h.whileDrawing = () => { (h.fs.docs.get("certificateTemplates/w1") as { positions: { signature: object } }).positions.signature = { x: 50, y: 1, width: 9, height: 9 }; };
    expect((await save()).status).toBe(409);
    expect(line()).toBe("Participated in the webinar");
    expect(h.fs.writes).toEqual([]);
  });
  it("sends designs with their own wording to Advanced", async () => {
    const r = await save({ templateId: "own" });
    expect([r.status, (await r.json()).error]).toEqual([400, "This design has its own wording. Choose it under Advanced."]);
  });
  it("refuses a design that lacks something, or wording left out", async () => {
    expect((await save({ templateId: "bare", wording: undefined, was: undefined })).status).toBe(400);
    expect((await save({ wording: undefined })).status).toBe(400);
    expect((await save({ wording: { line: "ab", ending: true } })).status).toBe(400);
    expect(h.fs.writes).toEqual([]);
  });
});
