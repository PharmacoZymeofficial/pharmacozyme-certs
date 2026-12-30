/**
 * Certificate emails: the HTML and the Brevo call, shared by the admin's bulk
 * send (app/api/send-email) and the automatic certificates (lib/auto).
 */
// Brevo REST API — separate API keys per Brevo account
export const BREVO_SENDERS: Record<string, { name: string; apiKey: string | undefined; statsKey: string }> = {
  "info@pharmacozyme.com": {
    name: "PharmacoZyme Official",
    apiKey: process.env.BREVO_API_KEY_PHARMACOZYME,
    statsKey: "brevo_pharmacozyme",
  },
  "info@pzacademy.pharmacozyme.com": {
    name: "PZ Academy",
    apiKey: process.env.BREVO_API_KEY_ACADEMY,
    statsKey: "brevo_pzacademy",
  },
};

class BrevoError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function sendViaBrevoApi({
  apiKey, senderName, senderEmail, toEmail, toName, subject, html, attachmentBase64, attachmentName, signal,
}: {
  apiKey: string; senderName: string; senderEmail: string;
  toEmail: string; toName?: string; subject: string; html: string;
  attachmentBase64?: string; attachmentName?: string; signal?: AbortSignal;
}) {
  const body: Record<string, unknown> = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: toEmail, ...(toName ? { name: toName } : {}) }],
    subject,
    htmlContent: html,
    trackClicks: false,
    trackOpens: false,
    headers: {
      "List-Unsubscribe": "<mailto:pharmacozymeofficial@gmail.com?subject=Unsubscribe>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      "Precedence": "bulk",
      "X-Auto-Response-Suppress": "OOF, DR, RN, NRN, AutoReply",
    },
  };
  if (attachmentBase64 && attachmentName) {
    body.attachment = [{ content: attachmentBase64, name: attachmentName }];
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", "accept": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new BrevoError(`Brevo API ${res.status}: ${(err as { message?: string }).message || JSON.stringify(err)}`, res.status);
  }
  return res.json();
}

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://cert.pharmacozyme.com";
export const VERIFY_URL = process.env.NEXT_PUBLIC_VERIFY_URL || `${BASE_URL}/verify`;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Puts one person's details into the admin's message. The message may hold HTML; the details may not. */
export function fillPlaceholders(message: string, p: { name?: string; certificateId?: string }): string {
  const link = `${VERIFY_URL}?certId=${encodeURIComponent(p.certificateId || "")}`;
  return (message || "")
    .replace(/\[Name\]/g, () => escapeHtml(p.name || ""))
    .replace(/\[CertificateID\]/g, () => escapeHtml(p.certificateId || ""))
    .replace(/\[VerificationLink\]/g, () => escapeHtml(link));
}

