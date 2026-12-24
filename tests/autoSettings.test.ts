import { describe, it, expect, vi, beforeEach } from "vitest";
import { fakeFirestore } from "./helpers/fakeFirestore";
import { fakePng as png, pngChunk } from "./helpers/fakePng";
import { SAMPLE_SIGNATURE_PNG } from "@/lib/auto/samplePng";

const h = vi.hoisted(() => ({ fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>, role: "super_admin" as string | null }));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/requireAdmin", () => {
  const no = (status: number) => ({ ok: false, response: Response.json({ error: "no" }, { status }) });
  return {
    requireAdmin: async () => (h.role ? { ok: true, session: { role: h.role, displayName: "Sana", email: "sana@example.com" } } : no(401)),
    requireSuperAdmin: async () => (h.role === "super_admin" ? { ok: true, session: { role: h.role, displayName: "Sana", email: "sana@example.com" } } : no(h.role ? 403 : 401)),
  };
});

import { emailAllowed, readSettings } from "@/lib/auto/settings";
import { checkSignaturePng, getSigner, listSigners } from "@/lib/auto/signers";
import * as settingsRoute from "@/app/api/admin/auto/settings/route";
import * as logsRoute from "@/app/api/activity-logs/route";
import * as signersRoute from "@/app/api/admin/auto/signers/route";
import type { NextRequest } from "next/server";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const req = (method: string, body?: unknown, query = "") =>
  new Request(`http://x/api${query}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }) as unknown as NextRequest;
const PICTURE = Buffer.from(png()).toString("base64");
const box = (sourceField: string) => ({ id: sourceField, text: "", x: 1, y: 1, sourceField });
const SENDER = "info@pzacademy.pharmacozyme.com";

beforeEach(() => {
  h.role = "super_admin";
  h.fs = fakeFirestore({
    "certificateTemplates/good": { name: "Good", positions: { signature: { x: 1, y: 1, width: 9, height: 9 }, customElements: [box("Program Title"), box("Signer Name")] } },
    "certificateTemplates/bare": { name: "Bare", positions: {} },
    "certSigners/s1": { name: "Dr Ali", title: "Mentor", pngBase64: Buffer.from(png()).toString("base64"), hidden: false },
    "certSigners/old": { name: "Dr Old", title: "", pngBase64: Buffer.from(png()).toString("base64"), hidden: true },
  });
});

describe("readSettings", () => {
  it("is off and empty until someone sets it", () => {
    expect(readSettings(undefined)).toEqual({ mode: "off", testEmails: [], sender: "", slots: {}, bySubCategory: {}, sheetEditors: ["pz.academy9@gmail.com"] });
  });
  it.each(["LIVE", "on", 1, null, true])("treats mode %j as off", (mode) => {
    expect(readSettings({ mode }).mode).toBe("off");
  });
  it("drops slots for kinds that do not exist", () => {
    expect(readSettings({ slots: { workshop: "t1", diploma: "t2", webinar: 5 } }).slots).toEqual({ workshop: "t1" });
  });
});

describe("emailAllowed", () => {
  const s = (mode: string) => readSettings({ mode, testEmails: ["Test@Example.com "] });
  it("never when off", () => { expect(emailAllowed(s("off"), "test@example.com")).toBe(false); });
  it("only listed emails in test", () => {
    expect(emailAllowed(s("test"), " TEST@example.com")).toBe(true);
    expect(emailAllowed(s("test"), "real@example.com")).toBe(false);
  });
  it("everyone when live", () => { expect(emailAllowed(s("live"), "real@example.com")).toBe(true); });
});

describe("signatures", () => {
  it("accepts a small PNG", () => {
    expect(checkSignaturePng(png())).toBeNull();
    expect(checkSignaturePng(new Uint8Array(Buffer.from(SAMPLE_SIGNATURE_PNG, "base64")))).toBeNull();
  });
  it.each([
    ["a JPEG", new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(60).fill(0)])],
    ["a file over 300 KB", png(300, 100, 300 * 1024 + 1)],
    ["a picture over 3000 pixels", png(3001, 100)],
    ["an empty picture", png(0, 100)],
    ["a cut-off file", new Uint8Array(PNG)],
    ["a file cut off in the middle", png().slice(0, 150)],
    ["too many pixels in all", png(2900, 2900)],
    ["a second, hidden size", png(300, 100, 200, [pngChunk("IHDR", Buffer.alloc(13, 0x7f))])],
    ["hidden text before the end", new Uint8Array(Buffer.concat([png().slice(0, -12), pngChunk("iTXt", Buffer.from("x")), pngChunk("IEND")]))],
    ["an end that is not empty", new Uint8Array(Buffer.concat([png().slice(0, -12), pngChunk("IEND", Buffer.from("x"))]))],
    ["a moving picture", png(300, 100, 200, [pngChunk("acTL", Buffer.alloc(8))])],
  ])("refuses %s", (_w, bytes) => { expect(checkSignaturePng(bytes)).toEqual(expect.any(String)); });

  it("lists people without their signature picture or hidden ones", async () => {
    expect(await listSigners()).toEqual([{ id: "s1", name: "Dr Ali", title: "Mentor", hasSignature: true }]);
  });
  it("can still load a hidden signer, so old certificates can be remade", async () => {
    expect((await getSigner("old"))?.png?.length).toBe(200);
    expect(await getSigner("nobody")).toBeNull();
  });
});

describe("the admin routes", () => {
  const put = (patch: Record<string, unknown>) => settingsRoute.PUT(req("PUT", { mode: "off", testEmails: [], sender: SENDER, slots: {}, bySubCategory: {}, sheetEditors: [], ...patch }));

  it("saves good settings", async () => {
    const r = await put({ mode: "test", testEmails: ["a@example.com"], slots: { course_completion: "good" } });
    expect(r.status).toBe(200);
    expect(h.fs.docs.get("certSettings/automatic")).toMatchObject({ mode: "test", slots: { course_completion: "good" } });
  });
  it("refuses a template that lacks something, and says what", async () => {
    const r = await put({ slots: { module_completion: "good" } });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toContain("Module Number, Module Title");
    expect(h.fs.writes).toEqual([]);
  });
  it("refuses a template that is gone", async () => { expect((await put({ slots: { workshop: "gone" } })).status).toBe(400); });
  it("can always be switched off, even when a chosen template was deleted", async () => {
    h.fs.docs.set("certSettings/automatic", { mode: "live", sender: SENDER, slots: { workshop: "gone" } });
    expect((await put({ mode: "off", sender: SENDER, slots: { workshop: "gone" } })).status).toBe(200);
    expect(h.fs.docs.get("certSettings/automatic")!.mode).toBe("off");
  });
  it("changes only what was sent, so an old tab cannot switch it back on", async () => {
    h.fs.docs.set("certSettings/automatic", { mode: "off", testEmails: ["a@example.com"], sender: SENDER, slots: { workshop: "good" }, bySubCategory: { Mentors: "bare" }, sheetEditors: ["b@example.com"] });
    const save = (patch: unknown) => settingsRoute.PUT(req("PUT", patch));
    expect((await save({ slots: { webinar: "good" } })).status).toBe(200);
    expect(await (await save({ testEmails: ["c@example.com"] })).json()).toMatchObject({ settings: { mode: "off", slots: { workshop: "good", webinar: "good" } } });
    await save({ slots: { workshop: "" }, bySubCategory: { Mentors: "" } });
    expect(h.fs.docs.get("certSettings/automatic")).toMatchObject({ mode: "off", testEmails: ["c@example.com"], sender: SENDER, slots: { webinar: "good" }, bySubCategory: {}, sheetEditors: ["b@example.com"] });
    expect(h.fs.docs.get("certSettings/automatic")!.slots).not.toHaveProperty("workshop");
  });
  it("keeps the settings when the request cannot be read", async () => {
    h.fs.docs.set("certSettings/automatic", { mode: "test", sender: SENDER });
    const broken = new Request("http://x/api", { method: "PUT", body: "{" }) as unknown as NextRequest;
    expect((await settingsRoute.PUT(broken)).status).toBe(400);
    expect(h.fs.docs.get("certSettings/automatic")).toEqual({ mode: "test", sender: SENDER });
  });
  it("refuses to go live without a sender, or with one we do not own", async () => {
    expect((await put({ mode: "live", sender: "" })).status).toBe(400);
    expect((await put({ mode: "live", sender: "me@gmail.com" })).status).toBe(400);
  });
  it("lets only the super admin change what is there", async () => {
    h.role = "admin";
    expect((await put({})).status).toBe(403);
    const before = structuredClone(h.fs.docs.get("certSigners/s1"));
    expect((await signersRoute.POST(req("POST", { id: "s1", name: "Dr Ali", title: "", png: PICTURE }))).status).toBe(403);
    expect((await signersRoute.POST(req("POST", { id: null, name: "Dr New", title: "", png: PICTURE }))).status).toBe(403);
    expect((await signersRoute.DELETE(req("DELETE", undefined, "?id=s1"))).status).toBe(403);
    expect((await settingsRoute.GET(req("GET"))).status).toBe(200);
    expect(h.fs.docs.get("certSigners/s1")).toEqual(before);
    expect(h.fs.writes).toEqual([]);
  });
  it("lets staff add a mentor", async () => {
    h.role = "admin";
    expect((await signersRoute.POST(req("POST", { name: "Dr New", title: "", png: PICTURE }))).status).toBe(200);
    expect((await listSigners()).map((s) => s.name)).toEqual(["Dr Ali", "Dr New"]);
  });
  it("does not add the same mentor twice", async () => {
    const add = (name: string) => signersRoute.POST(req("POST", { name, title: "", png: PICTURE }));
    const again = await add("dr. ALI");
    expect(again.status).toBe(409);
    expect((await again.json()).error).toMatch(/already in the list/);
    for (const trick of ["Dr\u200b Al\u200bi", "Dr Ａli", "Dr \u0410li", "Dr Ali\u0301\u034f", "Dr Ali 2"]) {
      expect((await add(trick)).status, trick).toBe(400); // hidden, wide, Russian, stacked marks, digits
    }
    expect((await add("Dr. Zoë O'Neill-Khan (PharmD)")).status).toBe(200);
    for (const same of ["Dr. Zoe O’Neill Khan (PharmD)", "Dr Álí", "Dr Ali’", "Dr & Ali", "Dr'Ali", "Dr A li", "Dr. Zoe ONeillKhan PharmD"]) expect((await add(same)).status, same).toBe(409);
    expect((await add("Dr. Old")).status).toBe(200); // removed before: may come back
    expect((await signersRoute.POST(req("POST", { id: "s1", name: "Dr. Old", title: "" }))).status).toBe(409);
    expect((await signersRoute.POST(req("POST", { id: "s1", name: "Dr. Ali", title: "" }))).status).toBe(200);
  });
  it("does not let staff bring back a mentor the main admin removed", async () => {
    h.role = "admin";
    const r = await signersRoute.POST(req("POST", { name: "dr old", title: "", png: PICTURE }));
    expect(r.status).toBe(403);
    expect((await r.json()).error).toMatch(/was removed/);
    for (const name of ["Dr'Old", "Dr O ld", "Dr Öld", "Dr Øld"]) {
      expect((await signersRoute.POST(req("POST", { name, title: "", png: PICTURE }))).status, name).toBe(403);
    }
    expect(h.fs.writes).toEqual([]);
  });
  it("does not let anyone type signature lines into the history", async () => {
    const log = (type: string) => logsRoute.POST(req("POST", { type, count: 1, details: "x" }));
    expect((await log("signature_changed")).status).toBe(400);
    expect((await log("email_sent")).status).toBe(200);
    expect(h.fs.writes).toHaveLength(1);
  });
  it("writes down who added, changed or removed a signature, never the picture", async () => {
    await signersRoute.POST(req("POST", { name: "Dr New", title: "", png: PICTURE }));
    await signersRoute.POST(req("POST", { id: "s1", name: "Dr Ali", title: "Lead" }));
    await signersRoute.POST(req("POST", { id: "s1", name: "Dr Ali", title: "Lead", png: PICTURE }));
    await signersRoute.DELETE(req("DELETE", undefined, "?id=s1"));
    const logs = [...h.fs.docs].filter(([k]) => k.startsWith("activity_logs/")).map(([, v]) => v);
    expect(logs.map((l) => l.details)).toEqual([
      "Added Dr New and their signature", "Changed the details of Dr Ali", "Changed the signature of Dr Ali", "Removed Dr Ali",
    ]);
    for (const l of logs) expect(l).toMatchObject({ type: "signature_changed", adminName: "Sana", adminEmail: "sana@example.com", count: 1 });
    expect(JSON.stringify(logs)).not.toContain(PICTURE.slice(0, 20));
  });
  it("shows nothing to someone who is not signed in", async () => {
    h.role = null;
    expect((await settingsRoute.GET(req("GET"))).status).toBe(401);
    expect((await signersRoute.GET(req("GET", undefined, "?id=s1"))).status).toBe(401);
    expect(h.fs.reads()).toBe(0);
  });
  it("never lets a signature picture be cached", async () => {
    const r = await signersRoute.GET(req("GET", undefined, "?id=s1"));
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
  it("adds a signer, and hides instead of deleting", async () => {
    const r = await signersRoute.POST(req("POST", { name: " Dr  Sana ", title: "Mentor", png: Buffer.from(png()).toString("base64") }));
    expect(r.status).toBe(200);
    expect((await listSigners()).map((s) => s.name)).toEqual(["Dr Ali", "Dr Sana"]);
    await signersRoute.DELETE(req("DELETE", undefined, "?id=s1"));
    expect((await listSigners()).map((s) => s.name)).toEqual(["Dr Sana"]);
    expect(h.fs.docs.get("certSigners/s1")).toMatchObject({ hidden: true });
  });
  it("changes a signer's title without needing the picture again", async () => {
    await signersRoute.POST(req("POST", { id: "s1", name: "Dr Ali", title: "Lead mentor" }));
    expect((await getSigner("s1"))).toMatchObject({ title: "Lead mentor" });
    expect((await getSigner("s1"))?.png?.length).toBe(200);
  });
});
