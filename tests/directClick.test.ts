import { describe, expect, it } from "vitest";
import { frameToScreen, parseClick } from "../src/main/skydive/directClick";

describe("parseClick", () => {
  it("reads the spoken click form", () => {
    expect(parseClick("点击 640, 400")).toEqual({ x: 640, y: 400 });
    expect(parseClick("点击（215，88）")).toEqual({ x: 215, y: 88 });
    expect(parseClick("点击 1012 733")).toEqual({ x: 1012, y: 733 });
    expect(parseClick("Click 640, 400")).toEqual({ x: 640, y: 400 });
    expect(parseClick("click at (215, 88)")).toEqual({ x: 215, y: 88 });
    expect(parseClick("I clicked 3 times")).toBeNull();
  });
  it("ignores ordinary speech with numbers", () => {
    expect(parseClick("九乘以九等于 81")).toBeNull();
    expect(parseClick("坐标 3, 4")).toBeNull();
  });
});

describe("frameToScreen", () => {
  // 2880x1864 capture of a 1440x932-point display, letterboxed into 1280x800.
  const g = { frameW: 1280, frameH: 800, srcW: 2880, srcH: 1864, display: { x: 0, y: 0, width: 1440, height: 932 } };
  it("maps the frame centre to the display centre", () => {
    expect(frameToScreen({ x: 640, y: 400 }, g)).toEqual({ x: 720, y: 466 });
  });
  it("accounts for the letterbox bars", () => {
    // scale = min(1280/2880, 800/1864) = 0.4292; drawn width 1236 → bars of 22 px left and right.
    const left = frameToScreen({ x: 23, y: 400 }, g)!;
    expect(left.x).toBeLessThan(3);
    expect(frameToScreen({ x: 5, y: 400 }, g)).toBeNull();
  });
  it("adds the display origin for a secondary display", () => {
    expect(frameToScreen({ x: 640, y: 400 }, { ...g, display: { x: 1440, y: -200, width: 1440, height: 932 } })).toEqual({ x: 2160, y: 266 });
  });
});