export function buildEmailHtml(p: {
  name: string; certificateId: string; emailMessage: string;
  driveLink?: string; pdfBase64?: string; email: string; orgName: string;
  /** Small line under the sender's name. */
  heading?: string;
}): string {
  const { emailMessage, pdfBase64 } = p;
  const name = escapeHtml(p.name || "");
  const certificateId = escapeHtml(p.certificateId || "");
  const email = escapeHtml(p.email);
  const orgName = escapeHtml(p.orgName);
  const heading = escapeHtml(p.heading || "Certificate of Achievement");
  const driveLink = p.driveLink && /^https:\/\//i.test(p.driveLink) ? escapeHtml(p.driveLink) : "";
  const checkLink = escapeHtml(`${VERIFY_URL}?certId=${encodeURIComponent(p.certificateId || "")}`);
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #f4f7f5; font-family: Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f7f5; padding: 30px 10px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 480px; background-color: #ffffff; border-radius: 8px; border: 1px solid #d1e7d8;">
          <!-- Header -->
          <tr>
            <td style="background-color: #1b4332; padding: 24px 32px; border-radius: 8px 8px 0 0; text-align: center;">
              <p style="margin: 0; color: #ffffff; font-size: 18px; font-weight: bold; letter-spacing: 0.5px;">${orgName}</p>
              <p style="margin: 6px 0 0; color: #95d5b2; font-size: 12px; letter-spacing: 1.5px; text-transform: uppercase;">${heading}</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 32px;">
              <p style="margin: 0 0 16px; color: #1b4332; font-size: 15px;">Dear <strong>${name || "Participant"}</strong>,</p>
              <p style="margin: 0 0 20px; color: #555555; font-size: 14px; line-height: 1.6;">
                Congratulations! Your certificate has been issued. Please find the details below.
              </p>
              <!-- Cert ID box -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f0fdf4; border: 1px solid #95d5b2; border-radius: 6px; margin-bottom: 20px;">
                <tr>
                  <td style="padding: 16px 20px;">
                    <p style="margin: 0; color: #6b7280; font-size: 11px; text-transform: uppercase; letter-spacing: 1px;">Certificate ID</p>
                    <p style="margin: 6px 0 0; color: #1b4332; font-size: 18px; font-weight: bold; font-family: monospace;">${certificateId || "N/A"}</p>
                  </td>
                </tr>
              </table>
              ${driveLink && !pdfBase64 ? `
              <!-- Primary: Download PDF -->
              <p style="margin: 0 0 8px; color: #1b4332; font-size: 14px; font-weight: bold;">Download your certificate:</p>
              <p style="margin: 0 0 20px; font-size: 14px;">
                <a href="${driveLink}" style="color: #1b4332; font-weight: bold; text-decoration: underline;">Download Certificate PDF</a>
              </p>
              ` : pdfBase64 ? `
              <p style="margin: 0 0 20px; color: #555555; font-size: 14px;">Your certificate PDF is attached to this email.</p>
              ` : ""}
              <!-- Verify link -->
              <p style="margin: 0 0 4px; color: #6b7280; font-size: 12px;">Verify your certificate online:</p>
              <p style="margin: 0; font-size: 12px;">
                <a href="${checkLink}" style="color: #2d6a4f;">${checkLink}</a>
              </p>
              ${emailMessage ? `
              <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;">
              <p style="margin: 0; color: #555555; font-size: 13px; line-height: 1.6;">${emailMessage.replace(/\n/g, "<br>")}</p>
              ` : ""}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f0fdf4; padding: 16px 32px; border-radius: 0 0 8px 8px; text-align: center; border-top: 1px solid #d1e7d8;">
              <p style="margin: 0; color: #6b7280; font-size: 11px;">PharmacoZyme Certificate System &bull; Sent to: ${email}</p>
              <p style="margin: 6px 0 0; color: #9ca3af; font-size: 10px;">If you did not expect this email, please ignore it.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** What happened to one email. "unsure": it may have gone out, so never resend it unasked. */
export type SendOutcome = "sent" | "limit" | "refused" | "unsure";

const SEND_TIMEOUT_MS = 20_000;
const CHECK_TIMEOUT_MS = 8_000;
/** Stop a little early: several certificates go out at once, and other emails share the account. */
const KEEP_BACK = 10;
const USED_UP = "Today's emails are used up. It will be sent when there are emails left.";

/**
 * Null when there is room for one more email. Over its daily limit Brevo still
 * says yes and then holds the email, so its yes alone does not mean "sent".
 */
async function noRoom(apiKey: string): Promise<{ outcome: SendOutcome; detail: string } | null> {
  try {
    const res = await fetch("https://api.brevo.com/v3/account", {
      headers: { "api-key": apiKey, accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (res.status === 401 || res.status === 403) return { outcome: "refused", detail: `The email service refused the sender (${res.status}).` };
    if (!res.ok) throw new Error(`Brevo account ${res.status}`);
    const { plan } = (await res.json()) as { plan?: { type?: string; creditsType?: string; credits?: number }[] };
    const counted = (plan ?? []).filter((p) => p.type !== "sms" && p.creditsType === "sendLimit" && typeof p.credits === "number");
    if (counted.length === 0) return null; // a plan without a limit
    return counted.reduce((sum, p) => sum + p.credits!, 0) < KEEP_BACK ? { outcome: "limit", detail: USED_UP } : null;
  } catch (e) {
    console.error("Could not read the emails left", e);
    return { outcome: "limit", detail: "Could not check how many emails are left. It will be tried again later." };
  }
}

export async function sendCertificateEmail(p: {
  sender: string; toEmail: string; toName: string; subject: string; html: string; pdfBase64: string; fileName: string;
}): Promise<{ outcome: SendOutcome; detail: string }> {
  const sender = BREVO_SENDERS[p.sender];
  if (!sender?.apiKey) return { outcome: "refused", detail: "The sender email is not set up." };
  const full = await noRoom(sender.apiKey);
  if (full) return full;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), SEND_TIMEOUT_MS);
  try {
    await sendViaBrevoApi({
      apiKey: sender.apiKey, senderName: sender.name, senderEmail: p.sender, toEmail: p.toEmail, toName: p.toName,
      subject: p.subject, html: p.html, attachmentBase64: p.pdfBase64, attachmentName: p.fileName, signal: stop.signal,
    });
    return { outcome: "sent", detail: "" };
  } catch (e) {
    const status = e instanceof BrevoError ? e.status : 0;
    if (status === 402 || status === 429) return { outcome: "limit", detail: "The daily email limit is used up." };
    if (status >= 400 && status < 500) return { outcome: "refused", detail: `The email service refused it (${status}).` };
    return { outcome: "unsure", detail: "The email service gave no clear answer." };
  } finally {
    clearTimeout(timer);
  }
}
