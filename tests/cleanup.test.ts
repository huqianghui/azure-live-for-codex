import { describe, expect, it } from "vitest";
import { AppLedger, CLEANUP_RULE, parseKeep, type RunningApp } from "../src/main/skydive/cleanup";

const app = (name: string, pid = 1): RunningApp => ({ pid, name, bundle: `/Applications/${name}.app` });
const finder = app("Finder", 2), firefox = app("Firefox", 3), calc = app("Calculator", 4), te = app("TextEdit", 5), safari = app("Safari", 6);

describe("parseKeep", () => {
  it("reads the executor's keep line", () => {
    expect(parseKeep("已经算好了，结果是 56。\n保留：计算器")).toEqual(["计算器"]);
    expect(parseKeep("保留: Safari、文本编辑。")).toEqual(["Safari", "文本编辑"]);
    expect(parseKeep("没有保留任何应用")).toEqual([]);
  });
});

describe("AppLedger: close what the executor opened, keep the rest", () => {
  it("closes an app opened during a step and not kept", () => {
    const l = new AppLedger();
    l.stepStarted([finder, firefox]);
    l.stepEnded([finder, firefox, te], "已把内容写进去了。", "await sky.open_app('TextEdit')");
    expect(l.toClose([finder, firefox, te]).map((a) => a.name)).toEqual(["TextEdit"]);
  });
  it("keeps an app the executor names, also by its Chinese name", () => {
    const l = new AppLedger();
    l.stepStarted([finder]);
    l.stepEnded([finder, calc, safari], "算好了，结果是 56。\n保留：计算器", "sky.click({app:'Calculator'}); sky.open_app('Safari')");
    expect(l.toClose([finder, calc, safari]).map((a) => a.name)).toEqual(["Safari"]);
  });
  it("never touches apps that were running before, or ones the user starts between steps", () => {
    const l = new AppLedger();
    l.stepStarted([finder, firefox]);
    l.stepEnded([finder, firefox], "完成");
    // the user opens Safari themselves between steps
    l.stepStarted([finder, firefox, safari]);
    l.stepEnded([finder, firefox, safari], "完成");
    expect(l.toClose([finder, firefox, safari])).toEqual([]);
  });
  it("ignores apps the executor opened and already closed itself", () => {
    const l = new AppLedger();
    l.stepStarted([finder]);
    l.stepEnded([finder, te], "完成", "sky.open_app('TextEdit')");
    expect(l.toClose([finder])).toEqual([]);
  });
  it("an app that appeared during a step but the step never touched is not the executor's (someone else opened it)", () => {
    const l = new AppLedger();
    l.stepStarted([finder]);
    l.stepEnded([finder, calc, te], "已经查好了", "await sky.list_apps(); sky.get_app_state({app:'TextEdit'})");
    expect(l.toClose([finder, calc, te]).map((a) => a.name)).toEqual(["TextEdit"]);
  });
  it("never closes Finder or this app", () => {
    const l = new AppLedger();
    l.stepStarted([]);
    l.stepEnded([finder, app("Azure Live for Codex", 9)], "完成");
    expect(l.toClose([finder, app("Azure Live for Codex", 9)])).toEqual([]);
  });
  it("the rule tells the executor to close intermediate apps and name the kept ones", () => {
    expect(CLEANUP_RULE).toContain("用完就关闭或还原");
    expect(CLEANUP_RULE).toContain("保留：");
  });
});
