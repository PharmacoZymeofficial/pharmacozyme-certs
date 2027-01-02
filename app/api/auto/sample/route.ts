import { RenderProblem } from "@/lib/certificateRender";
import { readBridgeRequest } from "@/lib/auto/bridgeAuth";
import { createIssueDeps, renderAutoCertificate } from "@/lib/auto/issueDeps";
import { KIND_NAMES } from "@/lib/auto/kinds";
import { getAutoSettings } from "@/lib/auto/settings";
import { issueDateText, parseIssueRequest } from "@/lib/auto/types";

export const maxDuration = 60;

/**
 * A sample of what a course's certificate will look like, with a long made-up name,
 * or with the student's own (`ownName`). Writes nothing, sends nothing.
 */
export async function POST(request: Request) {
  const call = await readBridgeRequest(request);
  if (!call.ok) return call.response;
  const body = (call.body && typeof call.body === "object" ? call.body : {}) as Record<string, unknown>;
  const madeUp = body.ownName === true ? {} : { studentName: "Ayesha Khan Yousafzai" };
  const parsed = parseIssueRequest({ ...body, ...madeUp, email: "sample@example.com", personId: "sample" });
  if (!parsed.ok) return Response.json({ error: parsed.reason }, { status: 400 });

  const r = parsed.value;
  const no = (error: string) => Response.json({ error }, { status: 422 });
  try {
    const slot = (await getAutoSettings()).slots[r.kind];
    if (!slot) return no(`No fixed template is chosen for ${KIND_NAMES[r.kind]}.`);
    if (!(await createIssueDeps().signer(r.signerId))) return no("The mentor who signs was not found.");
    const pdf = await renderAutoCertificate(r, "PZ-SAMPLE", issueDateText(new Date()), slot);
    return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof RenderProblem) return no(e.message);
    console.error("Sample certificate failed", e);
    return Response.json({ error: "The sample could not be made." }, { status: 500 });
  }
}
