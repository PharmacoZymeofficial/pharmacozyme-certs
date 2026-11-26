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
  };
}
