/**
 * Name matching for the public certificate search.
 *
 * Firestore can only prefix-match, so a record stored as "Dr.Ansa Saleem" was
 * invisible to someone typing "ansa saleem". These helpers match word-by-word,
 * ignoring titles, punctuation, case, spacing and word order. Keep normalizeName
 * in step with normName_ in apps-script.js (a separate copy: Apps Script can't
 * import this file).
 */

const TITLE_RE = /^(dr|prof|mr|mrs|ms|miss)\s+/;

export function normalizeName(v: unknown): string {
  let s = String(v ?? "")
    .toLowerCase()
    .replace(/[.,'"()\-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  while (TITLE_RE.test(s)) s = s.replace(TITLE_RE, "");
  return s;
}

export function nameTokens(v: unknown): string[] {
  const s = normalizeName(v);
  return s ? s.split(" ") : [];
}

/** 0 = no match. Every query word must be a prefix of a distinct candidate word. */
export function matchScore(query: string, candidate: string): number {
  // Longest query words first, so a short word can't steal the only candidate
  // word a longer one could match.
  const q = nameTokens(query).sort((a, b) => b.length - a.length);
  if (q.length === 0) return 0;
  const c = nameTokens(candidate);
  const used = new Array(c.length).fill(false);
  let score = 0;
  for (const word of q) {
    const idx = c.findIndex((cw, i) => !used[i] && cw.startsWith(word));
    if (idx === -1) return 0;
    used[idx] = true;
    score += word.length;
  }
  if (normalizeName(query) === normalizeName(candidate)) score += 100;
  return score;
}

/** Issued participants matching the query, best first, at most `limit`. */
export function rankParticipants<T extends { name?: string; certificateId?: string }>(
  query: string,
  list: T[],
  limit = 20
): T[] {
  return list
    .filter((p) => !!p.certificateId)
    .map((p) => ({ p, score: matchScore(query, p.name || "") }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.p.name || "").localeCompare(b.p.name || ""))
    .slice(0, limit)
    .map((x) => x.p);
}

const TITLE_WORDS = new Set(["dr", "prof", "mr", "mrs", "ms", "miss"]);

/** First real name word for greetings ("Dr.Ansa Saleem" -> "Ansa"), original casing. */
export function displayFirstName(name: unknown): string {
  const words = String(name ?? "").split(/[\s.,]+/).filter(Boolean);
  const first = words.find((w) => !TITLE_WORDS.has(w.toLowerCase()));
  return first ?? words.join(" ");
}

/** Prefix-query variants for Firestore, including the "Dr" spellings stored in the data. */
export function titleVariants(query: string): string[] {
  const raw = query.replace(/\s+/g, " ").trim();
  const title = raw.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
  const upper = raw.toUpperCase();
  const out = [raw, raw.toLowerCase(), title, upper];
  const startsWithTitle = TITLE_RE.test(raw.toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " "));
  if (!startsWithTitle && title) out.push(`Dr ${title}`, `Dr. ${title}`, `Dr.${title}`, `DR ${upper}`);
  return [...new Set(out.filter(Boolean))];
}
