import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fakeFirestore } from "./helpers/fakeFirestore";

type Fn = import("vitest").Mock<(...a: never[]) => unknown>;
const h = vi.hoisted(() => ({
  fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>,
  script: null as unknown as Fn, changed: [] as string[], mails: [] as Record<string, unknown>[], outcome: "sent", drawn: [] as Record<string, unknown>[],
}));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/appsScript", () => ({ appsScriptConfigured: () => true, callAppsScript: (...a: never[]) => h.script(...a) }));
vi.mock("@/lib/nameIndex", () => ({ namesChanged: (id: string) => { h.changed.push(id); } }));
vi.mock("@/lib/templateBytes", () => ({ fetchTemplatePdf: async () => Buffer.from("%PDF-template") }));
vi.mock("@/lib/certificateRender", async (real) => ({
  ...(await real<typeof import("@/lib/certificateRender")>()),
  renderCertificatePdf: async (p: Record<string, unknown>) => { h.drawn.push(p); return new Uint8Array([37, 80, 68, 70]); },
}));
vi.mock("@/lib/emailSend", async (real) => ({
  ...(await real<typeof import("@/lib/emailSend")>()),
  sendCertificateEmail: async (p: Record<string, unknown>) => { h.mails.push(p); return { outcome: h.outcome, detail: "" }; },
}));

import { createIssueDeps } from "@/lib/auto/issueDeps";
import { issueKey, type IssueRequest } from "@/lib/auto/types";
import { signBridge } from "@/lib/auto/bridgeAuth";
import { issueCertificate } from "@/lib/auto/issue";
import { deleteCertificateCascade } from "@/lib/certCascade";
import * as issueRoute from "@/app/api/auto/issue/route";
import * as previewRoute from "@/app/api/auto/preview/route";
import * as sampleRoute from "@/app/api/auto/sample/route";

const r: IssueRequest = {
  kind: "module_completion", courseId: "c1", personId: "p1", programTitle: "Pharmacovigilance", module: { id: "m1", number: 1, title: "Signals" },
  masterTitle: "", quizPlace: "", batch: "", studentName: "Ayesha <b>Khan", email: "ayesha@example.com", signerId: "s1", allowResend: false, idStart: "PZ-PV-B1",
};
const LIST = "auto_c1_module_completion_m1";
const KEY = issueKey(r);
const COUNTER = "certCounters/PZ-PV-B1-M1-COP";
const REC = `autoCertificates/${KEY}`, PART = `databases/${LIST}/participants/${KEY}`, CERT = `certificates/${KEY}`;
const doc = (p: string) => h.fs.docs.get(p)!;
const box = (sourceField: string) => ({ id: sourceField, text: "", x: 1, y: 1, sourceField });
const good = { signature: { x: 1, y: 1, width: 9, height: 9 }, customElements: ["Program Title", "Module Number", "Module Title", "Signer Name"].map(box) };

let now = 0;
const deps = () => createIssueDeps(() => new Date(now));
async function claimed(over: Partial<IssueRequest> = {}) {
  const c = await deps().claim({ ...r, ...over }, KEY);
  if (!("record" in c)) throw new Error("not claimed");
  return c.record;
}

beforeEach(() => {
  now = Date.parse("2026-12-24T20:00:00Z"); // already the 25th in Karachi
  Object.assign(h, { changed: [], mails: [], drawn: [], outcome: "sent" });
  h.script = vi.fn(async (action: string) => action === "uploadPDF"
    ? { success: true, fileId: "f1", webContentLink: "https://drive.google.com/f1", folderId: "fold1", folderUrl: "https://drive.google.com/fold1" }
    : { success: true }) as unknown as Fn;
  h.fs = fakeFirestore({
    [`databases/${LIST}`]: { name: "Pharmacovigilance - Module 1 - COP", category: "General", subCategory: "Courses", topic: "Pharmacovigilance", sheetId: "sheet1", sheetTabName: "Module 1", linkedSheet: true, isLive: false },
    "certSigners/s1": { name: "Dr Ali", title: "Mentor", pngBase64: "iVBO" },
    "certSigners/gone": { name: "Dr Old", title: "", pngBase64: "iVBO", hidden: true },
    "certificateTemplates/t1": { name: "Module design", positions: good },
    "certificateTemplates/broken": { name: "Broken", positions: { customElements: [] } },
    "certSettings/automatic": { mode: "test", testEmails: ["ayesha@example.com"], sender: "info@pzacademy.pharmacozyme.com", slots: { module_completion: "t1" } },
  });
});

