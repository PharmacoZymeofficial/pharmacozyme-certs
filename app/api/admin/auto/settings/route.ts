import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase.admin";
import { requireAdmin, requireSuperAdmin } from "@/lib/requireAdmin";
import { BREVO_SENDERS } from "@/lib/emailSend";
import { SETTINGS_PATH, getAutoSettings, mergeSettings, readSettings, type AutoSettings } from "@/lib/auto/settings";
import { KIND_NAMES, missingTemplateFields, type AutoKind } from "@/lib/auto/kinds";

const no = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(request);
  if (!guard.ok) return guard.response;
  const senders = Object.entries(BREVO_SENDERS).map(([email, s]) => ({ email, name: s.name, ready: !!s.apiKey }));
  return NextResponse.json({ settings: await getAutoSettings(), senders });
}

export async function PUT(request: NextRequest) {
  const guard = await requireSuperAdmin(request);
  if (!guard.ok) return guard.response;

  const patch = await request.json().catch(() => null);
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return no("Nothing was saved: the request could not be read.");

  const db = getAdminDb();
  const ref = db.collection(SETTINGS_PATH[0]).doc(SETTINGS_PATH[1]);
  const templates = db.collection("certificateTemplates");
  const out = await db.runTransaction(async (tx): Promise<{ error: string } | { settings: AutoSettings }> => {
    const now = readSettings((await tx.get(ref)).data());
    const next = mergeSettings(now, patch);
    if (next.sender && !BREVO_SENDERS[next.sender]) return { error: "That sender email is not one of ours." };
    if (next.mode === "live" && !next.sender) return { error: "Choose the sender email before going live." };

    // Slots that did not change are not checked again: a template deleted later must
    // never stop an admin from switching this off. Going live checks them all.
    const goingLive = next.mode === "live" && now.mode !== "live";
    for (const [kind, id] of Object.entries(next.slots) as [AutoKind, string][]) {
      if (!goingLive && now.slots[kind] === id) continue;
      const snap = await tx.get(templates.doc(id));
      if (!snap.exists) return { error: `${KIND_NAMES[kind]}: that template no longer exists.` };
      const missing = missingTemplateFields(kind, snap.data()?.positions);
      if (missing.length > 0) return { error: `${KIND_NAMES[kind]}: the template is missing ${missing.join(", ")}.` };
    }
    tx.set(ref, { ...next, updatedAt: new Date().toISOString() });
    return { settings: next };
  });
  return "error" in out ? no(out.error) : NextResponse.json(out);
}
