import { readBridgeRequest } from "@/lib/auto/bridgeAuth";
import { certificateEmail } from "@/lib/auto/issueDeps";
import { getAutoSettings } from "@/lib/auto/settings";
import { parseIssueRequest } from "@/lib/auto/types";

/** The email one student would get, word for word, with a sample certificate ID. Writes nothing, sends nothing. */
export async function POST(request: Request) {
  const call = await readBridgeRequest(request);
  if (!call.ok) return call.response;
  const parsed = parseIssueRequest(call.body);
  if (!parsed.ok) return Response.json({ error: parsed.reason }, { status: 400 });
  try {
    const { sender } = await getAutoSettings();
    if (!sender) return Response.json({ error: "No sender email is chosen in the certificate app." }, { status: 422 });
    const { orgName, subject, html } = certificateEmail(parsed.value, "PZ-SAMPLE", sender);
    return Response.json(
      { fromName: orgName, fromEmail: sender, to: parsed.value.email, subject, html },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("Email preview failed", e);
    return Response.json({ error: "The email could not be shown." }, { status: 500 });
  }
}
