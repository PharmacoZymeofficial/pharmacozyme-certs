export interface Database {
  id?: string;
  name: string;
  category: "General" | "Official";
  subCategory: string;
  topic: string;
  description?: string;
  participantCount?: number;
  certificateCount?: number;
  isLive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  linkedSheet?: boolean;
  sheetId?: string;
  sheetTabName?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  /** Set on lists made for automatic certificates (lib/auto/kinds.ts). */
  autoKind?: string;
  /** Google Drive file id of the database's 16:9 cover image, if one was uploaded. */
  coverImageId?: string;
  /** ISO timestamp of the last cover write — used to cache-bust the serving proxy. */
  coverUpdatedAt?: string;
}

export interface Participant {
  id?: string;
  databaseId: string;
  name: string;
  email: string;
  certificateId?: string;
  certificateUrl?: string;
  driveLink?: string;
  driveFileId?: string;
  status?: string;
  emailSent?: boolean;
  emailSentAt?: string;
  emailError?: string;
  createdAt?: string;
  // Arbitrary extra Sheet/CSV columns (e.g. Designation, Start Date, Department),
  // keyed by the original column header. Bound to template custom-text elements
  // via CustomElement.sourceField so certificates can print per-participant values
  // beyond name/certId.
  customFields?: Record<string, string>;
  /** Details of an automatic certificate. Kept apart: a Sheet sync replaces customFields. */
  autoFields?: Record<string, string>;
  /** Who signs it (certSigners id). */
  signerId?: string;
  /** Made by lib/auto, not by an admin. */
  auto?: boolean;
}

export interface Certificate {
  id?: string;
  databaseId: string;
  participantId: string;
  uniqueCertId: string;
  recipientName: string;
  recipientEmail: string;
  category: string;
  subCategory: string;
  topic: string;
  certType: string;
  issueDate: string;
  expiryDate?: string;
  status: "pending" | "generated" | "sent" | "revoked";
  qrCode?: string;
  pdfUrl?: string;
  driveLink?: string;
  verificationUrl?: string;
  blockchainHash?: string;
  createdAt?: string;
}

export interface SubCategory {
  id: string;
  name: string;
  topics?: Topic[];
}

export interface Topic {
  id: string;
  name: string;
  description?: string;
}

export interface Category {
  id: string;
  name: string;
  subCategories: (string | SubCategory)[];
  isActive: boolean;
  order: number;
}

export interface GenerationJob {
  databaseId: string;
  /** Template the run started with — a resumed run re-locks to it. */
  templateId?: string;
  startedAt: string;
  status: "running" | "interrupted";
  startedBy: string;
}
