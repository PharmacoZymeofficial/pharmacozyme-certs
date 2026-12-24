import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { fakeFirestore } from "./helpers/fakeFirestore";

const h = vi.hoisted(() => ({
  fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>,
  signedIn: true, drawn: [] as Record<string, unknown>[], problem: "",
}));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/requireAdmin", () => ({
  requireAdmin: async () => (h.signedIn ? { ok: true, session: { role: "admin" } } : { ok: false, response: Response.json({}, { status: 401 }) }),
}));
vi.mock("@/lib/templateBytes", () => ({ fetchTemplatePdf: async () => Buffer.from("%PDF") }));
vi.mock("@/lib/certificateRender", () => {
  class RenderProblem extends Error {}
  return {
    RenderProblem,
    renderCertificatePdf: async (p: Record<string, unknown>) => {
      if (h.problem) throw new RenderProblem(h.problem);
      h.drawn.push(p);
      return new Uint8Array([37, 80, 68, 70]);
    },
  };
});

import { POST } from "@/app/api/admin/auto/signers/sample/route";

const png = Buffer.alloc(200);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
png.writeUInt32BE(300, 16); png.writeUInt32BE(100, 20);
const PICTURE = png.toString("base64");
const box = (sourceField: string) => ({ id: sourceField, text: "", x: 1, y: 1, sourceField });
const sample = (body: unknown) => POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }) as unknown as NextRequest);

beforeEach(() => {
  h.signedIn = true; h.drawn = []; h.problem = "";
  h.fs = fakeFirestore({
    "certSettings/automatic": { mode: "off", slots: { course_completion: "t1" } },
    "certificateTemplates/t1": { positions: { signature: { x: 1, y: 1, width: 9, height: 9 }, customElements: [box("Program Title"), box("Signer Name")] } },
    "certSigners/s1": { name: "Dr Ali", title: "Mentor", pngBase64: Buffer.from([1, 2, 3]).toString("base64"), hidden: false },
  });
});

describe("a sample certificate before saving", () => {
  it("prints the new name and signature, and saves nothing", async () => {
    const r = await sample({ name: " Dr New ", title: "Course Instructor", png: PICTURE });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(h.drawn[0]).toMatchObject({ strict: true, fieldValues: { "Signer Name": "Dr New", "Signer Title": "Course Instructor" } });
    expect(Buffer.from(h.drawn[0].signaturePng as Uint8Array).equals(png)).toBe(true);
    expect(h.fs.writes).toEqual([]);
  });
  it("uses the saved signature when only the name changes", async () => {
    expect((await sample({ id: "s1", name: "Dr Ali Khan", title: "" })).status).toBe(200);
    expect([...(h.drawn[0].signaturePng as Uint8Array)]).toEqual([1, 2, 3]);
    expect(h.drawn[0].fieldValues).toMatchObject({ "Signer Name": "Dr Ali Khan" });
  });
  it("works with only a module template, and says so when there is none", async () => {
    const fields = ["Program Title", "Module Number", "Module Title", "Signer Name"].map(box);
    h.fs.docs.set("certificateTemplates/m1", { positions: { signature: { x: 1, y: 1, width: 9, height: 9 }, customElements: fields } });
    h.fs.docs.set("certSettings/automatic", { slots: { module_completion: "m1" } });
    expect((await sample({ name: "Dr New", png: PICTURE })).status).toBe(200);
    expect(h.drawn[0].fieldValues).toMatchObject({ "Module Number": "12" });
    h.fs.docs.delete("certSettings/automatic");
    const r = await sample({ name: "Dr New", png: PICTURE });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/no template/i);
  });
  it("explains what cannot be printed", async () => {
    h.problem = "Signer Name is too long for the template.";
    const r = await sample({ name: "Dr New", png: PICTURE });
    expect(r.status).toBe(422);
    expect((await r.json()).error).toBe(h.problem);
  });
  it("refuses a missing name or picture, and anyone not signed in", async () => {
    expect((await sample({ name: "", png: PICTURE })).status).toBe(400);
    expect((await sample({ name: "Dr New" })).status).toBe(400);
    expect((await sample({ name: "Dr New", id: "a/b" })).status).toBe(400);
    expect((await sample({ name: "Dr New", png: Buffer.from("<svg>").toString("base64") })).status).toBe(400);
    expect((await sample(null)).status).toBe(400);
    const reads = h.fs.reads();
    h.signedIn = false;
    expect((await sample({ name: "Dr New", png: PICTURE })).status).toBe(401);
    expect(h.fs.reads()).toBe(reads);
    expect(h.drawn).toEqual([]);
  });
});
