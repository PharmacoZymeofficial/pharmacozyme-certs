/**
 * Plain words for a program. Programs are named with staff codes such as
 * "PV-B1-M3-COP"; students know "Pharmacovigilance, Module 3". Only codes whose
 * meaning is certain are translated: anything else stays as it was typed.
 */
export interface ProgramLabel {
  title: string;
  /** e.g. ["Certificate of Completion", "Module 3", "Batch 1"] */
  facts: string[];
  /** The staff code, when it says something the title doesn't. */
  code: string;
}

const TYPES: [RegExp, string][] = [
  [/\bCOP\b/i, "Certificate of Completion"],
  [/\bCOE\b/i, "Certificate of Excellence"],
  [/\bCOA\b/i, "Certificate of Appreciation"],
  [/\bMOP\b|\bmaster of\b/i, "Master title"],
];
const MODULE = /\bM(?:odule)?[\s-]?(\d{1,2})\b/i;
const BATCH = /\bB(?:atch)?[\s-]?(\d{1,2})\b/i;
const WEBINAR = /\bW(?:eb?inar)?[\s-]?(\d{1,3})(?!\d)/i;

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** "COP M2 (AMS Programme)" -> "AMS Programme" */
function stripCodes(s: string): string {
  let out = tidy(s).replace(/^(COP|COE|COA|COR|MOP)\b\s*[-–:]?\s*/i, "");
  out = out.replace(/^M(?:odule)?[\s-]?\d{1,2}\b\s*[-–:]?\s*/i, "");
  const wrapped = /^\((.+)\)$/.exec(out);
  return tidy(wrapped ? wrapped[1] : out);
}

export function programLabel(db: { name: string; topic?: string; subCategory?: string }): ProgramLabel {
  const name = tidy(db.name || "");
  const topic = tidy(db.topic || "");
  const topicIsType = /^certificates? of\b/i.test(topic);
  const title = stripCodes(topicIsType ? name : topic) || stripCodes(name) || name;

  const facts: string[] = [];
  let type = topicIsType ? topic : TYPES.find(([re]) => re.test(name))?.[1];
  // Their designs say so, though staff use the COP code for them too.
  if (!topicIsType && type === "Certificate of Completion" && /^(webinar|workshop)/i.test(db.subCategory || "")) type = "Certificate of Participation";
  if (type) facts.push(type);
  const add = (re: RegExp, word: string) => {
    const n = re.exec(name)?.[1];
    if (n && re.exec(title)?.[1] !== n) facts.push(`${word} ${Number(n)}`);
  };
  add(MODULE, "Module");
  if ((db.subCategory || "").toLowerCase().startsWith("webinar")) add(WEBINAR, "Webinar");
  add(BATCH, "Batch");

  return { title, facts, code: name === title ? "" : name };
}
