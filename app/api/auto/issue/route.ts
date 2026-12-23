import { readBridgeRequest } from "@/lib/auto/bridgeAuth";
import { issueCertificate } from "@/lib/auto/issue";
import { createIssueDeps } from "@/lib/auto/issueDeps";
import { parseIssueRequest } from "@/lib/auto/types";

export const maxDuration = 60;

/** Makes and sends one certificate. Signed calls only; asking twice gives the same one. */
export async function POST(request: Request) {
  const call = await readBridgeRequest(request);
  if (!call.ok) return call.response;
  const parsed = parseIssueRequest(call.body);
  if (!parsed.ok) return Response.json({ error: parsed.reason }, { status: 400 });
  try {
    return Response.json(await issueCertificate(parsed.value, createIssueDeps()));
  } catch (e) {
    console.error("Automatic certificate failed before it started", e);
    return Response.json({ error: "Something went wrong. Try again later." }, { status: 500 });
  }
}
