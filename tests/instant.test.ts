import { describe, expect, it } from "vitest";
import { parseInstant } from "../src/main/skydive/instant";

describe("I1: instant commands need no model", () => {
  const steps = (t: string) => {
    const r = parseInstant(t);
    return r?.kind === "steps" ? r.steps : r;
  };
  it("scrolling", () => {
    expect(steps("往下滚")).toEqual([{ scroll: "down", amount: 0.15 }]);
    expect(steps("帮我往下滚一点")).toEqual([{ scroll: "down", amount: 0.07 }]);
    expect(steps("向上翻一页。")).toEqual([{ scroll: "up", amount: 0.25 }]);
    expect(steps("滚到底")).toBeNull(); // needs a direction
    expect(steps("往下滑到底")).toEqual([{ scroll: "down", amount: 1 }]);
  });
  it("keys", () => {
    expect(steps("下一个标签")).toEqual([{ key: "tab", mods: ["ctrl"] }]);
    expect(steps("切换到上一个标签页")).toEqual([{ key: "tab", mods: ["ctrl", "shift"] }]);
    expect(steps("放大一点")).toEqual([{ key: "=", mods: ["cmd"] }]);
    expect(steps("缩小")).toEqual([{ key: "-", mods: ["cmd"] }]);
    expect(steps("新建标签页")).toEqual([{ key: "t", mods: ["cmd"] }]);
    expect(steps("按回车")).toEqual([{ key: "return" }]);
    expect(steps("刷新一下")).toEqual([{ key: "r", mods: ["cmd"] }]);
    expect(steps("按 Esc")).toEqual([{ key: "escape" }]);
    expect(steps("全选")).toEqual([{ key: "a", mods: ["cmd"] }]);
    expect(steps("撤销")).toEqual([{ key: "z", mods: ["cmd"] }]);
  });
  it("repeat only right after a scroll", () => {
    const last = { dir: "down" as const, amount: 0.2, at: 1000 };
    expect(parseInstant("再来一点", last, 5000)).toMatchObject({ steps: [{ scroll: "down", amount: 0.1 }] });
    expect(parseInstant("再往上滚", last, 5000)).toMatchObject({ steps: [{ scroll: "up", amount: 0.2 }] });
    expect(parseInstant("再来一点", last, 30000)).toBeNull();
    expect(parseInstant("再来一点", null)).toBeNull();
  });
  it("open an app by name (raw spelling kept)", () => {
    expect(parseInstant("打开 Safari")).toEqual({ kind: "open", name: "Safari", label: "打开Safari", front: true });
    expect(parseInstant("帮我打开计算器。")).toEqual({ kind: "open", name: "计算器", label: "打开计算器", front: true });
    expect(parseInstant("Open Calendar")).toMatchObject({ kind: "open", name: "Calendar", front: true });
    expect(parseInstant("open the Notes app")).toMatchObject({ kind: "open", name: "Notes" });
    expect(parseInstant("在后台打开计算器")).toBeNull(); // not a bare "打开 X": the model decides
    expect(parseInstant("Open Safari in the background")).toMatchObject({ kind: "open", name: "Safari", front: false });
    expect(parseInstant("启动访达吧")).toMatchObject({ kind: "open", name: "访达" });
  });

  it("an open with more after it is a request, not an instant open (dataset/router/daily.json, 2026-12-30)", () => {
    // The rest became part of the app's name ("Obsidian，看看我昨天的日记写了什么"): the open failed and only then was
    // the request routed; had the rest matched an app, the request would have been lost.
    for (const t of ["打开 Obsidian，看看我昨天的日记写了什么", "打开 Teams 给 Alex 发个消息", "打开 Claude，帮我做个 PPT", "打开备忘录，新建一条笔记",
      "Open Safari and go to the news page", "打开 Obsidian；找昨天的日记", "打开微信 跟张三说我到了"]) expect(parseInstant(t)).toBeNull();
    expect(parseInstant("打开 Visual Studio Code")).toMatchObject({ kind: "open", name: "Visual Studio Code" });
    expect(parseInstant("打开 Microsoft Teams")).toMatchObject({ kind: "open", name: "Microsoft Teams" });
    expect(parseInstant("打开 Obsidian。")).toMatchObject({ kind: "open", name: "Obsidian" });
  });
  it("anything more is left to the model", () => {
    for (const t of [
      "打开计算器然后算七乘八",
      "打开下载文件夹里的报告",
      "往下滚到评论区然后点赞",
      "关闭这个标签",
      "退出微信",
      "把这条消息发出去",
      "帮我查一下当前项目里有哪些文件",
      "现在屏幕上显示的是什么",
      "打开系统设置里的蓝牙",
    ]) expect(parseInstant(t), t).toBeNull();
  });
});

describe("app keys", () => {
  it("PowerPoint: next / previous slide and end the show as keys", () => {
    expect(parseInstant("下一页", null, 0, "Microsoft PowerPoint")).toMatchObject({ steps: [{ key: "right" }] });
    expect(parseInstant("上一张幻灯片", null, 0, "Microsoft PowerPoint")).toMatchObject({ steps: [{ key: "left" }] });
    expect(parseInstant("结束放映", null, 0, "Microsoft PowerPoint")).toMatchObject({ steps: [{ key: "escape" }] });
  });
  it("only in PowerPoint", () => {
    expect(parseInstant("下一页", null, 0, "Firefox")).toBeNull();
    expect(parseInstant("结束放映", null, 0, "")).toBeNull();
  });
});

describe("parseInstant in English", () => {
  it("understands common English commands whatever the app language", () => {
    expect(parseInstant("Next tab")).toMatchObject({ kind: "steps", steps: [{ key: "tab", mods: ["ctrl"] }] });
    expect(parseInstant("zoom in")).toMatchObject({ kind: "steps", steps: [{ key: "=", mods: ["cmd"] }] });
    expect(parseInstant("Refresh the page")).toMatchObject({ kind: "steps", steps: [{ key: "r", mods: ["cmd"] }] });
    expect(parseInstant("undo")).toMatchObject({ kind: "steps", steps: [{ key: "z", mods: ["cmd"] }] });
    expect(parseInstant("scroll down a bit")).toMatchObject({ kind: "steps", steps: [{ scroll: "down", amount: 0.07 }] });
    expect(parseInstant("Scroll to the bottom")).toBeNull(); // no direction: not an instant command
    expect(parseInstant("scroll down to the bottom")).toMatchObject({ kind: "steps", steps: [{ scroll: "down", amount: 1 }] });
    expect(parseInstant("next slide", null, Date.now(), "Microsoft PowerPoint")).toMatchObject({ kind: "steps", steps: [{ key: "right" }] });
    expect(parseInstant("open Safari")).toMatchObject({ kind: "open", name: "Safari" });
    expect(parseInstant("scroll down and like the post")).toBeNull();
  });
});
