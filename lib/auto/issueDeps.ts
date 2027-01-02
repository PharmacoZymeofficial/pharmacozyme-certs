import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { logActivity } from "@/lib/activity";
import { callAppsScript } from "@/lib/appsScript";
import { RenderProblem, renderCertificatePdf, type RenderPositions } from "@/lib/certificateRender";
import { BREVO_SENDERS, buildEmailHtml, sendCertificateEmail } from "@/lib/emailSend";
import { getAdminDb } from "@/lib/firebase.admin";
import { namesChanged } from "@/lib/nameIndex";
import { fetchTemplatePdf } from "@/lib/templateBytes";
import { buildCertificateUrl } from "@/lib/urls";
import type { AutoRecord, IssueDeps } from "@/lib/auto/issue";
import { missingTemplateFields, optionalFields, type AutoKind } from "@/lib/auto/kinds";
import { getAutoSettings } from "@/lib/auto/settings";
import { getSigner } from "@/lib/auto/signers";
import { autoFieldValues, issueDateText, numberPrefix, programDocId, serialId, type IssueRequest } from "@/lib/auto/types";

/** The real services behind issueCertificate: Firestore, Drive, Sheets, Brevo. */
const LEASE_MS = 90_000;
const RECORDS = "autoCertificates";
/** One document for each start of a number, with the last one given: {"PZ-CPC-B1-M1-COP": { last: 12 }}. */
const COUNTERS = "certCounters";
const IN_MAX = 30; // what a Firestore `in` query accepts
const MAX_LOOKS = 40;

const EMAIL_HEADINGS: Record<AutoKind, string> = {
  course_completion: "Certificate of Completion",
  module_completion: "Certificate of Completion",
  workshop: "Certificate of Participation",
  webinar: "Certificate of Participation",
  excellence: "Certificate of Excellence",
  master: "Master Title",
};

/** Different for every certificate: Gmail folds emails with the same subject into one. */
const emailSubject = (q: IssueRequest) =>
  `Your ${q.module ? `Module ${q.module.number} ` : ""}${EMAIL_HEADINGS[q.kind]}: ${q.programTitle}`;

/** The email itself. The preview in PZ Academy uses it too, so both are always the same. */
export function certificateEmail(q: IssueRequest, certId: string, sender: string, driveLink = "") {
  const orgName = BREVO_SENDERS[sender]?.name ?? "PharmacoZyme";
  return {
    orgName,
    subject: emailSubject(q),
    html: buildEmailHtml({
      name: q.studentName, certificateId: certId, emailMessage: "", driveLink, pdfBase64: "attached",
      email: q.email, orgName, heading: EMAIL_HEADINGS[q.kind],
    }),
  };
}

const listRef = (id: string) => getAdminDb().collection("databases").doc(id);
const fileName = (rec: AutoRecord) => `${rec.request.studentName.replace(/[^a-zA-Z0-9]/g, "_")}_${rec.certId}.pdf`;
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

/**
 * The next number nobody has, made by hand or not. Certificates made by hand are only
 * participants, so both places are searched. Reads only: the caller saves `serial`.
 */
async function nextNumber(tx: Transaction, prefix: string, last: number): Promise<{ certId: string; serial: number }> {
  const db = getAdminDb();
  for (let look = 0, first = last + 1; look < MAX_LOOKS; look++, first += IN_MAX) {
    const ids = Array.from({ length: IN_MAX }, (_, i) => serialId(prefix, first + i));
    const [certificates, participants] = await Promise.all([
      tx.get(db.collection("certificates").where("uniqueCertId", "in", ids)),
      tx.get(db.collectionGroup("participants").where("certificateId", "in", ids)),
    ]);
    const taken = new Set([...certificates.docs.map((d) => d.data().uniqueCertId), ...participants.docs.map((d) => d.data().certificateId)]);
    const free = ids.findIndex((id) => !taken.has(id));
    if (free >= 0) return { certId: ids[free], serial: first + free };
  }
  throw new Error(`No free number found for ${prefix}`);
}

/** The script reports its own failures as a normal answer. */
async function script(action: string, payload: Record<string, unknown>) {
  const res = await callAppsScript(action, payload);
  if (!res || res.error) throw new Error(`Apps Script ${action}: ${res?.error || "empty answer"}`);
  return res;
}

/**
 * Draws one certificate the way automatic ones are drawn: anything doubtful stops it. Writes nothing.
 * `unsaved` and `unsavedPositions` are printed instead of the stored ones, for a sample before saving.
 */