describe("claim", () => {
  it("writes the record, the participant and the certificate together", async () => {
    const rec = await claimed();
    expect(rec).toMatchObject({ key: KEY, databaseId: LIST, issueDate: "December 25, 2026", emailState: "none", sheetDone: false, driveFileId: "" });
    expect(rec.certId).toBe("PZ-PV-B1-M1-COP-001");
    expect(h.fs.writes.sort()).toEqual([REC, PART, CERT, COUNTER].sort());
    expect(doc(PART)).toMatchObject({
      name: "Ayesha <b>Khan", email: "ayesha@example.com", certificateId: rec.certId, status: "generated", issueDate: "December 25, 2026",
      driveLink: "", emailSent: false, signerId: "s1", customFields: {}, auto: true,
      autoFields: { "Program Title": "Pharmacovigilance", "Module Number": "1", "Module Title": "Signals", "Signer Name": "Dr Ali", "Signer Title": "Mentor", "Issue Date": "December 25, 2026" },
    });
    expect(doc(PART).certificateUrl).toContain(rec.certId);
    expect(doc(CERT)).toMatchObject({
      uniqueCertId: rec.certId, recipientName: "Ayesha <b>Khan", recipientEmail: "ayesha@example.com", category: "General", subCategory: "Courses",
      topic: "Pharmacovigilance", certType: "Pharmacovigilance", issueDate: "December 25, 2026", status: "generated", databaseId: LIST, participantId: KEY, auto: true,
    });
    expect(h.changed).toEqual([LIST]);
  });
  it("uses the batch's own list, and its Sheet and tab", async () => {
    const own = "auto_b1_module_completion_m1";
    h.fs.docs.set(`databases/${own}`, { ...doc(`databases/${LIST}`), sheetId: "batchSheet", sheetTabName: "COP M1" });
    const rec = await claimed({ batchId: "b1" });
    expect(rec.databaseId).toBe(own);
    expect(h.fs.docs.has(PART)).toBe(false);
    await deps().writeSheet(rec);
    expect(h.script).toHaveBeenCalledWith("upsertRow", expect.objectContaining({ spreadsheetId: "batchSheet", tabName: "COP M1", matchBy: "certificateId" }));
  });
  it("is busy for 90 seconds, then gives the same certificate back", async () => {
    const rec = await claimed();
    now += 89_000;
    expect(await deps().claim(r, KEY)).toEqual({ busy: true });
    now += 2_000;
    expect((await claimed()).certId).toBe(rec.certId);
  });
  it("gives one certificate when two calls arrive together", async () => {
    const out = await Promise.all([deps().claim(r, KEY), deps().claim(r, KEY)]);
    expect(out.filter((o) => "busy" in o)).toHaveLength(1);
  });
  it("says when the course was never set up", async () => {
    h.fs.docs.delete(`databases/${LIST}`);
    expect(await deps().claim(r, KEY)).toEqual({ missingList: true });
    expect(h.fs.writes).toEqual([]);
  });
  it("takes a corrected name while there is no PDF yet, everywhere", async () => {
    await claimed();
    now += 91_000;
    expect((await claimed({ studentName: "Ayesha Khan" })).request.studentName).toBe("Ayesha Khan");
    expect(doc(PART).name).toBe("Ayesha Khan");
    expect(doc(CERT).recipientName).toBe("Ayesha Khan");
  });
  it("once the PDF exists, takes only a corrected email, and none after it was sent", async () => {
    await claimed();
    Object.assign(doc(REC), { driveFileId: "f1", leaseUntil: 0, emailState: "refused" });
    const rec = await claimed({ studentName: "Other", email: "new@example.com" });
    expect(rec.request).toMatchObject({ studentName: "Ayesha <b>Khan", email: "new@example.com" });
    expect(doc(PART)).toMatchObject({ name: "Ayesha <b>Khan", email: "new@example.com" });
    Object.assign(doc(REC), { leaseUntil: 0, emailState: "sent" });
    expect((await claimed({ email: "third@example.com" })).request.email).toBe("new@example.com");
  });
  it("does not bring back a participant an admin deleted", async () => {
    await claimed();
    h.fs.docs.delete(PART); h.fs.docs.delete(CERT); doc(REC).leaseUntil = 0;
    expect(await deps().claim(r, KEY)).toMatchObject({ deleted: true });
    expect(h.fs.docs.has(PART)).toBe(false);
    expect(h.fs.docs.has(CERT)).toBe(false);
  });
});

