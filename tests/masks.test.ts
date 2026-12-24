import { describe, expect, it } from "vitest";
import { maskFractions, sameMasks } from "../src/shared/masks";

const d = { x: 0, y: 0, width: 1000, height: 500 };
describe("P2: password windows are masked", () => {
  it("maps global rects to fractions of the shared display, with a margin", () => {
    expect(maskFractions([{ x: 100, y: 100, w: 200, h: 100 }], d)).toEqual([{ x: 0.096, y: 0.192, w: 0.208, h: 0.216 }]);
  });
  it("clips at the edges and drops windows on another display", () => {
    expect(maskFractions([{ x: 900, y: 450, w: 400, h: 400 }], d, 0)).toEqual([{ x: 0.9, y: 0.9, w: 0.1, h: 0.1 }]);
    expect(maskFractions([{ x: 1200, y: 0, w: 100, h: 100 }], d)).toEqual([]);
    expect(maskFractions([{ x: 1100, y: 0, w: 100, h: 100 }], { x: 1000, y: 0, width: 1000, height: 500 }, 0)).toEqual([{ x: 0.1, y: 0, w: 0.1, h: 0.2 }]);
  });
  it("compares mask sets loosely (no resend for sub-pixel jitter)", () => {
    expect(sameMasks([{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }], [{ x: 0.1002, y: 0.1, w: 0.2, h: 0.2 }])).toBe(true);
    expect(sameMasks([], [{ x: 0, y: 0, w: 1, h: 1 }])).toBe(false);
  });
});
