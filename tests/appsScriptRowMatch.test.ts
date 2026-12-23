import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

// apps-script.js is plain Apps Script (no exports). Its top level only declares
// constants and functions, so it loads in a bare VM context and the pure helpers
// can be called directly — no Google services are touched at load time.
const source = readFileSync(path.resolve(import.meta.dirname, "../apps-script.js"), "utf8");
const ctx: Record<string, unknown> = {};
vm.createContext(ctx);
vm.runInContext(source + "\n;globalThis.__exports = { normName_, normEmail_, matchSheetRows_ };", ctx);
const { normName_, normEmail_, matchSheetRows_ } = (ctx as { __exports: unknown }).__exports as {
  normName_: (v: unknown) => string;
  normEmail_: (v: unknown) => string;
  matchSheetRows_: (
    sheetRows: { name: unknown; email: unknown; certificateId: unknown }[],
    payload: { name?: string; email?: string; certificateId?: string }[],
    opts?: { protectCertIds?: boolean }
  ) => number[];
};

describe("normName_", () => {
  it("ignores case, extra spaces, punctuation and a leading Dr title", () => {
    expect(normName_("  Wajiha   Kashif ")).toBe("wajiha kashif");
    expect(normName_("Dr.Muhammad Bilal Afzal")).toBe("muhammad bilal afzal");
    expect(normName_("Dr. Rakia Safi")).toBe(normName_("Rakia Safi"));
    expect(normName_("DR Rakia Safi")).toBe("rakia safi");
  });
  it("does not strip 'dr' inside a name", () => {
    expect(normName_("Drake Ali")).toBe("drake ali");
  });
  it("handles null/undefined", () => {
    expect(normName_(null)).toBe("");
    expect(normName_(undefined)).toBe("");
  });
});

describe("normEmail_", () => {
  it("lowercases and trims", () => {
    expect(normEmail_("  Foo@Gmail.COM ")).toBe("foo@gmail.com");
  });
});

describe("matchSheetRows_", () => {
  const sheet = [
    { name: "Dr Ansa Saleem", email: "ansa@x.com", certificateId: "COP-064" },
    { name: "Wajiha  Kashif", email: "wajiha@x.com", certificateId: "" },
    { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-081" },
  ];

  it("matches on name+email ignoring formatting differences", () => {
    expect(matchSheetRows_(sheet, [{ name: "Wajiha Kashif", email: "WAJIHA@x.com" }])).toEqual([1]);
    expect(matchSheetRows_(sheet, [{ name: "Ansa Saleem", email: "ansa@x.com" }])).toEqual([0]);
  });

  it("falls back to email when the name was edited and the email is unique", () => {
    expect(matchSheetRows_(sheet, [{ name: "Wajiha K.", email: "wajiha@x.com" }])).toEqual([1]);
  });

  it("returns -1 (append) when nothing matches", () => {
    expect(matchSheetRows_(sheet, [{ name: "New Person", email: "new@x.com" }])).toEqual([-1]);
  });

  it("prefers the row already holding the same certificate ID", () => {
    const dupSheet = [
      { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-081" },
      { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-101" },
    ];
    expect(
      matchSheetRows_(dupSheet, [
        { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-101" },
        { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-081" },
      ])
    ).toEqual([1, 0]);
  });

  it("never maps two payload entries onto the same row", () => {
    const res = matchSheetRows_(sheet, [
      { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-081" },
      { name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-101" },
    ]);
    expect(res).toEqual([2, -1]);
  });

  it("does not use the email fallback when the email is shared by several rows", () => {
    const shared = [
      { name: "Ali One", email: "family@x.com", certificateId: "" },
      { name: "Ali Two", email: "family@x.com", certificateId: "" },
    ];
    expect(matchSheetRows_(shared, [{ name: "Ali Three", email: "family@x.com" }])).toEqual([-1]);
  });

  it("does not use the email fallback when the payload repeats the email", () => {
    expect(
      matchSheetRows_(sheet, [
        { name: "Someone", email: "wajiha@x.com" },
        { name: "Other", email: "wajiha@x.com" },
      ])
    ).toEqual([-1, -1]);
  });

  it("with protectCertIds, skips a row that already holds a different ID", () => {
    // A second Kamran with the same email gets a new ID: it must not overwrite
    // the first Kamran's row (the COP-101 over COP-081 bug).
    expect(
      matchSheetRows_(sheet, [{ name: "Dr Kamran Qadri", email: "kamran@x.com", certificateId: "COP-101" }], {
        protectCertIds: true,
      })
    ).toEqual([-1]);
    // An empty cell or the same ID is fine.
    expect(
      matchSheetRows_(sheet, [{ name: "Wajiha Kashif", email: "wajiha@x.com", certificateId: "COP-086" }], {
        protectCertIds: true,
      })
    ).toEqual([1]);
  });

  it("skips blank sheet rows", () => {
    expect(matchSheetRows_([{ name: "", email: "", certificateId: "" }], [{ name: "", email: "" }])).toEqual([-1]);
  });
});
