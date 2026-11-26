import { describe, it, expect } from "vitest";
import { normalizeName, nameTokens, matchScore, rankParticipants, titleVariants, displayFirstName } from "@/lib/nameMatch";

describe("normalizeName", () => {
  it("drops titles, punctuation, case and extra spaces", () => {
    expect(normalizeName("  Dr.Ansa   SALEEM ")).toBe("ansa saleem");
    expect(normalizeName("Prof. Dr. Ali Khan")).toBe("ali khan");
  });
  it("keeps 'dr' inside a name", () => {
    expect(normalizeName("Drake Ali")).toBe("drake ali");
  });
  it("handles null/undefined", () => {
    expect(normalizeName(null)).toBe("");
    expect(normalizeName(undefined)).toBe("");
  });
});

describe("nameTokens", () => {
  it("splits the normalised name into words", () => {
    expect(nameTokens("Dr. Ansa  Saleem")).toEqual(["ansa", "saleem"]);
    expect(nameTokens("")).toEqual([]);
  });
});

describe("matchScore", () => {
  it("matches across titles and dots", () => {
    expect(matchScore("ansa saleem", "Dr.Ansa Saleem")).toBeGreaterThan(0);
  });
  it("is word-order free", () => {
    expect(matchScore("saleem ansa", "Dr Ansa Saleem")).toBeGreaterThan(0);
  });
  it("accepts word prefixes", () => {
    expect(matchScore("ans", "Dr Ansa Saleem")).toBeGreaterThan(0);
  });
  it("requires every query word to match", () => {
    expect(matchScore("ansa x", "Dr Ansa Saleem")).toBe(0);
  });
  it("does not let one candidate word satisfy two query words", () => {
    expect(matchScore("ali ali", "Ali Khan")).toBe(0);
  });
  it("scores a full match above a partial one", () => {
    expect(matchScore("ansa saleem", "Ansa Saleem")).toBeGreaterThan(matchScore("ansa", "Ansa Saleem"));
  });
  it("returns 0 for an empty query", () => {
    expect(matchScore("  ", "Ansa Saleem")).toBe(0);
  });
});

describe("rankParticipants", () => {
  it("hides participants without a certificate ID and puts the best match first", () => {
    const list = [
      { name: "Ansa Saleemi", certificateId: "B" },
      { name: "Dr Ansa", certificateId: "" },
      { name: "Ansa Saleem", certificateId: "A" },
    ];
    expect(rankParticipants("ansa saleem", list).map((p) => p.certificateId)).toEqual(["A", "B"]);
  });
  it("caps the result at the limit", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ name: "Ali " + i, certificateId: String(i) }));
    expect(rankParticipants("a", many, 20)).toHaveLength(20);
  });
  it("defaults the limit to 20", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ name: "Ali " + i, certificateId: String(i) }));
    expect(rankParticipants("ali", many)).toHaveLength(20);
  });
});

describe("displayFirstName", () => {
  it("skips a leading title and keeps the original casing", () => {
    expect(displayFirstName("Dr Ansa Saleem")).toBe("Ansa");
    expect(displayFirstName("Dr.Ansa Saleem")).toBe("Ansa");
    expect(displayFirstName("Prof. Dr. Ali Khan")).toBe("Ali");
    expect(displayFirstName("ABDULREHMAN KHAN")).toBe("ABDULREHMAN");
  });
  it("keeps a name that only looks like a title prefix", () => {
    expect(displayFirstName("Drake Ali")).toBe("Drake");
  });
  it("falls back to the whole name when it is only a title, and to '' when empty", () => {
    expect(displayFirstName("Dr")).toBe("Dr");
    expect(displayFirstName("")).toBe("");
    expect(displayFirstName(undefined)).toBe("");
  });
});

describe("titleVariants", () => {
  it("adds Dr-prefixed variants for a bare name", () => {
    expect(titleVariants("Ansa Saleem")).toEqual(
      expect.arrayContaining(["Ansa Saleem", "Dr Ansa Saleem", "Dr. Ansa Saleem", "Dr.Ansa Saleem"])
    );
  });
  it("title-cases the query", () => {
    expect(titleVariants("ansa saleem")).toContain("Ansa Saleem");
  });
  it("does not double a title", () => {
    expect(titleVariants("Dr Ansa")).not.toContain("Dr Dr Ansa");
  });
});
