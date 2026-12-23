import { getAdminDb } from "@/lib/firebase.admin";
import { callAppsScript } from "@/lib/appsScript";
import { readBridgeRequest } from "@/lib/auto/bridgeAuth";
import { getAutoSettings } from "@/lib/auto/settings";
import { parsePrepareRequest, prepareProgram, PrepareBusy } from "@/lib/auto/prepare";

export const maxDuration = 60;

/** The academy turns a course on: make its Sheet and lists. Signed calls only. */
export async function POST(request: Request) {
  const call = await readBridgeRequest(request);
  if (!call.ok) return call.response;
  const parsed = parsePrepareRequest(call.body);
  if (!parsed.ok) return Response.json({ error: parsed.reason }, { status: 400 });

  try {
    const out = await prepareProgram(parsed.value, {
      db: getAdminDb(), callScript: callAppsScript, now: () => new Date(),
      editors: async () => (await getAutoSettings()).sheetEditors,
    });
    return Response.json(out);
  } catch (e) {
    if (e instanceof PrepareBusy) return Response.json({ error: e.message }, { status: 409 });
    console.error("Preparing automatic lists failed", e);
    return Response.json({ error: "The Google Sheet could not be made. Try again in a minute." }, { status: 502 });
  }
}