describe("the certificate number", () => {
  const give = async (personId: string, over: Partial<IssueRequest> = {}) => {
    const q = { ...r, personId, ...over };
    const c = await deps().claim(q, issueKey(q));
    if (!("record" in c)) throw new Error(JSON.stringify(c));
    return c.record.certId;
  };
  const list = (kind: string) => h.fs.docs.set(`databases/auto_c1_${kind}`, { ...doc(`databases/${LIST}`) });

  it("counts up, also for certificates made at the same moment", async () => {
    expect(await Promise.all(["a", "b", "c"].map((p) => give(p)))).toEqual(["PZ-PV-B1-M1-COP-001", "PZ-PV-B1-M1-COP-002", "PZ-PV-B1-M1-COP-003"]);
  });
  it("counts each kind of certificate apart", async () => {
    for (const k of ["course_completion", "excellence", "master"]) list(k);
    await give("a");
    expect(await give("a", { kind: "course_completion", module: null })).toBe("PZ-PV-B1-COP-001");
    expect(await give("a", { kind: "excellence", module: null })).toBe("PZ-PV-B1-COE-001");
    expect(await give("a", { kind: "master", module: null, masterTitle: "Master" })).toBe("PZ-PV-B1-MOP-001");
  });
  it("goes on after the numbers of certificates made by hand", async () => {
    for (let n = 1; n <= 37; n++) h.fs.docs.set(`databases/byhand/participants/x${n}`, { certificateId: `PZ-PV-B1-M1-COP-${String(n).padStart(3, "0")}` });
    expect(await give("a")).toBe("PZ-PV-B1-M1-COP-038");
    expect(await give("b")).toBe("PZ-PV-B1-M1-COP-039");
  });
  it("skips a number that only the certificates collection knows", async () => {
    h.fs.docs.set("certificates/old", { uniqueCertId: "PZ-PV-B1-M1-COP-001" });
    expect(await give("a")).toBe("PZ-PV-B1-M1-COP-002");
  });
  it("does not use the number of a deleted certificate again", async () => {
    await claimed();
    h.fs.docs.delete(PART); h.fs.docs.delete(CERT); h.fs.docs.delete(REC);
    expect(await give("b")).toBe("PZ-PV-B1-M1-COP-002");
  });
  it("writes four digits after 999", async () => {
    h.fs.docs.set(COUNTER, { last: 999 });
    expect(await give("a")).toBe("PZ-PV-B1-M1-COP-1000");
  });
  it("makes nothing without a start, and never a random number", async () => {
    const old = { ...r }; delete old.idStart;
    expect(await deps().claim(old, KEY)).toEqual({ missingStart: true });
    expect(h.fs.writes).toEqual([]);
  });
  it("still finishes one that already has its number, even a random one", async () => {
    await claimed();
    for (const p of [REC, PART]) Object.assign(doc(p), p === REC ? { certId: "PZ-2027-8F33AE0D", leaseUntil: 0 } : { certificateId: "PZ-2027-8F33AE0D" });
    const old = { ...r }; delete old.idStart;
    expect(await deps().claim(old, KEY)).toMatchObject({ record: { certId: "PZ-2027-8F33AE0D" } });
    expect(doc(COUNTER)).toEqual({ last: 1 });
  });
});

