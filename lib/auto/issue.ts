import { RenderProblem } from "@/lib/certificateRender";
import type { SendOutcome } from "@/lib/emailSend";
import { buildCertificateUrl } from "@/lib/urls";
import { emailAllowed, type AutoSettings } from "@/lib/auto/settings";
import { KIND_NAMES, issueKey, type IssueRequest } from "@/lib/auto/types";

/**
 * Makes one automatic certificate: PDF, Drive, email, Sheet. Progress is saved
 * after every step, so asking again goes on from the first step not done, and
 * asking for a finished one does nothing. The email is sent at most once.
 */
export type EmailState = "none" | "sending" | "sent" | "limit" | "unsure" | "refused";

export interface AutoRecord {
  key: string;
  request: IssueRequest;
  databaseId: string;
  certId: string;
  issueDate: string;
  /** The template the Drive file was made with. "" until then. */
  templateId: string;
  driveLink: string;
  driveFileId: string;
  sheetDone: boolean;
  emailState: EmailState;
  leaseUntil: number;
}

export interface IssueResult {
  /** retry: ask again later. needs_you / email_unsure: an admin must look. refused: not allowed now. */
  status: "done" | "retry" | "needs_you" | "email_unsure" | "refused";
  certId: string;
  url: string;
  steps: { drive: boolean; sheet: boolean; email: EmailState };
  reason: string;
}

export type Claim = { record: AutoRecord; deleted?: boolean } | { busy: true } | { missingList: true } | { missingStart: true };

export interface IssueDeps {
  now(): Date;
  settings(): Promise<AutoSettings>;
  signer(id: string): Promise<{ name: string; title: string; png: Uint8Array | null } | null>;
  /** Creates the record, participant and certificate, or finds them, and takes the lease. */
  claim(r: IssueRequest, key: string): Promise<Claim>;
  save(key: string, patch: Partial<AutoRecord>): Promise<void>;
  render(rec: AutoRecord, templateId: string): Promise<Uint8Array>;
  uploadDrive(rec: AutoRecord, pdf: Uint8Array): Promise<{ link: string; fileId: string }>;
  writeSheet(rec: AutoRecord): Promise<void>;
  sendEmail(rec: AutoRecord, pdf: Uint8Array, sender: string): Promise<{ outcome: SendOutcome; detail: string }>;
  /** Shows the result on the participant and certificate; `live` makes the list public. */
  markIssued(rec: AutoRecord, live: boolean): Promise<void>;
}

const UNSURE = "The email may or may not have arrived. Check, then choose to send it again.";

function result(status: IssueResult["status"], reason: string, rec?: AutoRecord): IssueResult {
  return {
    status, reason,
    certId: rec?.certId ?? "",
    url: rec ? buildCertificateUrl(rec.certId) : "",
    steps: { drive: !!rec?.driveFileId, sheet: rec?.sheetDone ?? false, email: rec?.emailState ?? "none" },
  };
}

export async function issueCertificate(r: IssueRequest, deps: IssueDeps): Promise<IssueResult> {
  // Everything that can be refused is refused here, before anything is written.
  const settings = await deps.settings();
  const notAllowed = settings.mode === "test" ? "Test mode: this email is not on the test list." : "Automatic certificates are off.";
  if (!emailAllowed(settings, r.email)) return result("refused", notAllowed);
  const slot = settings.slots[r.kind];
  if (!slot) return result("needs_you", `No fixed template is chosen for ${KIND_NAMES[r.kind]}.`);
  if (!settings.sender) return result("needs_you", "No sender email is chosen.");
  const signer = await deps.signer(r.signerId);
  if (!signer) return result("needs_you", "The mentor who signs was not found.");
  if (!signer.png) return result("needs_you", `${signer.name} has no signature yet.`);

  const key = issueKey(r);
  const claim = await deps.claim(r, key);
  if ("busy" in claim) return result("retry", "Already being made");
  if ("missingList" in claim) return result("needs_you", "This course is not set up in the certificate app yet.");
  if ("missingStart" in claim) return result("needs_you", "Open Setup in PZ Academy and say how the certificate numbers start. Then try again.");

  let rec = claim.record;
  const save = async (patch: Partial<AutoRecord>) => {
    await deps.save(key, patch);
    rec = { ...rec, ...patch };
  };

  try {
    if (claim.deleted) {
      const finished = rec.sheetDone && rec.emailState === "sent";
      return finished ? result("done", "", rec) : result("needs_you", "An admin deleted or changed this certificate.", rec);
    }
    // The email goes to the saved address, which can differ from the one just checked.
    if (!emailAllowed(settings, rec.request.email)) return result("refused", notAllowed, rec);

    // An earlier call died between "sending" and the answer. Even a "send again"
    // stops here once: it may be the very request that died.
    const interrupted = rec.emailState === "sending";
    if (interrupted) await save({ emailState: "unsure" });

    let pdf: Uint8Array | null = null;
    const getPdf = async () => (pdf ??= await deps.render(rec, rec.templateId || slot));

    if (!rec.driveFileId) {
      const bytes = await getPdf();
      try {
        const file = await deps.uploadDrive(rec, bytes);
        await save({ driveLink: file.link, driveFileId: file.fileId, templateId: slot });
      } catch (e) {
        console.error(`Automatic certificate ${rec.certId}: Drive failed`, e);
        return result("retry", "Google Drive did not take the file.", rec);
      }
    }

    let emailDetail = "";
    if (rec.emailState !== "sent" && (rec.emailState !== "unsure" || (r.allowResend && !interrupted))) {
      const bytes = await getPdf();
      await save({ emailState: "sending" });
      const sent = await deps.sendEmail(rec, bytes, settings.sender).catch((e) => {
        console.error(`Automatic certificate ${rec.certId}: email crashed`, e);
        return { outcome: "unsure" as const, detail: "" };
      });
      emailDetail = sent.detail;
      await save({ emailState: sent.outcome, sheetDone: false }); // the Sheet shows whether it was emailed
    }

    // After the email, so one write carries the final answer. Its failure never holds the email back.
    if (!rec.sheetDone) {
      try {
        await deps.markIssued(rec, settings.mode === "live");
        await deps.writeSheet(rec);
        await save({ sheetDone: true });
      } catch (e) {
        console.error(`Automatic certificate ${rec.certId}: Sheet failed`, e);
      }
    }

    if (rec.emailState === "unsure") return result("email_unsure", UNSURE, rec);
    if (rec.emailState === "refused") return result("needs_you", emailDetail || "The email was refused.", rec);
    if (rec.emailState === "limit") return result("retry", emailDetail || "The daily email limit is used up.", rec);
    return rec.sheetDone ? result("done", "", rec) : result("retry", "The Google Sheet did not take the row.", rec);
  } catch (e) {
    if (e instanceof RenderProblem) return result(e.retry ? "retry" : "needs_you", e.message, rec);
    console.error(`Automatic certificate ${rec.certId} failed`, e);
    return result("retry", "Something went wrong while making it.", rec);
  } finally {
    await deps.save(key, { leaseUntil: 0 }).catch(() => {}); // it runs out by itself anyway
  }
}
