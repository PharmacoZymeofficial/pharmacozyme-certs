import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase.admin";
import { requireAdmin, requireSuperAdmin } from "@/lib/requireAdmin";
import { SIGNERS, checkSignaturePng, getSigner, listSigners } from "@/lib/auto/signers";
import { cleanText, isSafeId } from "@/lib/auto/types";

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The list, or with ?id= one signature picture for the admin's own preview. */
export async function GET(request: NextRequest) {
  const guard = await requireAdmin(request);
  if (!guard.ok) return guard.response;

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ signers: await listSigners() });
  const signer = isSafeId(id) ? await getSigner(id) : null;
  if (!signer?.png) return no("No signature here.", 404);
  return new NextResponse(Buffer.from(signer.png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}

/** Adds a signer, or with an id changes one. The picture may be left out when changing. */
export async function POST(request: NextRequest) {
  const guard = await requireSuperAdmin(request);
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => null)) as { id?: unknown; name?: unknown; title?: unknown; png?: unknown } | null;
  const name = cleanText(body?.name);
  const title = cleanText(body?.title);
  if (!name || name.length > 120 || title.length > 120) return no("Write the mentor's name (and keep it short).");

  const png = typeof body?.png === "string" && body.png ? body.png : null;
  if (png) {
    const problem = checkSignaturePng(new Uint8Array(Buffer.from(png, "base64")));
    if (problem) return no(problem);
  }

  const col = getAdminDb().collection(SIGNERS);
  const fields = { name, title, ...(png ? { pngBase64: png } : {}), updatedAt: new Date().toISOString() };
  if (body?.id !== undefined) {
    if (!isSafeId(body.id) || !(await col.doc(body.id).get()).exists) return no("That mentor was not found.", 404);
    await col.doc(body.id).update(fields);
    return NextResponse.json({ id: body.id });
  }
  if (!png) return no("Add the signature picture.");
  const ref = await col.add({ ...fields, hidden: false, createdAt: fields.updatedAt });
  return NextResponse.json({ id: ref.id });
}

/** Hides, never deletes: certificates they signed can still be made again. */
export async function DELETE(request: NextRequest) {
  const guard = await requireSuperAdmin(request);
  if (!guard.ok) return guard.response;

  const id = new URL(request.url).searchParams.get("id");
  if (!isSafeId(id)) return no("That mentor was not found.", 404);
  const ref = getAdminDb().collection(SIGNERS).doc(id);
  if (!(await ref.get()).exists) return no("That mentor was not found.", 404);
  await ref.update({ hidden: true });
  return NextResponse.json({ ok: true });
}
