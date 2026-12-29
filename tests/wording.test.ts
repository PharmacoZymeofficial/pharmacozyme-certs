import { describe, it, expect } from "vitest";
import { AUTO_KINDS } from "@/lib/auto/kinds";
import { ENDINGS, READY_LINES, applyWording, checkLine, readWording } from "@/lib/auto/wording";
import type { RenderPositions } from "@/lib/certificateRender";

const design = (ending = true): RenderPositions => ({
  name: { x: 50, y: 40 }, certId: { x: 1, y: 1 }, qr: { x: 1, y: 1 },
  customElements: [
    { id: "wording-line", text: "Old line", x: 10, y: 60, size: 14 },
    ...(ending ? [{ id: "wording-ending", text: "", x: 10, y: 70 }] : []),
    { id: "title", text: "sample", x: 10, y: 65, sourceField: "Program Title" },
  ],
});

describe("ready lines", () => {
  it("gives every kind three lines that can be saved", () => {
    for (const kind of AUTO_KINDS) {
      expect(READY_LINES[kind]).toHaveLength(3);
      for (const line of READY_LINES[kind]) expect(checkLine(line)).toEqual({ ok: true, line });
    }
  });
  it("starts with the owner's choice", () => {
    expect(AUTO_KINDS.map((k) => READY_LINES[k][0])).toEqual([
      "Has successfully completed the course", "Has successfully completed this module of", "Participated in the workshop",
      "Participated in the webinar", "For excellent performance in the quiz series of", "For the best performance in the quiz series of",
    ]);
  });
  it("has an ending only for webinars and workshops", () => {
    expect(Object.keys(ENDINGS).sort()).toEqual(["webinar", "workshop"]);
  });
});

describe("own text", () => {
  it("is tidied into one line", () => {
    expect(checkLine("  Took part\n in   the event ")).toEqual({ ok: true, line: "Took part in the event" });
  });
  it.each([["ab"], ["x".repeat(91)], [""], [undefined], [7], ["\u0634\u0631\u06a9\u062a \u06a9\u06cc"], ["Well done \u{1F389}"]])("refuses %s in plain words", (v) => {
    const r = checkLine(v);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/\.$/);
  });
  it("takes 3 and 90 letters, and usual punctuation", () => {
    for (const v of ["abc", "x".repeat(90), "Completed the course \u2013 \u201cwith honours\u201d, at PharmacoZyme\u2019s caf\u00e9"]) expect(checkLine(v).ok).toBe(true);
  });
});

describe("putting a wording on a design", () => {
  it("changes only the wording boxes, on a copy", () => {
    const before = design();
    const after = applyWording("webinar", before, { line: "Attended the webinar", ending: true });
    expect(before).toEqual(design());
    expect(after.customElements!.map((e) => e.text)).toEqual(["Attended the webinar", ENDINGS.webinar, "sample"]);
    expect({ ...after, customElements: null }).toEqual({ ...before, customElements: null });
    expect(readWording(after)).toEqual({ line: "Attended the webinar", ending: true });
  });
  it("can switch the ending off and on again", () => {
    const off = applyWording("webinar", design(), { line: "Attended the webinar", ending: false });
    expect(readWording(off)).toEqual({ line: "Attended the webinar", ending: false });
    expect(readWording(applyWording("webinar", off, { line: "Attended the webinar", ending: true }))?.ending).toBe(true);
  });
  it("ignores the ending where the design or the kind has none", () => {
    expect(readWording(applyWording("course_completion", design(false), { line: "Has done it", ending: true }))).toEqual({ line: "Has done it", ending: false });
    expect(readWording(applyWording("course_completion", design(), { line: "Has done it", ending: true }))?.ending).toBe(false);
  });
  it("knows a design that has its own wording", () => {
    expect(readWording(undefined)).toBeNull();
    expect(readWording({ ...design(), customElements: [] })).toBeNull();
  });
});
