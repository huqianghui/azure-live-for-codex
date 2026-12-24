import { describe, expect, it } from "vitest";
import { guideMarks, guidePoint } from "../src/main/skydive/guide";

const list = {
  app: "ALC 测试应用", pid: 1, window: "", focusedEditable: false,
  elements: [
    { name: "搜索框", role: "AXTextField", x: 31, y: 790, w: 282, h: 26 },
    { name: "搜索", role: "AXButton", x: 319, y: 788, w: 98, h: 30 },
    { name: "无位置", role: "AXButton" },
  ],
};
const primary = { x: 0, y: 0, width: 1512, height: 982 };

describe("M3: guide marks", () => {
  it("numbers the pressed elements in order, with what to do there", () => {
    const m = guideMarks([{ press: "搜索框" }, { type: "abc" }, { press: "搜索" }], list, primary);
    expect(m.map((x) => x.label)).toEqual(["1. 点「搜索框」，在这里输入", "2. 点「搜索」"]);
    expect(m[0]).toMatchObject({ kind: "box", x: 31, y: 790, w: 282, h: 26 });
  });
  it("skips elements without a position; at most three marks", () => {
    expect(guideMarks([{ press: "无位置" }], list, primary)).toEqual([]);
    const many = Array.from({ length: 5 }, () => ({ press: "搜索" }));
    expect(guideMarks(many, list, primary)).toHaveLength(3);
  });
  it("is relative to the display it is shown on", () => {
    const right = { x: 1512, y: -200, width: 1920, height: 1080 };
    expect(guideMarks([{ press: "搜索" }], { ...list, elements: [{ name: "搜索", role: "AXButton", x: 1600, y: 0, w: 10, h: 10 }] }, right)[0]).toMatchObject({ x: 88, y: 200 });
    expect(guidePoint(100, 100, primary)).toMatchObject({ kind: "point", x: 82, y: 82, w: 36, h: 36 });
  });
});