export async function renderAutoCertificate(
  request: IssueRequest, certId: string, issueDate: string, templateId: string,
  unsaved?: { name: string; title: string; png: Uint8Array }, unsavedPositions?: RenderPositions,
): Promise<Uint8Array> {
  const [template, signer] = await Promise.all([
    getAdminDb().collection("certificateTemplates").doc(templateId).get(),
    unsaved ?? getSigner(request.signerId),
  ]);
  const data = template.data();
  if (!data) throw new RenderProblem("The fixed template was deleted. Choose another.");
  const positions: RenderPositions | undefined = unsavedPositions ?? data.positions;
  // The template may have been edited since it was chosen.
  const missing = missingTemplateFields(request.kind, positions);
  if (missing.length > 0) throw new RenderProblem(`The template is missing ${missing.join(", ")}.`);

  let pdf: Buffer<ArrayBuffer>;
  try {
    pdf = await fetchTemplatePdf(templateId, data);
  } catch (e) {
    console.error("Automatic certificate: template file", e);
    throw new RenderProblem("The template file could not be loaded.", true);
  }
  return renderCertificatePdf({
    templateBytes: pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength),
    positions,
    recipientName: request.studentName,
    certId,
    verificationUrl: buildCertificateUrl(certId),
    // Same colours as a certificate made by hand (CertificateGenerator).
    qrDarkColor: positions?.qr?.darkColor || "#1b4332",
    fieldValues: autoFieldValues(request, { name: signer?.name ?? "", title: signer?.title ?? "" }, issueDate),
    signaturePng: signer?.png ?? undefined,
    strict: true,
    optionalFields: optionalFields(request.kind),
  });
}