describe("what an admin did meanwhile", () => {
  const run = () => issueCertificate(r, deps());
  it("a certificate deleted on the Certificates page is not emailed", async () => {
    h.outcome = "limit";
    expect((await run()).status).toBe("retry");
    await deleteCertificateCascade({ certDocId: KEY });
    expect(doc(PART)).toMatchObject({ status: "pending", certificateId: "" }); // the participant stays
    h.outcome = "sent"; h.mails = [];
    expect((await run()).status).toBe("needs_you");
    expect(h.mails).toEqual([]);
    expect(doc(PART).emailSent).toBe(false);
  });
  it("a student already emailed by hand is not emailed again", async () => {
    h.outcome = "limit";
    await run();
    doc(PART).emailSent = true; // the admin's own send, or "Mark as Emailed"
    h.outcome = "sent"; h.mails = [];
    expect(await run()).toMatchObject({ status: "done", steps: { email: "sent", sheet: true } });
    expect(h.mails).toEqual([]);
    expect(h.script).toHaveBeenLastCalledWith("upsertRow", expect.objectContaining({ row: expect.objectContaining({ emailSent: true }) }));
  });
});

describe("signer", () => {
  it("does not let a removed mentor sign new certificates", async () => {
    expect(await deps().signer("gone")).toBeNull();
    expect(await deps().signer("s1")).toMatchObject({ name: "Dr Ali" });
  });
});

describe("render", () => {
  it("draws strictly, with the signature and every detail", async () => {
    const rec = await claimed();
    await deps().render(rec, "t1");
    expect(h.drawn[0]).toMatchObject({ strict: true, recipientName: "Ayesha <b>Khan", certId: rec.certId, fieldValues: { "Module Title": "Signals", "Signer Name": "Dr Ali" } });
    expect(h.drawn[0].signaturePng).toBeInstanceOf(Uint8Array);
    expect(h.drawn[0].optionalFields).not.toContain("Module Title");
    expect(h.drawn[0].optionalFields).toContain("Signer Title");
  });
  it("stops when the template was deleted or lost a box since it was chosen", async () => {
    const rec = await claimed();
    await expect(deps().render(rec, "nope")).rejects.toMatchObject({ name: "RenderProblem", retry: false });
    await expect(deps().render(rec, "broken")).rejects.toThrow(/Module Title/);
  });
});

describe("Drive and Sheet", () => {
  it("uploads into the list's folder and remembers it", async () => {
    const rec = await claimed();
    expect(await deps().uploadDrive(rec, new Uint8Array([1]))).toEqual({ link: "https://drive.google.com/f1", fileId: "f1" });
    expect(h.script).toHaveBeenCalledWith("uploadPDF", { pdfData: "AQ==", fileName: `Ayesha__b_Khan_${rec.certId}.pdf`, databaseName: "Pharmacovigilance - Module 1 - COP" });
    expect(doc(`databases/${LIST}`)).toMatchObject({ driveFolderId: "fold1", driveFolderUrl: "https://drive.google.com/fold1" });
    await deps().uploadDrive(rec, new Uint8Array([1]));
    expect(h.script).toHaveBeenLastCalledWith("uploadPDF", expect.objectContaining({ folderId: "fold1" }));
  });
  it("writes one row that says whether it was emailed", async () => {
    const rec = { ...(await claimed()), driveLink: "https://d/1", emailState: "sent" as const };
    await deps().writeSheet(rec);
    expect(h.script).toHaveBeenCalledWith("upsertRow", {
      spreadsheetId: "sheet1", tabName: "Module 1", matchBy: "certificateId",
      row: expect.objectContaining({ name: "Ayesha <b>Khan", email: "ayesha@example.com", certificateId: rec.certId, status: "generated", emailSent: true, driveLink: "https://d/1" }),
    });
  });
  it("treats an { error } answer as a failure", async () => {
    const rec = await claimed();
    h.script = vi.fn(async () => ({ error: "Unauthorized" })) as unknown as Fn;
    await expect(deps().uploadDrive(rec, new Uint8Array([1]))).rejects.toThrow("Unauthorized");
    await expect(deps().writeSheet(rec)).rejects.toThrow("Unauthorized");
  });
});

