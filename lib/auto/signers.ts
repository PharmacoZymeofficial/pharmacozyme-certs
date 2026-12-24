import { getAdminDb } from "@/lib/firebase.admin";
import { MAX_SIGNATURE_BYTES } from "@/lib/auto/cleanSignature";
import { normalizeName } from "@/lib/nameMatch";

/**
 * Mentors' stored signatures. A signature can be misused, so the picture leaves
 * the server only through the admin route and inside finished certificates.
 */
export interface SignerSummary { id: string; name: string; title: string; hasSignature: boolean }

export const SIGNERS = "certSigners";
const MAX_SIDE = 3000;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** What is wrong with an uploaded signature, in plain words. null = fine. */
export function checkSignaturePng(bytes: Uint8Array): string | null {
  if (bytes.length < 33 || PNG_MAGIC.some((b, i) => bytes[i] !== b)) return "The signature must be a PNG picture.";
  if (bytes.length > MAX_SIGNATURE_BYTES) return "The signature is too big. Keep it under 300 KB.";
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const [w, h] = [view.getUint32(16), view.getUint32(20)];
  if (!w || !h) return "The signature picture is damaged.";
  if (w > MAX_SIDE || h > MAX_SIDE) return "The signature is too large. Keep each side under 3000 pixels.";
  return null;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

async function allSigners(): Promise<(SignerSummary & { hidden: boolean })[]> {
  const snap = await getAdminDb().collection(SIGNERS).get();
  return snap.docs
    .map((d) => ({ id: d.id, name: text(d.data().name), title: text(d.data().title), hasSignature: !!text(d.data().pngBase64), hidden: d.data().hidden === true }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function listSigners(): Promise<SignerSummary[]> {
  return (await allSigners()).filter((s) => !s.hidden).map(({ id, name, title, hasSignature }) => ({ id, name, title, hasSignature }));
}

/** Hidden characters and look-alike widths do not make a new name. */
const sameKey = (name: string) => normalizeName(name.normalize("NFKC").replace(/\p{Cf}/gu, ""));

/** Who already has this name: someone in the list, else someone removed from it. */
export async function findByName(name: string, exceptId?: unknown): Promise<{ name: string; hidden: boolean } | null> {
  const hits = (await allSigners()).filter((s) => s.id !== exceptId && sameKey(s.name) === sameKey(name));
  return hits.find((s) => !s.hidden) ?? hits[0] ?? null;
}

/** Hidden signers are still found: certificates they signed can be made again. */
export async function getSigner(id: string): Promise<{ id: string; name: string; title: string; hidden: boolean; png: Uint8Array | null } | null> {
  const d = (await getAdminDb().collection(SIGNERS).doc(id).get()).data();
  if (!d) return null;
  const b64 = text(d.pngBase64);
  return { id, name: text(d.name), title: text(d.title), hidden: d.hidden === true, png: b64 ? new Uint8Array(Buffer.from(b64, "base64")) : null };
}
