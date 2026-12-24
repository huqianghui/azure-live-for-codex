import { describe, expect, it } from "vitest";
import { formatNotes, MAX_APPS, MAX_NOTES, notesFor, notesLine, parseNotes } from "../src/shared/notes";

describe("N1: per-app notes", () => {
  it("parses one note per line, both colons, and keeps the order", () => {
    const n = parseNotes("微信：不要自动按发送\nMail: Sign as Sam\n\n没有冒号的行\n微信：回复要简短");
    expect(n).toEqual({ 微信: ["不要自动按发送", "回复要简短"], Mail: ["Sign as Sam"] });
    expect(parseNotes(formatNotes(n))).toEqual(n);
  });
  it("applies the limits", () => {
    const many = Array.from({ length: 8 }, (_, i) => `A：${i}`).join("\n");
    expect(parseNotes(many).A).toHaveLength(MAX_NOTES);
    const apps = Array.from({ length: 12 }, (_, i) => `App${i}：x`).join("\n");
    expect(Object.keys(parseNotes(apps))).toHaveLength(MAX_APPS);
  });
  it("only the app being operated gets its notes", () => {
    const n = { 微信: ["不要自动按发送"], calculator: ["用科学模式"] };
    expect(notesFor(n, "WeChat", "微信")).toEqual(["不要自动按发送"]);
    expect(notesFor(n, "Calculator")).toEqual(["用科学模式"]);
    expect(notesFor(n, "Safari")).toEqual([]);
    expect(notesLine("微信", ["a", "b"])).toBe("用户对「微信」的备注（只在这个应用里适用）：a；b。");
    expect(notesLine("x", [])).toBe("");
  });
});
