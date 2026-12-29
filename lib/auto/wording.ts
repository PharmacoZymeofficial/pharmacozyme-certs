import type { AutoKind } from "@/lib/auto/kinds";
import type { RenderPositions } from "@/lib/certificateRender";

/**
 * The sentence on a certificate. The app prints it into two boxes with fixed ids, so the wizard
 * can change the words without touching the design. Safe in the browser.
 */
export const LINE_ID = "wording-line";
export const ENDING_ID = "wording-ending";

/** ending: print the closing words under the title, where the design and the kind have them. */
export interface Wording { line: string; ending: boolean }

/** The first one is preselected. The course or event name is printed under it. */
export const READY_LINES: Record<AutoKind, string[]> = {
  course_completion: ["Has successfully completed the course", "Has met all the requirements of the course", "Has completed every lesson of the course"],
  module_completion: ["Has successfully completed this module of", "Has met all the requirements of this module of", "Has completed every lesson of this module of"],
  workshop: ["Participated in the workshop", "Attended the workshop", "Took an active part in the workshop"],
  webinar: ["Participated in the webinar", "Attended the webinar", "Took an active part in the webinar"],
  excellence: ["For excellent performance in the quiz series of", "For outstanding quiz results in", "For being among the top performers in the quizzes of"],
  master: ["For the best performance in the quiz series of", "For the highest achievement in the quizzes of", "For top performance in the quizzes of"],
};

const DEDICATION = "demonstrating dedication to accuracy and clinical excellence";
export const ENDINGS: Partial<Record<AutoKind, string>> = { webinar: DEDICATION, workshop: DEDICATION };

export const MIN_LINE = 3;
export const MAX_LINE = 90;
/** What the certificate fonts can print: Latin letters, digits and usual punctuation. */
const PRINTABLE = /^[\x20-\x7e\u00a1-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d]+$/;

export function checkLine(v: unknown): { ok: true; line: string } | { ok: false; reason: string } {
  const line = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (line.length < MIN_LINE) return { ok: false, reason: "Write the wording first." };
  if (line.length > MAX_LINE) return { ok: false, reason: `Too long, please shorten it to ${MAX_LINE} letters.` };
  if (!PRINTABLE.test(line)) return { ok: false, reason: "Use plain English letters only, without emoji." };
  return { ok: true, line };
}

const box = (positions: RenderPositions | undefined, id: string) => positions?.customElements?.find((e) => e.id === id);

/** null: the wording is part of the picture and cannot be changed here. */
export function readWording(positions: RenderPositions | undefined): Wording | null {
  const line = box(positions, LINE_ID);
  return line ? { line: line.text, ending: !!box(positions, ENDING_ID)?.text } : null;
}

export function applyWording(kind: AutoKind, positions: RenderPositions, wording: Wording): RenderPositions {
  const text: Record<string, string> = { [LINE_ID]: wording.line, [ENDING_ID]: (wording.ending && ENDINGS[kind]) || "" };
  return { ...positions, customElements: (positions.customElements ?? []).map((e) => (e.id in text ? { ...e, text: text[e.id] } : e)) };
}
