import { describe, it, expect } from "vitest";
import {
  AUTO_KINDS, autoFieldValues, issueDateText, issueKey, missingTemplateFields,
  numberPrefix, parseIssueRequest, programDocId, programInfo, serialId, type IssueRequest,
} from "@/lib/auto/types";

const base = {
  kind: "module_completion", courseId: "c1", personId: "p1", programTitle: "Pharmacovigilance",
  module: { id: "m1", number: 3, title: "Signal Detection" },
  masterTitle: "", quizPlace: "", batch: "", studentName: "Sara Khan", email: "sara@example.com",
  signerId: "s1", allowResend: false,
};
const parse = (patch: Record<string, unknown> = {}) => parseIssueRequest({ ...base, ...patch });
const value = (patch: Record<string, unknown> = {}): IssueRequest => {
  const r = parse(patch);
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};

describe("parseIssueRequest", () => {
  it("accepts a full module request", () => {
    expect(value()).toEqual(base);
  });

  it.each([
    ["an unknown kind", { kind: "diploma" }],
    ["a bad email", { email: "sara@" }],
    ["a blank name", { studentName: "   " }],
    ["a name with nothing left after cleaning", { studentName: "= =" }],
    ["a module certificate without a module", { module: null }],
    ["a module number that is not a whole number", { module: { id: "m1", number: 1.5, title: "X" } }],
    ["a blank module title", { module: { id: "m1", number: 1, title: " " } }],
    ["a master title without its wording", { kind: "master", module: null, masterTitle: "" }],
    ["a course id with a slash", { courseId: "a/b" }],
    ["a batch id with a slash", { batchId: "a/b" }],
    ["a person id with a slash", { personId: "a/b" }],
    ["a signer id with a slash", { signerId: "a/b" }],
    ["a number start that is not one", { idStart: "CPC B1" }],
    ["an empty number start", { idStart: "" }],
    ["a name over 120 letters", { studentName: "a".repeat(121) }],
    ["a title over 200 letters", { programTitle: "a".repeat(201) }],
  ])("refuses %s", (_what, patch) => {
    expect(parse(patch).ok).toBe(false);
  });

  it("takes how the numbers start, and works without it for a certificate that has its number", () => {
    expect(value({ idStart: "PZ-CPC-B1" }).idStart).toBe("PZ-CPC-B1");
    expect(value()).not.toHaveProperty("idStart");
  });

  it("refuses something that is not an object", () => {
    expect(parseIssueRequest(null).ok).toBe(false);
    expect(parseIssueRequest("x").ok).toBe(false);
  });

  it("never lets a typed name become a Sheet formula", () => {
    expect(value({ studentName: "  =HYPERLINK(1)  Sara\u0000  Khan " }).studentName).toBe("HYPERLINK(1) Sara Khan");
    expect(value({ studentName: "@Sara" }).studentName).toBe("Sara");
    expect(value({ studentName: "+-=Sara" }).studentName).toBe("Sara");
    expect(value({ programTitle: "=Pharma" }).programTitle).toBe("Pharma");
    expect(value({ module: { id: "m1", number: 1, title: "-Intro" } }).module?.title).toBe("Intro");
  });

  it("keeps hyphens and apostrophes inside a name", () => {
    expect(value({ studentName: "Ayesha O'Neil-Khan" }).studentName).toBe("Ayesha O'Neil-Khan");
  });

  it("tidies the email", () => {
    expect(value({ email: " Sara@Example.COM " }).email).toBe("sara@example.com");
  });

  it("refuses an email that would be a formula", () => {
    expect(parse({ email: "=cmd@example.com" }).ok).toBe(false);
  });

  it("drops the module for kinds that have none, so the key cannot split", () => {
    expect(value({ kind: "course_completion" }).module).toBeNull();
  });
});

describe("issueKey", () => {
  it("is steady and safe as a document id", () => {
    expect(issueKey(value())).toBe(issueKey(value({ studentName: "Other", email: "o@example.com" })));
    expect(issueKey(value())).toMatch(/^a_[0-9a-f]{40}$/);
  });
  it("stays the same in another batch of the course: one certificate per student", () => {
    expect(issueKey(value({ batchId: "b2" }))).toBe(issueKey(value()));
  });
  it("differs by person, course, module and kind", () => {
    const keys = [
      value(), value({ personId: "p2" }), value({ courseId: "c2" }),
      value({ module: { id: "m2", number: 3, title: "Signal Detection" } }), value({ kind: "course_completion" }),
    ].map(issueKey);
    expect(new Set(keys).size).toBe(5);
  });
});

