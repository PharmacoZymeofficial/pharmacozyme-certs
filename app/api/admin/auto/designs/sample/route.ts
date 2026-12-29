import { NextRequest, NextResponse } from "next/server";
import { RenderProblem } from "@/lib/certificateRender";
import { requireAdmin } from "@/lib/requireAdmin";
import { drawSample, readChoice } from "@/lib/auto/designs";
import { isSafeId } from "@/lib/auto/types";

export const maxDuration = 60;

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The wizard's picture of a certificate, with wording that is not saved yet. Writes nothing. */
export async function POST(request: NextRequest) {
  const guard = await requireAdmin(request);
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const choice = await readChoice(body);
    if (!choice.ok) return no(choice.reason);
    const pdf = await drawSample(choice.value, body?.size === "long" ? "long" : "short", isSafeId(body?.signerId) ? body.signerId : undefined);
    return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof RenderProblem) return no(e.message, 422);
    console.error("Wizard sample failed", e instanceof Error ? e.message : e);
    return no("The sample could not be made. Try again.", 500);
  }
}
