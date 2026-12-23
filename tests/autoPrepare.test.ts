import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { fakeFirestore } from "./helpers/fakeFirestore";

const h = vi.hoisted(() => ({ fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>, script: null as unknown as import("vitest").Mock<(...a: never[]) => unknown> }));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/appsScript", () => ({ callAppsScript: (...a: never[]) => h.script(...a) }));

import { parsePrepareRequest, prepareProgram, PrepareBusy, type PrepareRequest } from "@/lib/auto/prepare";
import { signBridge } from "@/lib/auto/bridgeAuth";
import * as prepareRoute from "@/app/api/auto/prepare/route";
import * as optionsRoute from "@/app/api/auto/options/route";

const NOW = new Date("2026-12-24T10:00:00Z");
const mod = (n: number, id = `m${n}`) => ({ kind: "module_completion" as const, module: { id, number: n, title: `Topic ${n}` } });
const course = { kind: "course_completion" as const, module: null };
const want = (...items: PrepareRequest["items"]): PrepareRequest => ({ courseId: "c1", programTitle: "Pharmacovigilance", items });
const run = (r: PrepareRequest, now = NOW) =>
  prepareProgram(r, { db: h.fs.db as unknown as Firestore, callScript: h.script as never, editors: async () => ["pz@example.com"], now: () => now });

beforeEach(() => {
  h.fs = fakeFirestore();
  h.script = vi.fn(async (_action: string, p: { spreadsheetId?: string }) => ({ success: true, spreadsheetId: p.spreadsheetId || "sheet1" }));
});

