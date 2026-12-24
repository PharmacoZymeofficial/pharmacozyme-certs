import { describe, it, expect } from "vitest";
import { cleanSignature, looksBlurry, type Pixels } from "@/lib/auto/cleanSignature";

type Rgba = [number, number, number, number];
const INK: Rgba = [25, 35, 120, 255];

function photo(width: number, height: number, at: (x: number, y: number) => Rgba): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(at(x, y), (y * width + x) * 4);
  return { data, width, height };
}
const pixel = (p: Pixels, x: number, y: number) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
const done = (p: Pixels): Pixels => {
  const r = cleanSignature(p);
  if (!r.ok) throw new Error(r.reason);
  return r.picture;
};
const reason = (p: Pixels) => { const r = cleanSignature(p); return r.ok ? "" : r.reason; };

/** A made-up stroke: a bar from (120,90) to (279,99). */
const onStroke = (x: number, y: number) => x >= 120 && x < 280 && y >= 90 && y < 100;
const white: Rgba = [240, 238, 232, 255];

describe("cleaning a signature photo", () => {
  it("cuts the paper away and keeps the ink", () => {
    const out = done(photo(400, 200, (x, y) => (onStroke(x, y) ? INK : white)));
    expect(out.width).toBeGreaterThanOrEqual(160);
    expect(out.width).toBeLessThanOrEqual(172);
    expect(out.height).toBeLessThanOrEqual(22);
    expect(pixel(out, 0, 0)[3]).toBe(0);
    const [r, g, b, a] = pixel(out, out.width >> 1, out.height >> 1);
    expect(a).toBe(255);
    expect(b).toBeGreaterThan(Math.max(r, g) + 50);
  });
  it("ignores a shadow across the paper", () => {
    const out = done(photo(400, 200, (x, y) => {
      const light = (235 - (125 * x) / 399) / 240;
      return (onStroke(x, y) ? INK : white).map((v, i) => (i < 3 ? v * light : 255)) as Rgba;
    }));
    expect(out.width).toBeLessThanOrEqual(172);
    expect(out.height).toBeLessThanOrEqual(22);
  });
  it("keeps the dot of an i, but not specks of dust", () => {
    const out = done(photo(400, 200, (x, y) => {
      const dot = x >= 200 && x < 206 && y >= 70 && y < 76;
      const dust = (x === 5 && y === 5) || (x === 390 && y === 190);
      return onStroke(x, y) || dot || dust ? INK : white;
    }));
    expect(out.width).toBeLessThanOrEqual(172); // the dust is gone
    expect(out.height).toBeGreaterThanOrEqual(30); // the dot is still there
    expect(out.height).toBeLessThanOrEqual(42);
  });
  it("is not fooled by grainy paper", () => {
    expect(reason(photo(300, 200, (x, y) => { const n = 225 + ((x * 7 + y * 13) % 16); return [n, n, n, 255]; }))).toMatch(/no signature/i);
  });
  it("refuses blank paper and dark photos in plain words", () => {
    expect(reason(photo(300, 200, () => white))).toMatch(/no signature/i);
    expect(reason(photo(300, 200, (x) => (x % 20 < 13 ? INK : white)))).toMatch(/too dark/i);
  });
  it.each([["dark", INK], ["white", [255, 255, 255, 255] as Rgba]])("only crops a see-through picture with %s ink", (_n, ink) => {
    const out = done(photo(400, 200, (x, y) => (onStroke(x, y) ? ink : [0, 0, 0, 0])));
    expect(out.width).toBeLessThanOrEqual(172);
    expect(pixel(out, out.width >> 1, out.height >> 1)).toEqual(ink);
    expect(pixel(out, 0, 0)[3]).toBe(0);
  });
  it("refuses a see-through picture with nothing in it", () => {
    expect(reason(photo(50, 50, () => [0, 0, 0, 0]))).toMatch(/no signature/i);
  });
  it("copes with a tiny picture", () => {
    expect(() => cleanSignature(photo(1, 1, () => white))).not.toThrow();
    expect(() => cleanSignature(photo(3, 40, () => INK))).not.toThrow();
  });
});

describe("looksBlurry", () => {
  it.each([[100, 60, true], [100, 106, false], [400, 90, false], [209, 99, true]])("%i x %i is %s", (w, h, blurry) => {
    expect(looksBlurry(w, h)).toBe(blurry);
  });
});
