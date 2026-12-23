import { describe, it, expect } from "vitest";
import { toPublicResult } from "@/lib/publicResult";

const PUBLIC_KEYS = [
  "id", "uniqueCertId", "recipientName", "category", "subCategory",
  "topic", "certType", "issueDate", "status", "driveLink", "program",
].sort();

describe("toPublicResult", () => {
  const db = { name: "PPC-B3-COP", category: "General", subCategory: "PPC B3", topic: "COP", secretNote: "x" };
  const participant = {
    name: "Dr Ansa Saleem",
    email: "ansa@x.com",
    certificateId: "PZ-PPC-B3-COP-064",
    status: "generated",
    issueDate: "November 23, 2026",
    driveLink: "https://drive.google.com/file/d/abc/view",
    customFields: { Phone: "0300" },
  };

  it("returns exactly the public keys", () => {
    expect(Object.keys(toPublicResult(participant, db, "doc1")).sort()).toEqual(PUBLIC_KEYS);
  });

  it("never leaks email or custom fields", () => {
    const json = JSON.stringify(toPublicResult(participant, db, "doc1"));
    expect(json).not.toContain("ansa@x.com");
    expect(json).not.toContain("0300");
    expect(json).not.toContain("secretNote");
  });

  it("maps participant and database fields", () => {
    expect(toPublicResult(participant, db, "doc1")).toEqual({
      id: "doc1",
      uniqueCertId: "PZ-PPC-B3-COP-064",
      recipientName: "Dr Ansa Saleem",
      category: "General",
      subCategory: "PPC B3",
      topic: "COP",
      certType: "COP",
      issueDate: "November 23, 2026",
      status: "generated",
      driveLink: "https://drive.google.com/file/d/abc/view",
      program: "PPC-B3-COP",
    });
  });

  it("falls back for missing fields", () => {
    const r = toPublicResult({ name: "X", certificateId: "C", createdAt: "2026-01-01" }, { subCategory: "S" }, "d");
    expect(r.issueDate).toBe("2026-01-01");
    expect(r.status).toBe("generated");
    expect(r.certType).toBe("S");
    expect(r.driveLink).toBe("");
  });
});
