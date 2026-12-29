import { describe, it, expect } from "vitest";
import { fitText } from "@/lib/fitText";

// Every letter is half as wide as the text is tall.
const widthAt = (line: string, size: number) => line.length * size * 0.5;

describe("fitText", () => {
  it("keeps short text at its size, on one line", () => {
    expect(fitText("Short", widthAt, { maxWidth: 200, size: 20 })).toEqual({ lines: ["Short"], size: 20 });
  });

  it("shrinks slightly long text a little, still on one line", () => {
    // 25 letters at 20pt = 250 wide.
    const r = fitText("a".repeat(12) + " " + "b".repeat(12), widthAt, { maxWidth: 200, size: 20 });
    expect(r).toEqual({ lines: ["a".repeat(12) + " " + "b".repeat(12)], size: 16 });
  });

  it("goes to two balanced lines before shrinking below 70%", () => {
    const r = fitText("aaaa bbbb cccc dddd", widthAt, { maxWidth: 100, size: 20 });
    expect(r).toEqual({ lines: ["aaaa bbbb", "cccc dddd"], size: 20 });
  });

  it("shrinks two lines down to half the size, never less", () => {
    const text = `${"a".repeat(20)} ${"b".repeat(20)}`;
    expect(fitText(text, widthAt, { maxWidth: 100, size: 20 })).toEqual({ lines: ["a".repeat(20), "b".repeat(20)], size: 10 });
    expect(fitText(text, widthAt, { maxWidth: 99, size: 20 })).toBeNull();
  });

  it("never prints smaller than 7 points", () => {
    expect(fitText("a".repeat(20) + " " + "b".repeat(20), widthAt, { maxWidth: 60, size: 10 })).toBeNull();
  });

  it("does not split one long word", () => {
    expect(fitText("a".repeat(40), widthAt, { maxWidth: 100, size: 20 })).toBeNull();
  });
});

describe("three lines", () => {
  const wide = (t: string, size: number) => t.length * size * 0.6;
  const title = "Signal Detection, Risk Management Plans and Benefit-Risk Evaluation";
  it("uses a third line only where allowed, to print larger", () => {
    const two = fitText(title, wide, { maxWidth: 170, size: 16 })!;
    const three = fitText(title, wide, { maxWidth: 170, size: 16, maxLines: 3 })!;
    expect(two.lines).toHaveLength(2);
    expect(three.lines).toHaveLength(3);
    expect(three.size).toBeGreaterThan(two.size);
    expect(three.lines.join(" ")).toBe(title);
    for (const l of three.lines) expect(wide(l, three.size)).toBeLessThanOrEqual(170);
  });
  it("keeps short text on one line and two words on two", () => {
    expect(fitText("Signals", wide, { maxWidth: 170, size: 16, maxLines: 3 })).toEqual({ lines: ["Signals"], size: 16 });
    expect(fitText("Pharmacovigilance Fundamentals", wide, { maxWidth: 170, size: 16, maxLines: 3 })!.lines).toEqual(["Pharmacovigilance", "Fundamentals"]);
  });
});

it("shrinks a one-line text to half its size, as it has no second line to use", () => {
  const text = "aaaa bbbb cccc dddd"; // 19 letters: 95 wide at 10pt
  expect(fitText(text, widthAt, { maxWidth: 95, size: 20, maxLines: 1 })).toEqual({ lines: [text], size: 10 });
  expect(fitText(text, widthAt, { maxWidth: 90, size: 20, maxLines: 1 })).toBeNull();
});

it("stays quick whatever a template or a text asks for", () => {
  let asked = 0;
  const count = (l: string, size: number) => { asked++; return l.length * size * 0.5; };
  fitText("word ".repeat(400).trim(), count, { maxWidth: 100, size: 20, maxLines: 400 });
  fitText("aa ".repeat(30).trim(), count, { maxWidth: 100, size: 20, maxLines: 30 });
  expect(asked).toBeLessThan(5000);
});
