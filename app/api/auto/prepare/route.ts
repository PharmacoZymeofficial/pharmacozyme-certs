import { getAdminDb } from "@/lib/firebase.admin";
import { callAppsScript } from "@/lib/appsScript";
import { readBridgeRequest } from "@/lib/auto/bridgeAuth";
import { getAutoSettings } from "@/lib/auto/settings";
import { parsePrepareRequest, prepareProgram, PrepareBusy, SheetProblem } from "@/lib/auto/prepare";

export const maxDuration = 60;

/** The academy turns a batch on: make its lists and their tabs. Signed calls only. */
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
    if (e instanceof SheetProblem) {
      return Response.json({ error: "The batch's Google Sheet could not be opened. Check that the certificate app's Google account may edit it, then try again." }, { status: 422 });
    }
    return Response.json({ error: "The Google Sheet could not be made. Try again in a minute." }, { status: 502 });
  }
}