describe("program lists", () => {
  it("has fixed ids", () => {
    expect(programDocId("module_completion", "c1", "m1")).toBe("auto_c1_module_completion_m1");
    expect(programDocId("workshop", "c1", null)).toBe("auto_c1_workshop");
  });
  it.each([
    ["module_completion", 3, "Pharmacovigilance - Module 3 - COP", "Module 3", "Courses"],
    ["course_completion", null, "Pharmacovigilance - COP", "Course", "Courses"],
    ["workshop", null, "Pharmacovigilance - COP", "Workshop", "Workshops"],
    ["webinar", null, "Pharmacovigilance - COP", "Webinar", "Webinars"],
    ["excellence", null, "Pharmacovigilance - COE", "Excellence", "Courses"],
    ["master", null, "Pharmacovigilance - MOP", "Master", "Courses"],
  ] as const)("names the %s list", (kind, n, name, tab, subCategory) => {
    expect(programInfo(kind, "Pharmacovigilance", n)).toEqual({ name, tab, subCategory });
  });
});

describe("template fields", () => {
  const pos = { name: { x: 1, y: 1 }, certId: { x: 1, y: 1 }, qr: { x: 1, y: 1 } };
  const el = (sourceField: string) => ({ id: sourceField, text: "", x: 1, y: 1, sourceField });

  it("lists what a module template lacks", () => {
    const want = ["Program Title", "Module Number", "Module Title", "Signer Name", "Signature"];
    expect(missingTemplateFields("module_completion", undefined)).toEqual(want);
    expect(missingTemplateFields("module_completion", pos)).toEqual(want);
  });
  it("is satisfied whatever the capitals and spaces", () => {
    const full = { ...pos, signature: { x: 1, y: 1, width: 10, height: 5 }, customElements: [el(" program title "), el("MASTER TITLE"), el("Signer name")] };
    expect(missingTemplateFields("course_completion", full)).toEqual([]);
    expect(missingTemplateFields("master", full)).toEqual([]);
  });
  it("does not require the program title on a master template", () => {
    expect(missingTemplateFields("master", pos)).toEqual(["Master Title", "Signer Name", "Signature"]);
  });
  it("accepts a master template that has the word MASTER in its design", () => {
    const own = { ...pos, signature: { x: 1, y: 1, width: 10, height: 5 }, customElements: [el("Master Subject"), el("Signer Name")] };
    expect(missingTemplateFields("master", own)).toEqual([]);
  });
  it("knows every kind", () => {
    for (const k of AUTO_KINDS) expect(missingTemplateFields(k, pos)).toContain("Signature");
  });
});

describe("printed values", () => {
  it("fills every field by its exact name", () => {
    expect(autoFieldValues(value(), { name: "Dr Ali", title: "Mentor" }, "December 24, 2026")).toEqual({
      "Program Title": "Pharmacovigilance", "Module Number": "3", "Module Title": "Signal Detection",
      "Master Title": "", "Master Subject": "", "Signer Name": "Dr Ali", "Signer Title": "Mentor",
      "Issue Date": "December 24, 2026", "Medal Year": "20 26", "Quiz Place": "", Batch: "",
    });
  });
  it("puts the year of the issue date on the medal, so it changes by itself in January", () => {
    const year = (utc: string) => autoFieldValues(value(), { name: "", title: "" }, issueDateText(new Date(utc)))["Medal Year"];
    expect(year("2026-12-31T18:59:00Z")).toBe("20 26");
    expect(year("2026-12-31T19:00:00Z")).toBe("20 27"); // midnight in Pakistan
  });
  it.each([
    ["Master of Pharmacology", "OF PHARMACOLOGY"], ["master in Clinical  Care", "OF CLINICAL CARE"], ["Pharmacology", "OF PHARMACOLOGY"],
    ["Master of Mastering ECG", "OF MASTERING ECG"],
  ])("prints %s under the word MASTER", (masterTitle, line) => {
    const r = value({ kind: "master", module: null, masterTitle });
    expect(autoFieldValues(r, { name: "", title: "" }, "")["Master Subject"]).toBe(line);
  });
  it("uses the day in Pakistan", () => {
    expect(issueDateText(new Date("2026-12-24T20:00:00Z"))).toBe("December 25, 2026");
  });
});

describe("certificate numbers", () => {
  const start = { idStart: "PZ-CPC-B1" };
  it.each([
    ["PZ-CPC-B1-M3-COP", {}],
    ["PZ-CPC-B1-COP", { kind: "course_completion" }],
    ["PZ-CPC-B1-COE", { kind: "excellence" }],
    ["PZ-CPC-B1-MOP", { kind: "master", masterTitle: "Master of X" }],
    ["PZ-WBN-22-COP", { kind: "webinar", idStart: "PZ-WBN-22" }],
    ["PZ-TEST-CPC-B1-M3-COP", { idStart: "PZ-TEST-CPC-B1" }],
  ])("%s", (prefix, patch) => expect(numberPrefix(value({ ...start, ...patch }))).toBe(prefix));
  it("has at least three digits", () => expect([1, 42, 1000].map((n) => serialId("PZ-X-COP", n))).toEqual(["PZ-X-COP-001", "PZ-X-COP-042", "PZ-X-COP-1000"]));
});
