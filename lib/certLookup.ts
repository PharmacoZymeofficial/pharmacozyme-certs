import { getAdminDb } from "@/lib/firebase.admin";
import { normalizeCertId } from "@/lib/certificateId";

/**
 * One certificate by its ID, shared by /api/verify and the picture route.
 * SERVER ONLY DATA: `data` holds private fields (email, internal ids). Send
 * toPublicCertificate(...) to the browser, never this.
 */
export interface FoundCertificate {
  id: string;
  data: Record<string, unknown>;
  /** Name of the program it belongs to, "" when unknown. */
  program: string;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

export async function findCertificate(rawCertId: string): Promise<FoundCertificate | null> {
  const db = getAdminDb();
  // Legacy documents may hold the ID in any case, so try the normalized form plus
  // the raw and lowercase variants, in parallel.
  const variants = [...new Set([normalizeCertId(rawCertId), rawCertId, rawCertId.toLowerCase()])].filter(Boolean);
  if (variants.length === 0) return null;

  // 1. The certificates collection.
  const certSnaps = await Promise.all(
    variants.map((v) => db.collection("certificates").where("uniqueCertId", "==", v).limit(1).get())
  );
  const certHit = certSnaps.find((s) => !s.empty)?.docs[0];
  if (certHit) {
    const data: Record<string, unknown> = { ...certHit.data() };
    let program = "";
    if (text(data.databaseId)) {
      const programRef = db.collection("databases").doc(text(data.databaseId));
      const needsLink = !data.driveLink && !!text(data.participantId);
      try {
        const [programSnap, pSnap] = await Promise.all([
          programRef.get(),
          needsLink ? programRef.collection("participants").doc(text(data.participantId)).get() : null,
        ]);
        program = text(programSnap.data()?.name);
        const p = pSnap?.data();
        if (p) {
          data.driveLink = p.driveLink || "";
          data.pdfUrl = data.pdfUrl || p.driveLink || "";
          data.driveFileId = data.driveFileId || p.driveFileId || "";
        }
      } catch {
        /* the certificate itself was found: these are extras */
      }
    }
    return { id: certHit.id, data, program };
  }

  // 2. Participants of every program, with one collection-group query.
  const pSnaps = await Promise.all(
    variants.map((v) => db.collectionGroup("participants").where("certificateId", "==", v).limit(1).get())
  );
  const pDoc = pSnaps.find((s) => !s.empty)?.docs[0];
  if (!pDoc) return null;

  const p = pDoc.data();
  // The parent of a participants subcollection doc is the program document.
  const program = (await pDoc.ref.parent.parent!.get()).data() || {};
  return {
    id: pDoc.id,
    program: text(program.name),
    data: {
      uniqueCertId: p.certificateId || normalizeCertId(rawCertId),
      recipientName: p.name || "",
      category: program.category || "",
      subCategory: program.subCategory || "",
      topic: program.topic || "",
      certType: program.topic || program.subCategory || "",
      issueDate: p.issueDate || p.createdAt || "",
      status: p.status || "generated",
      pdfUrl: p.driveLink || "",
      driveLink: p.driveLink || "",
      driveFileId: p.driveFileId || "",
    },
  };
}
