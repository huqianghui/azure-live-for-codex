import { describe, expect, it } from "vitest";
import { checkClick, decide, MIN_AX_ELEMENTS, realtimeTools, route, type RouteInput } from "../src/main/skydive/route";

const base: RouteInput = { skydive: true, input: "voice", sharing: "desktop", axElements: 20, setting: "auto", canAct: true, realtime: true };
const r = (over: Partial<RouteInput>) => route({ ...base, ...over });

describe("route: decided in code from the signals", () => {
  // Each row: the signal that differs from `base`, what is allowed, who chooses.
  const rows: [string, Partial<RouteInput>, string[], string][] = [
    ["normal mode never operates the desktop", { skydive: false }, ["answer", "codex"], "live"],
    ["setting: always Codex", { setting: "codex" }, ["codex"], "none"],
    ["auto + named elements + screen: realtime picks, Live can still point", {}, ["click", "liveCoords", "codex", "answer"], "realtime"],
    ["auto + named elements, no screen shared: realtime picks, no Live pointing", { sharing: "none" }, ["click", "codex", "answer"], "realtime"],
    ["auto + no accessibility list: Live points", { axElements: null }, ["liveCoords", "codex", "answer"], "live"],
    ["auto + too few named elements: Live points", { axElements: MIN_AX_ELEMENTS - 1 }, ["liveCoords", "codex", "answer"], "live"],
    ["auto + no realtime deployment: Live points", { realtime: false }, ["liveCoords", "codex", "answer"], "live"],
    ["setting: always Live, even with a list", { setting: "live" }, ["liveCoords", "codex", "answer"], "live"],
    ["cannot act (no Accessibility / fast click off): Codex", { canAct: false }, ["codex", "answer"], "live"],
    ["camera is not a screen, no list: Codex", { sharing: "camera", axElements: null }, ["codex", "answer"], "live"],
    ["nothing shared, no list: Codex", { sharing: "none", axElements: null }, ["codex", "answer"], "live"],
    ["window share counts as a screen", { sharing: "window", axElements: null }, ["liveCoords", "codex", "answer"], "live"],
    ["few named elements but the focus is editable (a document): realtime may type", { axElements: 2, axEditable: true }, ["click", "liveCoords", "codex", "answer"], "realtime"],
    ["editable focus does not help when the app cannot act", { axElements: 2, axEditable: true, canAct: false }, ["codex", "answer"], "live"],
  ];
  for (const [name, over, allowed, chooser] of rows) {
    it(name, () => {
      const rt = r(over);
      expect(rt.allowed).toEqual(allowed);
      expect(rt.chooser).toBe(chooser);
      expect(rt.reason.length).toBeGreaterThan(0);
    });
  }

  it("the input modality decides where the request text comes from, not the path", () => {
    expect(r({ input: "voice" })).toMatchObject({ requestFrom: "transcript", chooser: "realtime" });
    expect(r({ input: "text" })).toMatchObject({ requestFrom: "typed", chooser: "realtime" });
  });

  it("explains the fallback in the capsule's words", () => {
    expect(r({ axElements: null }).reason).toContain("辅助功能名单");
    expect(r({ realtime: false }).reason).toContain("gpt-realtime");
    expect(r({ canAct: false }).reason).toContain("辅助功能权限");
  });
});

describe("realtime tools: only the allowed options are offered", () => {
  const names = (o: object[]) => o.map((t) => (t as { name: string }).name);

  it("full set when realtime chooses with a screen shared", () => {
    expect(names(realtimeTools(r({})))).toEqual(["act", "point_visually", "handoff", "not_an_action"]);
  });
  it("no visual pointing without a screen", () => {
    expect(names(realtimeTools(r({ sharing: "none" })))).toEqual(["act", "handoff", "not_an_action"]);
  });
  it("no tools at all when realtime is not the chooser", () => {
    expect(realtimeTools(r({ axElements: null }))).toEqual([]);
    expect(realtimeTools(r({ setting: "codex" }))).toEqual([]);
  });
});

describe("decide: the model's call is checked against the route", () => {
  const rt = r({});
  it("maps each tool to a decision", () => {
    expect(decide(rt, { name: "act", arguments: '{"steps":[{"press":"Seven"},{"press":"Equals"}]}' })).toEqual({ kind: "click", steps: [{ press: "Seven" }, { press: "Equals" }] });
    expect(decide(rt, { name: "act", arguments: '{"steps":[{"press":"正文"},{"type":"你好"},{"key":"return"}]}' })).toEqual({ kind: "click", steps: [{ press: "正文" }, { type: "你好" }, { key: "return" }] });
    expect(decide(rt, { name: "point_visually", arguments: '{"what":"蓝色按钮"}' })).toEqual({ kind: "liveCoords", what: "蓝色按钮" });
    // Excel: goto steps go to the helper as they are (trimmed); an empty one is not a step.
    expect(decide(rt, { name: "act", arguments: '{"steps":[{"goto":" A2 "},{"type":"张三"},{"key":"tab"}]}' })).toEqual({ kind: "click", steps: [{ goto: "A2" }, { type: "张三" }, { key: "tab" }] });
    expect(decide(rt, { name: "act", arguments: '{"steps":[{"goto":""}]}' })).toEqual({ kind: "invalid", why: "步骤格式不对" });
    expect(decide(rt, { name: "act", arguments: '{"steps":[{"choose":"金额","in":"Sort by #2"},{"press":"OK"}]}' })).toEqual({ kind: "click", steps: [{ choose: "金额", in: "Sort by #2" }, { press: "OK" }] });
    expect(decide(rt, { name: "handoff", arguments: '{"reason":"要读文件"}' })).toEqual({ kind: "codex", reason: "要读文件" });
    expect(decide(rt, { name: "not_an_action", arguments: "{}" })).toEqual({ kind: "answer" });
  });
  it("refuses an option the route did not allow", () => {
    expect(decide(r({ sharing: "none" }), { name: "point_visually", arguments: '{"what":"x"}' }).kind).toBe("invalid");
    expect(decide(rt, { name: "rm_rf", arguments: "{}" }).kind).toBe("invalid");
  });
  it("refuses broken or empty arguments", () => {
    expect(decide(rt, { name: "act", arguments: "{not json" }).kind).toBe("invalid");
    expect(decide(rt, { name: "act", arguments: '{"steps":[]}' }).kind).toBe("invalid");
    expect(decide(rt, { name: "act", arguments: '{"steps":[{"key":"delete-everything"}]}' }).kind).toBe("invalid");
  });
});

describe("checkClick: nothing is pressed unless every name is in the list", () => {
  const ax = ["Seven", "Eight", "Multiply", "Equals"];
  it("accepts known names", () => expect(checkClick([{ press: "Seven" }, { press: "Multiply" }, { press: "Eight" }, { press: "Equals" }], ax)).toEqual({ ok: true }));
  it("rejects a guessed name, listing it", () => expect(checkClick([{ press: "7" }, { press: "Multiply" }], ax)).toEqual({ ok: false, unknown: ["7"] }));
  it("does not check typed text or keys against the list", () => expect(checkClick([{ type: "7" }, { key: "return" }], ax)).toEqual({ ok: true }));
  it("checks the pop-up a choose step names, not the entry", () => expect(checkClick([{ choose: "金额", in: "Sort by #9" }, { choose: "任意", in: "Seven" }], ax)).toEqual({ ok: false, unknown: ["Sort by #9"] }));
});