describe("prepareProgram", () => {
  it("makes one Sheet and one hidden list per certificate", async () => {
    const out = await run(want(course, mod(1)));
    expect(out).toEqual({ sheetId: "sheet1", lists: [{ id: "auto_c1_course_completion", tab: "Course" }, { id: "auto_c1_module_completion_m1", tab: "Module 1" }] });
    expect(h.script).toHaveBeenCalledTimes(1);
    expect(h.script).toHaveBeenCalledWith("prepareAutoSheet", { spreadsheetId: "", title: "Pharmacovigilance - Automatic certificates", tabs: ["Course", "Module 1"], editors: ["pz@example.com"] });
    expect(h.fs.docs.get("databases/auto_c1_module_completion_m1")).toEqual({
      name: "Pharmacovigilance - Module 1 - COP", category: "General", subCategory: "Courses", topic: "Pharmacovigilance", description: "",
      participantCount: 0, certificateCount: 0, createdAt: NOW.toISOString(), isLive: false,
      sheetId: "sheet1", sheetTabName: "Module 1", linkedSheet: true, autoKind: "module_completion", autoCourseId: "c1",
    });
  });

  it("changes nothing the second time", async () => {
    const first = await run(want(course));
    const writes = h.fs.writes.length;
    expect(await run(want(course))).toEqual(first);
    expect(h.script).toHaveBeenCalledTimes(1);
    expect(h.fs.writes.length).toBe(writes);
  });

  it("adds a later module to the same Sheet and leaves the old list alone", async () => {
    await run(want(course));
    h.fs.docs.get("databases/auto_c1_course_completion")!.isLive = true;
    await run(want(course, mod(2)));
    expect(h.script).toHaveBeenLastCalledWith("prepareAutoSheet", expect.objectContaining({ spreadsheetId: "sheet1", tabs: ["Module 2"] }));
    expect(h.fs.docs.get("databases/auto_c1_course_completion")!.isLive).toBe(true);
  });

  it("gives two modules with the same number their own tabs", async () => {
    await run(want(mod(3, "a")));
    const out = await run(want(mod(3, "a"), mod(3, "b")));
    expect(out.lists.map((l) => l.tab)).toEqual(["Module 3", "Module 3 (2)"]);
  });

  it("makes one Sheet when two calls arrive together", async () => {
    const both = await Promise.allSettled([run(want(course)), run(want(course))]);
    expect(both.map((b) => b.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((both.find((b) => b.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(PrepareBusy);
    expect(h.script).toHaveBeenCalledTimes(1);
    expect((await run(want(course))).sheetId).toBe("sheet1");
  });

  it("takes over when the first call died half way", async () => {
    h.fs.docs.set("autoPrograms/c1", { leaseUntil: NOW.getTime() + 90_000 });
    await expect(run(want(course))).rejects.toBeInstanceOf(PrepareBusy);
    expect((await run(want(course), new Date(NOW.getTime() + 91_000))).sheetId).toBe("sheet1");
  });

  it("fails when Google answers with an error, and can be tried again at once", async () => {
    h.script.mockResolvedValueOnce({ error: "Unauthorized" });
    await expect(run(want(course))).rejects.toThrow("Unauthorized");
    expect(h.fs.docs.has("databases/auto_c1_course_completion")).toBe(false);
    expect((await run(want(course))).sheetId).toBe("sheet1");
  });

  it("makes a list again, in its old tab, after an admin deleted it", async () => {
    await run(want(course, mod(1)));
    h.fs.docs.delete("databases/auto_c1_module_completion_m1");
    expect((await run(want(mod(1)))).lists).toEqual([{ id: "auto_c1_module_completion_m1", tab: "Module 1" }]);
    expect(h.fs.docs.get("databases/auto_c1_module_completion_m1")).toMatchObject({ sheetId: "sheet1", sheetTabName: "Module 1" });
  });
});

describe("parsePrepareRequest", () => {
  const raw = { courseId: "c1", programTitle: " =Pharma ", items: [{ kind: "workshop" }] };
  it("cleans the title", () => {
    expect(parsePrepareRequest(raw)).toEqual({ ok: true, value: { courseId: "c1", programTitle: "Pharma", items: [{ kind: "workshop", module: null }] } });
  });
  it.each([
    ["nothing", null], ["a bad course id", { ...raw, courseId: "a/b" }], ["no title", { ...raw, programTitle: "" }],
    ["no items", { ...raw, items: [] }], ["an unknown kind", { ...raw, items: [{ kind: "x" }] }],
    ["a module certificate without its module", { ...raw, items: [{ kind: "module_completion" }] }],
    ["the same certificate twice", { ...raw, items: [{ kind: "workshop" }, { kind: "workshop" }] }],
    ["too many items", { ...raw, items: Array.from({ length: 61 }, (_, i) => mod(1, `m${i}`)) }],
  ])("refuses %s", (_, v) => { expect(parsePrepareRequest(v).ok).toBe(false); });
});

describe("the routes", () => {
  const SECRET = "k".repeat(40);
  const signed = (path: string, body: unknown) => {
    const text = JSON.stringify(body);
    const ts = String(Date.now());
    return new Request(`https://x${path}`, { method: "POST", body: text, headers: { "x-pz-timestamp": ts, "x-pz-signature": signBridge(SECRET, ts, path, text) } });
  };
  const box = (sourceField: string) => ({ id: sourceField, text: "", x: 1, y: 1, sourceField });
  beforeEach(() => { vi.stubEnv("CERT_BRIDGE_SECRET", SECRET); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("refuse an unsigned call without reading the database", async () => {
    for (const post of [prepareRoute.POST, optionsRoute.POST]) {
      expect((await post(new Request("https://x/api/auto/prepare", { method: "POST", body: "{}" }))).status).toBe(401);
    }
    expect(h.fs.reads()).toBe(0);
  });
  it("prepare answers 200, 400, 409 and 502", async () => {
    const ask = async (b: unknown) => (await prepareRoute.POST(signed("/api/auto/prepare", b))).status;
    expect(await ask(want(course))).toBe(200);
    expect(await ask({})).toBe(400);
    h.fs.docs.set("autoPrograms/c2", { leaseUntil: Date.now() + 90_000 });
    expect(await ask({ ...want(course), courseId: "c2" })).toBe(409);
    h.script.mockRejectedValueOnce(new Error("down"));
    expect(await ask({ ...want(course), courseId: "c3" })).toBe(502);
  });
  it("options says which kinds are ready and never sends a signature", async () => {
    h.fs = fakeFirestore({
      "certSettings/automatic": { mode: "test", slots: { workshop: "good", webinar: "bare", master: "gone" } },
      "certificateTemplates/good": { positions: { signature: { x: 1, y: 1, width: 9, height: 9 }, customElements: [box("Program Title"), box("Signer Name")] } },
      "certificateTemplates/bare": { positions: {} },
      "certSigners/s1": { name: "Dr Ali", title: "Mentor", pngBase64: "SECRETPNG" },
    });
    const text = await (await optionsRoute.POST(signed("/api/auto/options", {}))).text();
    expect(text).not.toContain("SECRETPNG");
    const out = JSON.parse(text);
    expect(out.mode).toBe("test");
    expect(out.kinds.workshop).toEqual({ ready: true, missing: [] });
    expect(out.kinds.webinar).toEqual({ ready: false, missing: ["Program Title", "Signer Name", "Signature"] });
    expect(out.kinds.master).toEqual({ ready: false, missing: ["Template"] });
    expect(out.kinds.course_completion).toEqual({ ready: false, missing: ["Template"] });
    expect(out.signers).toEqual([{ id: "s1", name: "Dr Ali", title: "Mentor", hasSignature: true }]);
  });
});
