import { describe, it, expect, beforeEach } from "vitest";
import { issueCertificate, type AutoRecord, type IssueDeps } from "@/lib/auto/issue";
import { readSettings } from "@/lib/auto/settings";
import { RenderProblem } from "@/lib/certificateRender";
import type { IssueRequest } from "@/lib/auto/types";
import type { SendOutcome } from "@/lib/emailSend";

const req = (o: Partial<IssueRequest> = {}): IssueRequest => ({
  kind: "workshop", courseId: "c1", personId: "p1", programTitle: "Pharma", module: null, masterTitle: "", quizPlace: "", batch: "",
  studentName: "Ayesha Khan", email: "ayesha@example.com", signerId: "s1", allowResend: false, ...o,
});
const SETTINGS = { mode: "live", sender: "info@pzacademy.pharmacozyme.com", slots: { workshop: "t1" } };

/** The real maker with pretend services. `fail` makes a step throw. */
function world() {
  const w = {
    calls: [] as string[], now: 1_000_000, settings: readSettings(SETTINGS), store: new Map<string, AutoRecord>(),
    fail: {} as Record<string, Error | undefined>, outcome: "sent" as SendOutcome, png: new Uint8Array([1]) as Uint8Array | null, signer: true,
    missingList: false, missingStart: false, deleted: false, stateWhenSending: "", live: undefined as boolean | undefined, templates: [] as string[],
  };
  const step = (name: string) => { w.calls.push(name); if (w.fail[name]) throw w.fail[name]; };
  const deps: IssueDeps = {
    now: () => new Date(w.now),
    settings: async () => w.settings,
    signer: async () => (w.signer ? { name: "Dr Ali", title: "", png: w.png } : null),
    claim: async (r, key) => {
      step("claim");
      if (w.missingList) return { missingList: true };
      if (w.missingStart) return { missingStart: true };
      const old = w.store.get(key);
      if (old && old.leaseUntil > w.now) return { busy: true };
      const record: AutoRecord = old ?? {
        key, request: r, databaseId: "d1", certId: `PZ-${w.store.size + 1}`, issueDate: "December 24, 2026", templateId: "",
        driveLink: "", driveFileId: "", sheetDone: false, emailState: "none", leaseUntil: 0,
      };
      w.store.set(key, { ...record, leaseUntil: w.now + 90_000 });
      return { record: w.store.get(key)!, deleted: w.deleted };
    },
    save: async (key, patch) => { w.store.set(key, { ...w.store.get(key)!, ...patch }); },
    render: async (_, templateId) => { step("render"); w.templates.push(templateId); return new Uint8Array([9]); },
    uploadDrive: async () => { step("drive"); return { link: "https://drive/x", fileId: "f1" }; },
    sendEmail: async (rec) => { w.stateWhenSending = w.store.get(rec.key)!.emailState; step("email"); return { outcome: w.outcome, detail: "Email detail." }; },
    markIssued: async (_, live) => { step("mark"); w.live = live; },
    writeSheet: async () => { step("sheet"); },
  };
  const run = (o: Partial<IssueRequest> = {}) => { w.calls = []; return issueCertificate(req(o), deps); };
  const record = () => [...w.store.values()][0];
  return { w, run, record };
}
let t: ReturnType<typeof world>;
beforeEach(() => { t = world(); });

describe("making one certificate", () => {
  it("does every step once, in order", async () => {
    const out = await t.run();
    expect(t.w.calls).toEqual(["claim", "render", "drive", "email", "mark", "sheet"]);
    expect(out).toMatchObject({ status: "done", certId: "PZ-1", steps: { drive: true, sheet: true, email: "sent" }, reason: "" });
    expect(out.url).toContain("PZ-1");
    expect(t.w.live).toBe(true);
    expect(t.record().leaseUntil).toBe(0);
  });
  it("makes nothing the second time", async () => {
    await t.run();
    expect(await t.run()).toMatchObject({ status: "done", certId: "PZ-1" });
    expect(t.w.calls).toEqual(["claim"]);
  });
  it("marks the email as being sent before sending it", async () => {
    await t.run();
    expect(t.w.stateWhenSending).toBe("sending");
  });
  it("does not publish the list in test mode", async () => {
    t.w.settings = readSettings({ ...SETTINGS, mode: "test", testEmails: ["ayesha@example.com"] });
    expect((await t.run()).status).toBe("done");
    expect(t.w.live).toBe(false);
  });
});

