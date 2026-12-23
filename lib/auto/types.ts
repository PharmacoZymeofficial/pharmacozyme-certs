import { createHash } from "node:crypto";
import type { RenderPositions } from "@/lib/certificateRender";

/**
 * What the academy may ask for, and what each kind of certificate needs.
 * Pure: no Firestore, no network.
 */
export const AUTO_KINDS = [
  "course_completion", "module_completion", "workshop", "webinar", "excellence", "master",
] as const;
export type AutoKind = (typeof AUTO_KINDS)[number];

export const isAutoKind = (v: unknown): v is AutoKind =>
  typeof v === "string" && (AUTO_KINDS as readonly string[]).includes(v);

export interface AutoModule { id: string; number: number; title: string }

export interface IssueRequest {
  kind: AutoKind;
  courseId: string;
  personId: string;
  programTitle: string;
  module: AutoModule | null;
  /** The next three are "" when the kind does not use them. */
  masterTitle: string;
  quizPlace: string;
  batch: string;
  studentName: string;
  email: string;
  signerId: string;
  /** An admin chose to send again an email whose outcome was unsure. */
  allowResend: boolean;
}

const MAX_NAME = 120;
const MAX_TITLE = 200;
const EMAIL = /^[a-z0-9_][^\s@"<>,;]*@[^\s@"<>,;]+\.[^\s@"<>,;]{2,}$/;

/** One tidy line. Leading = + - @ are dropped: a Google Sheet would run them as a formula. */
export function cleanText(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s=+\-@]+/, "")
    .trim();
}

/** Safe inside a Firestore document id. */
export const isSafeId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(v);

export function parseModule(v: unknown): AutoModule | null {
  if (!v || typeof v !== "object") return null;
  const m = v as Record<string, unknown>;
  const title = cleanText(m.title);
  if (!isSafeId(m.id) || !Number.isInteger(m.number) || (m.number as number) < 0 || (m.number as number) > 99) return null;
  if (!title || title.length > MAX_TITLE) return null;
  return { id: m.id, number: m.number as number, title };
}

export function parseIssueRequest(v: unknown): { ok: true; value: IssueRequest } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  if (!v || typeof v !== "object" || Array.isArray(v)) return no("The request is empty.");
  const o = v as Record<string, unknown>;
  if (!isAutoKind(o.kind)) return no("Unknown kind of certificate.");
  if (!isSafeId(o.courseId) || !isSafeId(o.personId) || !isSafeId(o.signerId)) return no("A course, student or signer id is not valid.");

  const text = {
    programTitle: cleanText(o.programTitle), masterTitle: cleanText(o.masterTitle),
    quizPlace: cleanText(o.quizPlace), batch: cleanText(o.batch),
  };
  if (!text.programTitle) return no("The program title is missing.");
  if (Object.values(text).some((t) => t.length > MAX_TITLE)) return no("A title is too long.");
  if (o.kind === "master" && !text.masterTitle) return no("The master title is missing.");

  const mod = o.kind === "module_completion" ? parseModule(o.module) : null;
  if (o.kind === "module_completion" && !mod) return no("The module details are missing.");

  const studentName = cleanText(o.studentName);
  if (!studentName) return no("The student's name is missing.");
  if (studentName.length > MAX_NAME) return no("The student's name is too long.");
  const email = typeof o.email === "string" ? o.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL.test(email)) return no("The student's email is not valid.");

  return {
    ok: true,
    value: {
      kind: o.kind, courseId: o.courseId, personId: o.personId, ...text, module: mod,
      studentName, email, signerId: o.signerId, allowResend: o.allowResend === true,
    },
  };
}

/** One certificate for one person: the same request always lands on the same record. */
export function issueKey(r: Pick<IssueRequest, "kind" | "courseId" | "personId" | "module">): string {
  const hash = createHash("sha256").update([r.kind, r.courseId, r.module?.id ?? "", r.personId].join("|")).digest("hex");
  return `a_${hash.slice(0, 40)}`;
}

export function programDocId(kind: AutoKind, courseId: string, moduleId: string | null): string {
  return ["auto", courseId, kind, ...(moduleId ? [moduleId] : [])].join("_");
}

const LISTS: Record<AutoKind, { tab: string; code: string; subCategory: "Courses" | "Workshops" | "Webinars" }> = {
  course_completion: { tab: "Course", code: "COP", subCategory: "Courses" },
  module_completion: { tab: "Module", code: "COP", subCategory: "Courses" },
  workshop: { tab: "Workshop", code: "COP", subCategory: "Workshops" },
  webinar: { tab: "Webinar", code: "COP", subCategory: "Webinars" },
  excellence: { tab: "Excellence", code: "COE", subCategory: "Courses" },
  master: { tab: "Master", code: "MOP", subCategory: "Courses" },
};

export function programInfo(kind: AutoKind, programTitle: string, moduleNumber: number | null) {
  const { tab, code, subCategory } = LISTS[kind];
  const mod = kind === "module_completion" ? `Module ${moduleNumber}` : null;
  return { name: [programTitle, ...(mod ? [mod] : []), code].join(" - "), tab: mod ?? tab, subCategory };
}

/** Every value a template box can ask for by name (its "sourceField"). */
export const AUTO_FIELDS = [
  "Program Title", "Module Number", "Module Title", "Master Title",
  "Signer Name", "Signer Title", "Issue Date", "Quiz Place", "Batch",
] as const;
export type AutoField = (typeof AUTO_FIELDS)[number];

const REQUIRED: Record<AutoKind, AutoField[]> = {
  course_completion: ["Program Title", "Signer Name"],
  module_completion: ["Program Title", "Module Number", "Module Title", "Signer Name"],
  workshop: ["Program Title", "Signer Name"],
  webinar: ["Program Title", "Signer Name"],
  excellence: ["Program Title", "Signer Name"],
  master: ["Master Title", "Signer Name"],
};

/** What a template still lacks before it can be the fixed one for this kind. Empty = ready. */
export function missingTemplateFields(kind: AutoKind, positions: RenderPositions | undefined): string[] {
  const has = new Set((positions?.customElements ?? []).map((e) => (e.sourceField ?? "").trim().toLowerCase()));
  const missing: string[] = REQUIRED[kind].filter((f) => !has.has(f.toLowerCase()));
  if (!positions?.signature) missing.push("Signature");
  return missing;
}

export function autoFieldValues(
  r: IssueRequest,
  signer: { name: string; title: string },
  issueDate: string
): Record<AutoField, string> {
  return {
    "Program Title": r.programTitle,
    "Module Number": r.module ? String(r.module.number) : "",
    "Module Title": r.module?.title ?? "",
    "Master Title": r.masterTitle,
    "Signer Name": signer.name,
    "Signer Title": signer.title,
    "Issue Date": issueDate,
    "Quiz Place": r.quizPlace,
    Batch: r.batch,
  };
}

export function issueDateText(now: Date): string {
  return now.toLocaleDateString("en-US", { timeZone: "Asia/Karachi", year: "numeric", month: "long", day: "numeric" });
}
