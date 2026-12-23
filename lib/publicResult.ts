/**
 * The only fields the public name search may return for a participant.
 * Anything else on the doc (email, custom form answers) stays server-side.
 */

export interface ParticipantDoc {
  name?: string;
  certificateId?: string;
  status?: string;
  issueDate?: string;
  createdAt?: string;
  driveLink?: string;
  [key: string]: unknown;
}

export interface DbDoc {
  name?: string;
  category?: string;
  subCategory?: string;
  topic?: string;
  [key: string]: unknown;
}

export interface PublicSearchResult {
  id: string;
  uniqueCertId: string;
  recipientName: string;
  category: string;
  subCategory: string;
  topic: string;
  certType: string;
  issueDate: string;
  status: string;
  driveLink: string;
  /** The program's own name, e.g. "PPC-B3-M4-COP". Empty when unknown. */
  program: string;
}

export function toPublicResult(p: ParticipantDoc, db: DbDoc, docId: string): PublicSearchResult {
  return {
    id: docId,
    uniqueCertId: p.certificateId || docId,
    recipientName: p.name || "",
    category: db.category || "",
    subCategory: db.subCategory || "",
    topic: db.topic || "",
    certType: db.topic || db.subCategory || "",
    issueDate: p.issueDate || p.createdAt || "",
    status: p.status || "generated",
    driveLink: p.driveLink || "",
    program: db.name || "",
  };
}

/**
 * What anyone may see about one certificate. An allowlist: the stored record
 * also holds the holder's email and internal ids, and certificate ids are easy
 * to guess, so nothing else may leave the server.
 */
export interface PublicCertificate {
  id: string;
  uniqueCertId: string;
  recipientName: string;
  category: string;
  subCategory: string;
  topic: string;
  certType: string;
  issueDate: string;
  expiryDate: string;
  status: string;
  driveLink: string;
  pdfUrl: string;
  program: string;
}

export function toPublicCertificate(id: string, c: Record<string, unknown>, program: string): PublicCertificate {
  const s = (k: string) => (typeof c[k] === "string" ? (c[k] as string) : "");
  return {
    id,
    uniqueCertId: s("uniqueCertId"),
    recipientName: s("recipientName"),
    category: s("category"),
    subCategory: s("subCategory"),
    topic: s("topic"),
    certType: s("certType"),
    issueDate: s("issueDate"),
    expiryDate: s("expiryDate"),
    status: s("status"),
    driveLink: s("driveLink"),
    pdfUrl: s("pdfUrl"),
    program,
  };
}

/** Imported certificates are stored as "active"; the generator writes "generated", then "sent". */
export function isIssued(status: string | undefined): boolean {
  return status === "generated" || status === "sent" || status === "active";
}
