import { describe, it, expect, vi } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({ asked: null as string[] | null }));
const stored: Record<string, unknown> = {
  name: "Auto", description: "", category: "General", originalName: "a.pdf", fileType: "application/pdf", fileSize: 5, driveFileId: "d1", viewUrl: "v",
  fileUrl: "old", isActive: true, usageCount: 2, positions: { name: { x: 1, y: 2 } }, createdAt: "2026-12-24", updatedAt: "2026-12-25", pdfBase64: "BIG",
};
vi.mock("@/lib/requireAdmin", () => ({ requireAdmin: async () => ({ ok: true }) }));
vi.mock("@/lib/firebase.admin", () => {
  // Like Firestore: only the fields that were asked for leave the database.
  const query = {
    orderBy: () => query,
    select: (...f: string[]) => { h.asked = f; return query; },
    get: async () => ({ docs: [{ id: "t1", data: () => Object.fromEntries(Object.entries(stored).filter(([k]) => !h.asked || h.asked.includes(k))) }] }),
  };
  return { getAdminDb: () => ({ collection: () => query }) };
});

import { GET } from "@/app/api/templates/route";

describe("the templates list", () => {
  it("gives every detail except the PDF, and never loads the PDFs", async () => {
    const { templates } = await (await GET({} as NextRequest)).json();
    const { pdfBase64, ...details } = stored;
    expect(pdfBase64).toBe("BIG");
    expect(templates).toEqual([{ ...details, id: "t1", fileUrl: "/api/templates/t1/pdf" }]);
    expect(h.asked).not.toBeNull();
    expect(h.asked).not.toContain("pdfBase64");
  });
});
