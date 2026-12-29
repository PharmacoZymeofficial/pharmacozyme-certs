import type { RenderPositions } from "@/lib/certificateRender";

/** The kinds of automatic certificate and what their templates need. Safe in the browser. */
export const AUTO_KINDS = [
  "course_completion", "module_completion", "workshop", "webinar", "excellence", "master",
] as const;
export type AutoKind = (typeof AUTO_KINDS)[number];

export const isAutoKind = (v: unknown): v is AutoKind =>
  typeof v === "string" && (AUTO_KINDS as readonly string[]).includes(v);

export const KIND_NAMES: Record<AutoKind, string> = {
  course_completion: "Course completion",
  module_completion: "Module completion",
  workshop: "Workshop",
  webinar: "Webinar",
  excellence: "Excellence",
  master: "Master title",
};

/** Every value a template box can ask for by name (its "sourceField"). */
export const AUTO_FIELDS = [
  "Program Title", "Module Number", "Module Title", "Master Title", "Master Subject",
  "Signer Name", "Signer Title", "Issue Date", "Medal Year", "Quiz Place", "Batch",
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

/** The template chosen beforehand for a program: by its kind, else by its type. */
export function fixedTemplateFor(
  s: { slots: Partial<Record<AutoKind, string>>; bySubCategory: Record<string, string> },
  program: { autoKind?: string; subCategory?: string }
): string | null {
  if (isAutoKind(program.autoKind)) return s.slots[program.autoKind] ?? null;
  return s.bySubCategory[program.subCategory ?? ""] ?? null;
}

/** Details this kind may leave empty without stopping the certificate. */
export const optionalFields = (kind: AutoKind): AutoField[] => AUTO_FIELDS.filter((f) => !REQUIRED[kind].includes(f));

/** What a template still lacks before it can be the fixed one for this kind. Empty = ready. */
export function missingTemplateFields(kind: AutoKind, positions: RenderPositions | undefined): string[] {
  const has = new Set((positions?.customElements ?? []).map((e) => (e.sourceField ?? "").trim().toLowerCase()));
  // A design with the word MASTER printed in needs only the line under it.
  if (has.has("master subject")) has.add("master title");
  const missing: string[] = REQUIRED[kind].filter((f) => !has.has(f.toLowerCase()));
  if (!positions?.signature) missing.push("Signature");
  return missing;
}

/** Long on purpose, so a box that is too small shows up in the preview. */
export const SAMPLE_VALUES: Record<AutoField, string> = {
  "Program Title": "Clinical Pharmacy and Patient Care: From Prescription Review to Practice",
  "Module Number": "12",
  "Module Title": "Signal Detection, Risk Management Plans and Benefit-Risk Evaluation",
  "Master Title": "Master of Pharmacovigilance and Drug Safety",
  "Master Subject": "OF PHARMACOVIGILANCE AND DRUG SAFETY",
  "Signer Name": "Dr. Muhammad Abdullah Rehman",
  "Signer Title": "Lead Mentor, PharmacoZyme Academy",
  "Issue Date": "September 24, 2026",
  "Medal Year": "20 26",
  "Quiz Place": "10th place",
  Batch: "Batch 12",
};
