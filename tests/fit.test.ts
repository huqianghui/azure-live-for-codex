import { describe, expect, it } from "vitest";
import { fitInside, initialBounds, minSizeFor } from "../src/shared/fit";

const laptop = { x: 0, y: 25, width: 1710, height: 1073 };
const larger = { x: 0, y: 25, width: 1280, height: 807 }; // "larger text" scaling: narrower than 1320

describe("main window placement", () => {
  it("keeps the preferred size when the display is big enough, centered", () => {
    const b = initialBounds(laptop);
    expect(b.width).toBe(1320); expect(b.height).toBe(880);
    expect(b.x).toBe(195); expect(b.x + b.width).toBeLessThanOrEqual(laptop.width);
  });
  it("shrinks on a narrower display so neither edge is cut off (owner, 2026-12-26)", () => {
    const b = initialBounds(larger);
    expect(b.x).toBeGreaterThanOrEqual(larger.x);
    expect(b.x + b.width).toBeLessThanOrEqual(larger.x + larger.width);
    expect(b.y + b.height).toBeLessThanOrEqual(larger.y + larger.height);
    expect(b.width).toBe(1280 - 48);
  });
  it("moves and shrinks a window that sticks out on both sides", () => {
    const to = fitInside({ x: -20, y: 25, width: 1320, height: 880 }, larger);
    expect(to).toEqual({ x: 0, y: 25, width: 1280, height: 807 });
  });
  it("leaves a window that fits alone", () => {
    const b = { x: 100, y: 60, width: 1000, height: 700 };
    expect(fitInside(b, laptop)).toEqual(b);
  });
  it("pulls a window back from another display's coordinates", () => {
    const ext = { x: 1710, y: 0, width: 1920, height: 1055 };
    const to = fitInside({ x: 3500, y: 40, width: 1320, height: 880 }, ext);
    expect(to.x + to.width).toBe(ext.x + ext.width);
  });
  it("never asks for a minimum size larger than the display", () => {
    expect(minSizeFor({ x: 0, y: 0, width: 900, height: 600 })).toEqual({ width: 900, height: 600 });
    expect(minSizeFor(laptop)).toEqual({ width: 980, height: 640 });
  });
});
