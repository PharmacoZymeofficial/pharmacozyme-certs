import { getAdminDb } from "@/lib/firebase.admin";
import type { RenderPositions } from "@/lib/certificateRender";
import { renderAutoCertificate } from "@/lib/auto/issueDeps";
import { SAMPLE_SIGNATURE_PNG } from "@/lib/auto/samplePng";
import { sampleRequest } from "@/lib/auto/sampleRequest";
import { KIND_NAMES, SAMPLE_VALUES, isAutoKind, isSafeId, issueDateText, missingTemplateFields, type AutoKind } from "@/lib/auto/types";
import { applyWording, checkLine, readWording, type Wording } from "@/lib/auto/wording";

export interface DesignChoice {
  kind: AutoKind; templateId: string; templateName: string;
  /** As stored now, and as they would be with the new wording. */
  before: RenderPositions; after: RenderPositions;
  old: Wording; wording: Wording;
}

/** What the wizard sent, checked against the design itself. */
export async function readChoice(body: Record<string, unknown> | null): Promise<{ ok: true; value: DesignChoice } | { ok: false; reason: string }> {
  const no = (reason: string) => ({ ok: false as const, reason });
  if (!body || !isAutoKind(body.kind) || !isSafeId(body.templateId)) return no("Choose a design first.");
  const { kind, templateId } = body;
  const data = (await getAdminDb().collection("certificateTemplates").doc(templateId).get()).data();
  if (!data) return no("That design no longer exists. Choose another.");
  const missing = missingTemplateFields(kind, data.positions);
  if (missing.length > 0) return no(`${KIND_NAMES[kind]}: this design is missing ${missing.join(", ")}.`);

  const before = data.positions as RenderPositions;
  const old = readWording(before);
  if (!old) return no("This design has its own wording. Choose it under Advanced.");
  const w = body.wording as Partial<Wording> | undefined;
  const line = checkLine(w?.line);
  if (!line.ok) return no(line.reason);
  const after = applyWording(kind, before, { line: line.line, ending: w?.ending === true });
  return { ok: true, value: { kind, templateId, templateName: String(data.name ?? ""), before, after, old, wording: readWording(after)! } };
}

/** The certificate exactly as it would be made, with made-up details. Writes nothing. */
export function drawSample(c: DesignChoice, size: "short" | "long", signerId?: string): Promise<Uint8Array> {
  const request = sampleRequest(c.kind, size);
  const signer = signerId ? undefined : { name: SAMPLE_VALUES["Signer Name"], title: "", png: new Uint8Array(Buffer.from(SAMPLE_SIGNATURE_PNG, "base64")) };
  return renderAutoCertificate({ ...request, signerId: signerId ?? "sample" }, "PZ-2026-SAMPLE00", issueDateText(new Date()), c.templateId, signer, c.after);
}
