import { NextRequest, NextResponse } from "next/server";
import { RenderProblem } from "@/lib/certificateRender";
import { requireAdmin } from "@/lib/requireAdmin";
import { renderAutoCertificate } from "@/lib/auto/issueDeps";
import { getAutoSettings } from "@/lib/auto/settings";
import { checkSignaturePng, getSigner, isPlainName } from "@/lib/auto/signers";
import { AUTO_KINDS, SAMPLE_VALUES, cleanText, isSafeId, issueDateText, type IssueRequest } from "@/lib/auto/types";

export const maxDuration = 60;

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** What a mentor's name and signature will look like on a certificate, before saving. Writes nothing. */
export async function POST(request: NextRequest) {
  const guard = await requireAdmin(request);
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => null)) as { id?: unknown; name?: unknown; title?: unknown; png?: unknown } | null;
  const name = cleanText(body?.name).normalize("NFC");
  const title = cleanText(body?.title);
  if (!name || name.length > 120 || title.length > 120) return no("Write the mentor's name (and keep it short).");
  if (!isPlainName(name)) return no("Write the name in plain English letters.");

  let png: Uint8Array | null = null;
  if (typeof body?.png === "string" && body.png) {
    png = new Uint8Array(Buffer.from(body.png, "base64"));
    const problem = checkSignaturePng(png);
    if (problem) return no(problem);
  } else if (isSafeId(body?.id)) {
    png = (await getSigner(body.id))?.png ?? null;
  }
  if (!png) return no("Add the signature picture.");

  const { slots } = await getAutoSettings();
  const kind = AUTO_KINDS.find((k) => slots[k]);
  if (!kind) return no("No template is chosen yet, so there is no sample to show.", 409);

  const sample: IssueRequest = {
    kind, courseId: "sample", personId: "sample", signerId: "sample", studentName: "Ayesha Khan Yousafzai", email: "sample@example.com",
    programTitle: SAMPLE_VALUES["Program Title"], masterTitle: SAMPLE_VALUES["Master Title"],
    module: { id: "sample", number: Number(SAMPLE_VALUES["Module Number"]), title: SAMPLE_VALUES["Module Title"] },
    quizPlace: SAMPLE_VALUES["Quiz Place"], batch: SAMPLE_VALUES.Batch, allowResend: false,
  };
  try {
    const pdf = await renderAutoCertificate(sample, "PZ-SAMPLE", issueDateText(new Date()), slots[kind]!, { name, title, png });
    return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof RenderProblem) return no(e.message, 422);
    console.error("Signature sample failed", e instanceof Error ? e.message : e);
    return no("The sample could not be made.", 500);
  }
}
