import { createHash } from "node:crypto";
import { isAutoKind, type AutoField, type AutoKind } from "@/lib/auto/kinds";

export * from "@/lib/auto/kinds";

/** What the academy may ask for. Server only (node:crypto), but no Firestore and no network. */
export interface AutoModule { id: string; number: number; title: string }

export interface IssueRequest {
  kind: AutoKind;
  courseId: string;
  /** Batches keep their own lists. Not part of issueKey: one certificate per student and course, whatever the batch. */
  batchId?: string;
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
  /** How the certificate numbers of this batch start: "PZ-CPC-B1". Needed for every new certificate. */
  idStart?: string;
}

const MAX_NAME = 120;
const MAX_TITLE = 200;
const ID_START = /^PZ(-[A-Z0-9]{1,12}){1,6}$/;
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
  if (o.batchId !== undefined && !isSafeId(o.batchId)) return no("The batch id is not valid.");
  if (o.idStart !== undefined && (typeof o.idStart !== "string" || !ID_START.test(o.idStart))) return no("The start of the certificate numbers is not valid.");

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
      kind: o.kind, courseId: o.courseId, ...(o.batchId !== undefined ? { batchId: o.batchId as string } : {}), personId: o.personId, ...text, module: mod,
      studentName, email, signerId: o.signerId, allowResend: o.allowResend === true,
      ...(o.idStart !== undefined ? { idStart: o.idStart as string } : {}),
    },
  };
}

/** One certificate for one person: the same request always lands on the same record. */
export function issueKey(r: Pick<IssueRequest, "kind" | "courseId" | "personId" | "module">): string {
  const hash = createHash("sha256").update([r.kind, r.courseId, r.module?.id ?? "", r.personId].join("|")).digest("hex");
  return `a_${hash.slice(0, 40)}`;
}

/** `ownerId`: the batch, or the course when there is no batch. */
export function programDocId(kind: AutoKind, ownerId: string, moduleId: string | null): string {
  return ["auto", ownerId, kind, ...(moduleId ? [moduleId] : [])].join("_");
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

/** Everything before the count: "PZ-CPC-B1-M1-COP". null = the batch does not say how its numbers start. */
export function numberPrefix(r: Pick<IssueRequest, "kind" | "module" | "idStart">): string | null {
  if (!r.idStart) return null;
  return [r.idStart, ...(r.module ? [`M${r.module.number}`] : []), LISTS[r.kind].code].join("-");
}

export const serialId = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, "0")}`;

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
    // For a design that already says MASTER: "Master of Pharmacology" gives "OF PHARMACOLOGY".
    "Master Subject": r.masterTitle && `OF ${r.masterTitle.replace(/^master\s+(of|in)\s+/i, "").toUpperCase()}`,
    "Signer Name": signer.name,
    "Signer Title": signer.title,
    "Issue Date": issueDate,
    // "20 27": in a narrow box the space becomes a line break, as on the medal.
    "Medal Year": issueDate.replace(/^.*(\d\d)(\d\d)$/, "$1 $2"),
    "Quiz Place": r.quizPlace,
    Batch: r.batch,
  };
}

export function issueDateText(now: Date): string {
  return now.toLocaleDateString("en-US", { timeZone: "Asia/Karachi", year: "numeric", month: "long", day: "numeric" });
}
