import { NextResponse } from "next/server";
import type { SessionPayload } from "@/lib/session";
import { getAutoSettings } from "@/lib/auto/settings";
import { isSafeId } from "@/lib/auto/types";

/**
 * Nobody looks at an automatic certificate before it goes out, so a template chosen
 * for them may only be changed or deleted by the main admin. null = go ahead.
 */
export async function templateLocked(session: Pick<SessionPayload, "role">, id: unknown): Promise<NextResponse | null> {
  // Firestore reads "abc/" as "abc", so only a plain id can be compared with the chosen ones.
  if (!isSafeId(id)) return NextResponse.json({ error: "Unknown template." }, { status: 400 });
  if (session.role === "super_admin") return null;
  const { slots } = await getAutoSettings();
  if (!Object.values(slots).includes(id)) return null;
  return NextResponse.json({ error: "This template is used for automatic certificates. Only the main admin can change or delete it." }, { status: 403 });
}
