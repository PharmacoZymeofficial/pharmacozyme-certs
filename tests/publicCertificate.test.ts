import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isIssued, toPublicCertificate } from "@/lib/publicResult";

const read = (f: string) => readFileSync(path.resolve(import.meta.dirname, "..", f), "utf8");

describe("toPublicCertificate", () => {
  const stored = {
    uniqueCertId: "PZ-1", recipientName: "Ansa", recipientEmail: "ansa@x.com", status: "generated",
    databaseId: "db9", participantId: "p9", driveFileId: "f9", blockchainHash: "0xabc",
    driveLink: "https://drive.google.com/file/d/f9/view", customFields: { Phone: "0300" },
  };
  it("drops the email, internal ids, custom answers and the made-up hash", () => {
    const json = JSON.stringify(toPublicCertificate("doc1", stored, "PPC-B3-COP"));
    for (const secret of ["ansa@x.com", "db9", "p9", "0xabc", "0300"]) expect(json).not.toContain(secret);
  });
  it("keeps what the pages show", () => {
    expect(toPublicCertificate("doc1", stored, "PPC-B3-COP")).toMatchObject({
      id: "doc1", uniqueCertId: "PZ-1", recipientName: "Ansa", status: "generated",
      driveLink: stored.driveLink, program: "PPC-B3-COP",
    });
  });
});

describe("isIssued", () => {
  it("accepts issued certificates, including imported ones", () => {
    for (const s of ["generated", "sent", "active"]) expect(isIssued(s)).toBe(true);
  });
  it("refuses revoked, pending and unknown ones", () => {
    for (const s of ["revoked", "pending", "", undefined]) expect(isIssued(s)).toBe(false);
  });
});

describe("no false or unsafe claims", () => {
  it("only signed-in admins can make a certificate PDF from a typed name", () => {
    expect(read("app/api/certificates/view/route.ts")).toMatch(/await requireAdmin\(request\)/);
  });
  it.each(["components/VerificationResult.tsx", "components/Footer.tsx", "app/claim/ClaimContent.tsx"])(
    "%s has no blockchain claim and no dead links", (f) => {
      expect(read(f)).not.toMatch(/blockchain|href="#"/i);
    });
});

describe("certificate picture", () => {
  it("is never kept in a shared cache, so a revoked certificate stops showing", () => {
    const src = read("app/api/certificates/preview/route.ts");
    expect(src).toContain('"private, max-age=300"');
    expect(src).not.toMatch(/s-maxage|"public,/);
  });
});