describe("sendEmail", () => {
  it("attaches the PDF, escapes the name and logs only a count", async () => {
    const rec = await claimed();
    expect((await deps().sendEmail(rec, new Uint8Array([1]), "info@pzacademy.pharmacozyme.com")).outcome).toBe("sent");
    expect(h.mails[0]).toMatchObject({ sender: "info@pzacademy.pharmacozyme.com", toEmail: "ayesha@example.com", subject: "Your Module 1 Certificate of Completion: Pharmacovigilance", pdfBase64: "AQ==" });
    expect(h.mails[0].html).toContain("Ayesha &lt;b&gt;Khan");
    const logs = [...h.fs.docs].filter(([k]) => k.startsWith("activity_logs/")).map(([, v]) => v);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ type: "email_sent", count: 1 });
    expect(JSON.stringify(logs)).not.toContain("yesha");
    expect([...h.fs.docs.keys()].some((k) => k.startsWith("email_stats/"))).toBe(true);
  });
  it.each([
    ["course_completion", "Completion"], ["module_completion", "Completion"], ["workshop", "Participation"], ["webinar", "Participation"],
  ] as const)("heads a %s email like its design", async (kind, word) => {
    const rec = await claimed();
    await deps().sendEmail({ ...rec, request: { ...rec.request, kind } }, new Uint8Array([1]), "info@pzacademy.pharmacozyme.com");
    expect(h.mails[0].html).toContain(`Certificate of ${word}`);
  });
  // Gmail folds emails with the same subject into one, and a student would miss the others.
  it("gives every certificate of one course its own subject", async () => {
    const rec = await claimed();
    const kinds = [["course_completion", 0], ["module_completion", 5], ["module_completion", 6], ["excellence", 0], ["master", 0]] as const;
    for (const [kind, number] of kinds) {
      const part = number ? { id: `m${number}`, number, title: "T" } : null;
      await deps().sendEmail({ ...rec, request: { ...rec.request, kind, module: part } }, new Uint8Array([1]), "info@pzacademy.pharmacozyme.com");
    }
    expect(h.mails.map((m) => m.subject)).toEqual([
      "Your Certificate of Completion: Pharmacovigilance",
      "Your Module 5 Certificate of Completion: Pharmacovigilance",
      "Your Module 6 Certificate of Completion: Pharmacovigilance",
      "Your Certificate of Excellence: Pharmacovigilance",
      "Your Master Title: Pharmacovigilance",
    ]);
  });
  it("counts nothing when it was not sent", async () => {
    const rec = await claimed();
    h.outcome = "limit";
    await deps().sendEmail(rec, new Uint8Array([1]), "info@pzacademy.pharmacozyme.com");
    expect([...h.fs.docs.keys()].some((k) => /^(activity_logs|email_stats)\//.test(k))).toBe(false);
  });
});

describe("markIssued", () => {
  const issued = async () => ({ ...(await claimed()), driveLink: "https://d/1", driveFileId: "f1", emailState: "sent" as const });
  it("fills in the links, and stays hidden for a test", async () => {
    await deps().markIssued(await issued(), false);
    expect(doc(PART)).toMatchObject({ driveLink: "https://d/1", driveFileId: "f1", emailSent: true });
    expect(doc(CERT)).toMatchObject({ driveLink: "https://d/1", driveFileId: "f1", pdfUrl: "https://d/1" });
    expect(doc(`databases/${LIST}`).isLive).toBe(false);
    expect(h.changed).toEqual([LIST, LIST]);
  });
  it("publishes the list once; an admin who hides it later is respected", async () => {
    const rec = await issued();
    await deps().markIssued(rec, true);
    expect(doc(`databases/${LIST}`).isLive).toBe(true);
    doc(`databases/${LIST}`).isLive = false;
    await deps().markIssued(rec, true);
    expect(doc(`databases/${LIST}`).isLive).toBe(false);
  });
  it("does not bring back something deleted meanwhile", async () => {
    const rec = await issued();
    h.fs.docs.delete(PART); h.fs.docs.delete(CERT);
    await deps().markIssued(rec, true);
    expect(h.fs.docs.has(PART) || h.fs.docs.has(CERT)).toBe(false);
  });
});

