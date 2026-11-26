import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { titleVariants } from "@/lib/nameMatch";
import { verifyQuery } from "@/lib/findFlow";
import { verifyPagePath } from "@/lib/urls";
import { gatherAcross } from "@/lib/gather";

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

describe("gatherAcross", () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("runs at most `concurrency` jobs at once", async () => {
    let inFlight = 0;
    let peak = 0;
    await gatherAcross([1, 2, 3, 4, 5, 6, 7], async (n) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await sleep(5);
      inFlight--;
      return [n];
    }, { concurrency: 3, stopAt: 100 });
    expect(peak).toBe(3);
  });

  it("keeps results in item order regardless of finish order", async () => {
    const out = await gatherAcross([1, 2, 3], async (n) => {
      await sleep(10 - n * 3);
      return [n * 10];
    }, { concurrency: 3, stopAt: 100 });
    expect(out).toEqual([10, 20, 30]);
  });

  it("stops starting new batches once stopAt results are gathered", async () => {
    const started: number[] = [];
    const out = await gatherAcross([1, 2, 3, 4, 5, 6], async (n) => {
      started.push(n);
      return [n, n];
    }, { concurrency: 2, stopAt: 5 });
    expect(started).toEqual([1, 2, 3, 4]);
    expect(out).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("treats a failing job as no results instead of failing the whole search", async () => {
    const out = await gatherAcross([1, 2], async (n) => {
      if (n === 1) throw new Error("boom");
      return [n];
    }, { concurrency: 2, stopAt: 10 });
    expect(out).toEqual([2]);
  });
});
