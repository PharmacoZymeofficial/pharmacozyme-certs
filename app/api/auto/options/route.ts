import { getAdminDb } from "@/lib/firebase.admin";
import { readBridgeRequest } from "@/lib/auto/bridgeAuth";
import { AUTO_KINDS, missingTemplateFields } from "@/lib/auto/kinds";
import { getAutoSettings } from "@/lib/auto/settings";
import { listSigners } from "@/lib/auto/signers";

/** What the academy needs to set a course up: the mode, which kinds are ready, who can sign. */
export async function POST(request: Request) {
  const call = await readBridgeRequest(request);
  if (!call.ok) return call.response;

  const [settings, signers] = await Promise.all([getAutoSettings(), listSigners()]);
  const kinds = await Promise.all(
    AUTO_KINDS.map(async (kind) => {
      const id = settings.slots[kind];
      const template = id ? await getAdminDb().collection("certificateTemplates").doc(id).get() : null;
      const missing = template?.exists ? missingTemplateFields(kind, template.data()?.positions) : ["Template"];
      return [kind, { ready: missing.length === 0, missing }] as const;
    })
  );
  return Response.json({ mode: settings.mode, kinds: Object.fromEntries(kinds), signers });
}
