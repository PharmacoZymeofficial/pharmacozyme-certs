import { revalidateTag, unstable_cache } from "next/cache";
import { getAdminDb } from "@/lib/firebase.admin";
import type { ParticipantDoc } from "@/lib/publicResult";

/**
 * Cached list of issued names per program, behind the public name search.
 *
 * Reading every participant on each search is slow and uses up Firestore's daily
 * read allowance. Each program's list is read once, kept in Next's data cache,
 * and dropped only when that program changes: every route that writes
 * participants must call namesChanged(databaseId).
 *
 * A short in-memory copy sits in front, so a change made on one server can take
 * up to MEMO_MS to show in search results served by another.
 */
export type IndexedName = ParticipantDoc & { _docId: string };

export const MEMO_MS = 60_000;
const DAY_S = 24 * 60 * 60; // safety net if a write path ever forgets namesChanged

const tagFor = (databaseId: string) => `names:${databaseId}`;

async function readNames(databaseId: string): Promise<IndexedName[]> {
  const snap = await getAdminDb()
    .collection("databases")
    .doc(databaseId)
    .collection("participants")
    .select("name", "certificateId", "status", "issueDate", "createdAt", "driveLink")
    .get();
  return snap.docs
    .map((d) => ({ ...(d.data() as ParticipantDoc), _docId: d.id }))
    .filter((p) => !!p.certificateId); // not issued yet: never searchable
}

const memo = new Map<string, { at: number; names: Promise<IndexedName[]> }>();

/** Issued participants of one program. Concurrent callers share one read. */
export function programNames(databaseId: string): Promise<IndexedName[]> {
  const hit = memo.get(databaseId);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.names;

  const names = unstable_cache(() => readNames(databaseId), ["program-names-v1", databaseId], {
    tags: [tagFor(databaseId)],
    revalidate: DAY_S,
  })();
  const entry = { at: Date.now(), names };
  memo.set(databaseId, entry);
  // A failed read must not be remembered.
  names.catch(() => {
    if (memo.get(databaseId) === entry) memo.delete(databaseId);
  });
  return names;
}

/** Call after any write to a program's participants. Never throws. */
export function namesChanged(databaseId: string | undefined | null): void {
  if (!databaseId) return;
  memo.delete(databaseId);
  try {
    revalidateTag(tagFor(databaseId), { expire: 0 });
  } catch (e) {
    console.error("Name index refresh failed", e);
  }
}
