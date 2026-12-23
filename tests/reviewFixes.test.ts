import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { titleVariants } from "@/lib/nameMatch";
import { verifyQuery } from "@/lib/findFlow";
import { verifyPagePath } from "@/lib/urls";

// Final-review findings, each pinned by a test that failed before its fix.

describe("search-name range sentinel", () => {
  it("is written out with String.fromCharCode, not as an invisible literal a formatter could strip", () => {
    const src = readFileSync(path.resolve(import.meta.dirname, "../app/api/search-name/route.ts"), "utf8");
    expect(src).toContain("const RANGE_SENTINEL = String.fromCharCode(0xf8ff);");
    expect(src).not.toContain(String.fromCharCode(0xf8ff));
  });
});

describe("titleVariants keeps an UPPERCASE variant (main had one)", () => {
  it("finds records stored in capitals", () => {
    expect(titleVariants("ansa saleem")).toEqual(expect.arrayContaining(["ANSA SALEEM", "DR ANSA SALEEM"]));
  });
});

describe("verifyQuery", () => {
  it("never sends a category, so Official QR / Verify Authenticity links open on /verify (main's behaviour)", () => {
    const q = verifyQuery("PZ-OFF-1");
    expect(q.get("certId")).toBe("PZ-OFF-1");
    expect(q.has("category")).toBe(false);
  });
});

describe("verifyPagePath", () => {
  it("sends Official certificates to /official and everything else to /verify", () => {
    expect(verifyPagePath("PZ-1", "Official")).toBe("/official?certId=PZ-1");
    expect(verifyPagePath("PZ 2", "General")).toBe("/verify?certId=PZ%202");
    expect(verifyPagePath("PZ-3", undefined)).toBe("/verify?certId=PZ-3");
  });
});
