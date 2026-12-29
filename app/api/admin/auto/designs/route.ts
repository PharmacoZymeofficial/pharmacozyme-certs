import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase.admin";
import { logActivity } from "@/lib/activity";
import { RenderProblem } from "@/lib/certificateRender";
import { requireSuperAdmin } from "@/lib/requireAdmin";
import { drawSample, readChoice } from "@/lib/auto/designs";
import { KIND_NAMES } from "@/lib/auto/kinds";
import { SETTINGS_PATH, mergeSettings, readSettings } from "@/lib/auto/settings";
import type { Wording } from "@/lib/auto/wording";

export const maxDuration = 60;

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const CHANGED = "Someone else changed this design meanwhile. Close this and open it again.";
const same = (a: Wording, b: Partial<Wording> | null | undefined) => a.line === b?.line && a.ending === b?.ending;

/** The wizard's Save: the wording and the chosen design, together or not at all. Sends nothing. */
export async function PUT(request: NextRequest) {
  const guard = await requireSuperAdmin(request);
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const choice = await readChoice(body);
    if (!choice.ok) return no(choice.reason);
    const c = choice.value;
    if (!same(c.old, body?.was as Partial<Wording> | undefined)) return no(CHANGED, 409);

    // Nobody looks at automatic certificates one by one, so both must work before this is stored.
    await Promise.all([drawSample(c, "short"), drawSample(c, "long")]);

    const db = getAdminDb();
    const template = db.collection("certificateTemplates").doc(c.templateId);
    const settingsRef = db.collection(SETTINGS_PATH[0]).doc(SETTINGS_PATH[1]);
    const updatedAt = new Date().toISOString();
    const settings = await db.runTransaction(async (tx) => {
      const [now, s] = await Promise.all([tx.get(template), tx.get(settingsRef)]);
      if (JSON.stringify(now.data()?.positions) !== JSON.stringify(c.before)) return null;
      const next = mergeSettings(readSettings(s.data()), { slots: { [c.kind]: c.templateId } });
      tx.update(template, { positions: c.after, updatedAt });
      tx.set(settingsRef, { ...next, updatedAt });
      return next;
    });
    if (!settings) return no(CHANGED, 409);

    const ending = c.old.ending === c.wording.ending ? "" : c.wording.ending ? ", ending added" : ", ending removed";
    const words = c.old.line === c.wording.line ? `“${c.old.line}”` : `“${c.old.line}” is now “${c.wording.line}”`;
    await logActivity({
      type: "wording_changed", adminName: guard.session.displayName, adminEmail: guard.session.email, count: 1,
      details: `${KIND_NAMES[c.kind]}: ${words}${ending} (${c.templateName})`,
    });
    return NextResponse.json({ settings });
  } catch (e) {
    if (e instanceof RenderProblem) return no(e.message, 422);
    console.error("Saving a design failed", e instanceof Error ? e.message : e);
    return no("Not saved. Try again.", 500);
  }
}