describe("the routes", () => {
  const SECRET = "k".repeat(40);
  const signed = (path: string, body: unknown) => {
    const text = JSON.stringify(body), ts = String(Date.now());
    return new Request(`https://x${path}`, { method: "POST", body: text, headers: { "x-pz-timestamp": ts, "x-pz-signature": signBridge(SECRET, ts, path, text) } });
  };
  beforeEach(() => { vi.stubEnv("CERT_BRIDGE_SECRET", SECRET); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("refuse an unsigned call without touching the database", async () => {
    for (const post of [issueRoute.POST, sampleRoute.POST, previewRoute.POST]) {
      expect((await post(new Request("https://x/api/auto/issue", { method: "POST", body: JSON.stringify(r) }))).status).toBe(401);
    }
    expect(h.fs.reads()).toBe(0);
    expect(h.fs.writes).toEqual([]);
  });
  it("issue makes a certificate from start to finish, once", async () => {
    const first = await (await issueRoute.POST(signed("/api/auto/issue", r))).json();
    expect(first).toMatchObject({ status: "done", steps: { drive: true, sheet: true, email: "sent" } });
    const again = await (await issueRoute.POST(signed("/api/auto/issue", r))).json();
    expect(again).toEqual(first);
    expect(h.mails).toHaveLength(1);
    expect(doc(`databases/${LIST}`).isLive).toBe(false);
  });
  it("issue answers 400 to a request that makes no sense", async () => {
    expect((await issueRoute.POST(signed("/api/auto/issue", { ...r, email: "x" }))).status).toBe(400);
  });
  it("sample returns a PDF and writes nothing", async () => {
    const { kind, courseId, programTitle, module, signerId } = r;
    const res = await sampleRoute.POST(signed("/api/auto/sample", { kind, courseId, programTitle, module, signerId }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(h.fs.writes).toEqual([]);
    expect(h.script).not.toHaveBeenCalled();
    expect(h.mails).toEqual([]);
  });
  it("sample says what is wrong", async () => {
    const { kind, courseId, programTitle, module } = r;
    const res = await sampleRoute.POST(signed("/api/auto/sample", { kind, courseId, programTitle, module, signerId: "gone" }));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/mentor/i);
  });
  it("sample prints the student's own name only when asked to", async () => {
    await sampleRoute.POST(signed("/api/auto/sample", r));
    await sampleRoute.POST(signed("/api/auto/sample", { ...r, ownName: true }));
    expect(h.drawn.map((d) => d.recipientName)).toEqual(["Ayesha Khan Yousafzai", "Ayesha <b>Khan"]);
    expect(h.fs.writes).toEqual([]);
  });
  it("preview shows the very email that is sent afterwards, and sends nothing", async () => {
    const res = await previewRoute.POST(signed("/api/auto/preview", r));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const seen = await res.json();
    expect(h.fs.writes).toEqual([]);
    expect(h.mails).toEqual([]);
    const { certId } = await (await issueRoute.POST(signed("/api/auto/issue", r))).json();
    const sent = h.mails[0];
    expect(seen).toEqual({
      fromName: "PZ Academy", fromEmail: sent.sender, to: sent.toEmail, subject: sent.subject,
      html: (sent.html as string).replaceAll(certId, "PZ-SAMPLE"),
    });
  });
  it("preview says when no sender is chosen, and refuses a request that makes no sense", async () => {
    expect((await previewRoute.POST(signed("/api/auto/preview", { ...r, email: "x" }))).status).toBe(400);
    doc("certSettings/automatic").sender = "";
    const res = await previewRoute.POST(signed("/api/auto/preview", r));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/sender/i);
  });
});