describe("refusing before anything is written", () => {
  it.each([["off", { mode: "off" }], ["test, email not listed", { mode: "test", testEmails: ["other@example.com"] }]])("mode %s", async (_, s) => {
    t.w.settings = readSettings({ ...SETTINGS, ...s });
    expect((await t.run()).status).toBe("refused");
    expect(t.w.calls).toEqual([]);
  });
  it.each([
    ["no template", () => { t.w.settings = readSettings({ ...SETTINGS, slots: {} }); }],
    ["no sender", () => { t.w.settings = readSettings({ ...SETTINGS, sender: "" }); }],
    ["no signer", () => { t.w.signer = false; }],
    ["no signature", () => { t.w.png = null; }],
  ])("%s", async (_, arrange) => {
    arrange();
    const out = await t.run();
    expect(out.status).toBe("needs_you");
    expect(out.reason).not.toBe("");
    expect(t.w.calls).toEqual([]);
  });
  it("test mode, when the saved email is not the one in the request", async () => {
    t.w.outcome = "limit";
    await t.run({ email: "real@example.com" }); // saved while live
    t.w.settings = readSettings({ ...SETTINGS, mode: "test", testEmails: ["ayesha@example.com"] });
    expect((await t.run()).status).toBe("refused");
    expect(t.w.calls).toEqual(["claim"]);
    expect(t.record().leaseUntil).toBe(0);
  });
  it("a course that was never set up", async () => {
    t.w.missingList = true;
    expect((await t.run()).status).toBe("needs_you");
    expect(t.w.calls).toEqual(["claim"]);
  });
  it("a batch that does not say how its numbers start", async () => {
    t.w.missingStart = true;
    expect(await t.run()).toMatchObject({ status: "needs_you", reason: expect.stringMatching(/numbers start/) });
    expect(t.w.calls).toEqual(["claim"]);
  });
  it("someone else is making it", async () => {
    await t.run();
    t.record().leaseUntil = t.w.now + 1;
    expect(await t.run()).toMatchObject({ status: "retry", reason: "Already being made" });
  });
});

describe("when a step fails", () => {
  it("Drive: no email goes out, and the next call finishes with the same ID", async () => {
    t.w.fail.drive = new Error("secret detail");
    const out = await t.run();
    expect(out).toMatchObject({ status: "retry", certId: "PZ-1", steps: { drive: false, sheet: false, email: "none" } });
    expect(out.reason).not.toContain("secret detail");
    expect(t.w.calls).not.toContain("email");
    expect(t.record().leaseUntil).toBe(0);
    t.w.fail = {};
    expect(await t.run()).toMatchObject({ status: "done", certId: "PZ-1" });
  });
  it("Sheet: the email still goes, and the next call writes only the Sheet", async () => {
    t.w.fail.sheet = new Error("x");
    expect(await t.run()).toMatchObject({ status: "retry", steps: { drive: true, sheet: false, email: "sent" } });
    t.w.fail = {};
    expect((await t.run()).status).toBe("done");
    expect(t.w.calls).toEqual(["claim", "mark", "sheet"]);
  });
  it.each([[false, "needs_you"], [true, "retry"]] as const)("a drawing problem with retry %s", async (retry, status) => {
    t.w.fail.render = new RenderProblem("The title is too long.", retry);
    expect(await t.run()).toMatchObject({ status, reason: "The title is too long." });
  });
});

describe("the email", () => {
  it("unsure: is never sent again by itself, only when an admin says so", async () => {
    t.w.outcome = "unsure";
    expect(await t.run()).toMatchObject({ status: "email_unsure", steps: { drive: true, sheet: true, email: "unsure" } });
    t.w.outcome = "sent";
    expect((await t.run()).status).toBe("email_unsure");
    expect(t.w.calls).not.toContain("email");
    expect((await t.run({ allowResend: true })).status).toBe("done");
    expect(t.w.calls.filter((c) => c === "email")).toHaveLength(1);
    await t.run({ allowResend: true });
    expect(t.w.calls).not.toContain("email");
  });
  it("a sender that crashed is treated as unsure", async () => {
    t.w.fail.email = new Error("boom");
    expect((await t.run()).status).toBe("email_unsure");
  });
  it("a call that died while sending is unsure, not sent again", async () => {
    await t.run();
    Object.assign(t.record(), { emailState: "sending", sheetDone: false, leaseUntil: t.w.now - 1 });
    expect((await t.run()).status).toBe("email_unsure");
    expect(t.w.calls).toEqual(["claim", "mark", "sheet"]);
  });
  it("a resend that died while sending is not repeated by the same request", async () => {
    await t.run();
    Object.assign(t.record(), { emailState: "sending", sheetDone: false, leaseUntil: t.w.now - 1 });
    expect((await t.run({ allowResend: true })).status).toBe("email_unsure");
    expect(t.w.calls).not.toContain("email");
  });
  it("daily limit: waits, then sends and corrects the Sheet", async () => {
    t.w.outcome = "limit";
    expect(await t.run()).toMatchObject({ status: "retry", steps: { sheet: true, email: "limit" }, reason: "Email detail." });
    t.w.outcome = "sent";
    expect((await t.run()).status).toBe("done");
    expect(t.w.calls).toEqual(["claim", "render", "email", "mark", "sheet"]);
  });
  it("uses the design the Drive file was made with, even if the template was changed since", async () => {
    t.w.outcome = "limit";
    await t.run();
    t.w.settings = readSettings({ ...SETTINGS, slots: { workshop: "t2" } });
    await t.run();
    expect(t.w.templates).toEqual(["t1", "t1"]);
  });
  it("refused: needs an admin", async () => {
    t.w.outcome = "refused";
    expect(await t.run()).toMatchObject({ status: "needs_you", steps: { sheet: true, email: "refused" }, reason: "Email detail." });
  });
});

describe("a certificate an admin deleted", () => {
  it("stays done when it was finished", async () => {
    await t.run();
    t.w.deleted = true;
    expect((await t.run()).status).toBe("done");
    expect(t.w.calls).toEqual(["claim"]);
  });
  it("is not emailed when it was not finished", async () => {
    t.w.outcome = "limit";
    await t.run();
    t.w.deleted = true;
    expect((await t.run()).status).toBe("needs_you");
    expect(t.w.calls).toEqual(["claim"]);
  });
});