export function createIssueDeps(now: () => Date = () => new Date()): IssueDeps {
  const db = getAdminDb();

  return {
    now,
    settings: getAutoSettings,

    async signer(id) {
      const s = await getSigner(id);
      return s && !s.hidden ? s : null;
    },

    async claim(r, key) {
      const listId = programDocId(r.kind, r.batchId ?? r.courseId, r.module?.id ?? null);
      const signer = await getSigner(r.signerId);
      const refs = {
        record: db.collection(RECORDS).doc(key),
        list: listRef(listId),
        participant: listRef(listId).collection("participants").doc(key),
        certificate: db.collection("certificates").doc(key),
      };

      const out = await db.runTransaction(async (tx) => {
        const [recordSnap, listSnap, participantSnap, certificateSnap] = await Promise.all([
          tx.get(refs.record), tx.get(refs.list), tx.get(refs.participant), tx.get(refs.certificate),
        ]);
        const old = recordSnap.data() as AutoRecord | undefined;
        const at = now();
        if (old && old.leaseUntil > at.getTime()) return { busy: true as const };
        // The Certificates page deletes the certificate but keeps the participant, without its ID.
        const participant = participantSnap.data();
        if (old && (!certificateSnap.exists || participant?.certificateId !== old.certId)) return { record: old, deleted: true };
        const list = listSnap.data();
        if (!list) return { missingList: true as const };

        const leaseUntil = at.getTime() + LEASE_MS;
        const saved: IssueRequest = { ...r, allowResend: false };
        const person = (q: IssueRequest, issueDate: string) => ({
          participant: {
            name: q.studentName, email: q.email, signerId: q.signerId,
            autoFields: autoFieldValues(q, { name: signer?.name ?? "", title: signer?.title ?? "" }, issueDate),
          },
          certificate: { recipientName: q.studentName, recipientEmail: q.email },
        });

        if (old) {
          // Corrections count until they are printed; the email until it is sent.
          // An admin may have emailed it by hand while this one waited: that counts as sent.
          const byHand = participant?.emailSent === true && old.emailState !== "sent";
          const emailOpen = !byHand && old.emailState !== "sent" && old.emailState !== "sending";
          let request = old.request;
          if (!old.driveFileId) {
            request = saved;
            const p = person(request, old.issueDate);
            tx.update(refs.participant, p.participant);
            tx.update(refs.certificate, p.certificate);
          } else if (emailOpen && r.email !== old.request.email) {
            request = { ...old.request, email: r.email };
            tx.update(refs.participant, { email: r.email });
            tx.update(refs.certificate, { recipientEmail: r.email });
          }
          const patch = { request, leaseUntil, ...(byHand ? { emailState: "sent" as const, sheetDone: false } : {}) };
          tx.update(refs.record, patch);
          return { record: { ...old, ...patch } };
        }

        const prefix = numberPrefix(r);
        if (!prefix) return { missingStart: true as const };
        // Every new certificate of this kind goes through this one document, so no two get the same number.
        const counter = db.collection(COUNTERS).doc(prefix);
        const { certId, serial } = await nextNumber(tx, prefix, (await tx.get(counter)).data()?.last ?? 0);
        tx.set(counter, { last: serial });
        const url = buildCertificateUrl(certId);
        const issueDate = issueDateText(at);
        const createdAt = at.toISOString();
        const p = person(saved, issueDate);
        const record: AutoRecord = {
          key, request: saved, databaseId: listId, certId, issueDate, templateId: "",
          driveLink: "", driveFileId: "", sheetDone: false, emailState: "none", leaseUntil,
        };
        tx.set(refs.record, { ...record, createdAt });
        tx.set(refs.participant, {
          ...p.participant, certificateId: certId, certificateUrl: url, verificationUrl: url, status: "generated", issueDate,
          driveLink: "", driveFileId: "", emailSent: false, customFields: {}, createdAt, auto: true,
        });
        // The same fields CertificateGenerator writes.
        tx.set(refs.certificate, {
          uniqueCertId: certId, ...p.certificate, category: list.category ?? "", subCategory: list.subCategory ?? "",
          topic: list.topic ?? "", certType: list.topic || list.subCategory || "", issueDate, status: "generated",
          verificationUrl: url, databaseId: listId, participantId: key, createdAt, auto: true,
        });
        return { record };
      }, { maxAttempts: 10 }); // several are made at once, and they all want the next number
      if ("record" in out && !("deleted" in out)) namesChanged(listId);
      return out;
    },

    async save(key, patch) {
      await db.collection(RECORDS).doc(key).update({ ...patch });
    },

    render: (rec, templateId) => renderAutoCertificate(rec.request, rec.certId, rec.issueDate, templateId),

    async uploadDrive(rec, pdf) {
      const list = (await listRef(rec.databaseId).get()).data() ?? {};
      const res = await script("uploadPDF", {
        pdfData: base64(pdf), fileName: fileName(rec), databaseName: list.name || rec.databaseId,
        ...(list.driveFolderId ? { folderId: list.driveFolderId } : {}),
      });
      if (!res.fileId || !res.webContentLink) throw new Error("Apps Script uploadPDF: no file came back");
      if (res.folderId && res.folderId !== list.driveFolderId) {
        await listRef(rec.databaseId).update({ driveFolderId: res.folderId, driveFolderUrl: res.folderUrl ?? "" })
          .catch((e) => console.error("Could not save the Drive folder", e)); // the file itself is safe
      }
      await logActivity({
        type: "cert_generated", adminName: "Automatic", adminEmail: "system", databaseId: rec.databaseId, databaseName: list.name ?? "",
        count: 1, details: "1 automatic certificate made",
      });
      return { link: res.webContentLink, fileId: res.fileId };
    },

    async sendEmail(rec, pdf, sender) {
      const q = rec.request;
      const { subject, html } = certificateEmail(q, rec.certId, sender, rec.driveLink);
      const out = await sendCertificateEmail({
        sender, toEmail: q.email, toName: q.studentName, subject, html,
        pdfBase64: base64(pdf), fileName: fileName(rec),
      });
      if (out.outcome === "sent") {
        const statsKey = BREVO_SENDERS[sender]?.statsKey;
        await db.collection("email_stats").doc(now().toISOString().split("T")[0])
          .set({ sent: FieldValue.increment(1), ...(statsKey ? { [statsKey]: FieldValue.increment(1) } : {}) }, { merge: true })
          .catch(() => {});
        await logActivity({ type: "email_sent", adminName: "Automatic", adminEmail: "system", databaseId: rec.databaseId, count: 1, details: "Sent 1 automatic certificate email" });
      }
      return out;
    },

    async markIssued(rec, live) {
      const refs = {
        list: listRef(rec.databaseId),
        participant: listRef(rec.databaseId).collection("participants").doc(rec.key),
        certificate: db.collection("certificates").doc(rec.key),
      };
      await db.runTransaction(async (tx) => {
        const [list, participant, certificate] = await Promise.all([tx.get(refs.list), tx.get(refs.participant), tx.get(refs.certificate)]);
        const links = { driveLink: rec.driveLink, driveFileId: rec.driveFileId };
        if (participant.exists) {
          const sent = rec.emailState === "sent";
          const firstSent = sent && !participant.data()?.emailSentAt;
          tx.update(refs.participant, { ...links, emailSent: sent, ...(firstSent ? { emailSentAt: now().toISOString() } : {}) });
        }
        if (certificate.exists) tx.update(refs.certificate, { ...links, pdfUrl: rec.driveLink });
        // Only the first real certificate publishes the list: an admin may hide it afterwards.
        if (live && participant.exists && list.exists && !list.data()?.autoPublished) tx.update(refs.list, { isLive: true, autoPublished: true });
      });
      namesChanged(rec.databaseId);
    },

    async writeSheet(rec) {
      const [list, participant] = await Promise.all([
        listRef(rec.databaseId).get(),
        listRef(rec.databaseId).collection("participants").doc(rec.key).get(),
      ]);
      const { sheetId, sheetTabName } = list.data() ?? {};
      if (!sheetId || !sheetTabName) throw new Error("The list has no Sheet");
      await script("upsertRow", {
        // By ID only: two students may share an email, and an email may be corrected.
        spreadsheetId: sheetId, tabName: sheetTabName, matchBy: "certificateId",
        row: {
          name: rec.request.studentName, email: rec.request.email, certificateId: rec.certId,
          certificateUrl: buildCertificateUrl(rec.certId), status: "generated", issueDate: rec.issueDate,
          emailSent: rec.emailState === "sent", driveLink: rec.driveLink, createdAt: participant.data()?.createdAt ?? "",
        },
      });
    },
  };
}
