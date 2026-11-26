import { describe, it, expect } from "vitest";
import { tubeFill } from "@/components/ui/tubeFill";

describe("tubeFill", () => {
  it("maps step/total to a whole percent", () => {
    expect(tubeFill(0, 3)).toBe(0);
    expect(tubeFill(1, 3)).toBe(33);
    expect(tubeFill(2, 3)).toBe(67);
    expect(tubeFill(3, 3)).toBe(100);
  });
  it("clamps out-of-range steps", () => {
    expect(tubeFill(5, 3)).toBe(100);
    expect(tubeFill(-1, 3)).toBe(0);
  });
  it("returns 0 for a zero or negative total", () => {
    expect(tubeFill(1, 0)).toBe(0);
  });
});
