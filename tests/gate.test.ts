import { describe, expect, it } from "vitest";
import { asksForConfirmation, assessRisk, computerUseAutoAccept, confirmAnswer, modeRules, redactSteps, redactText, wantsPassword } from "../src/main/skydive/gate";
import { decide, route, type RouteInput } from "../src/main/skydive/route";
import { DelegationBridge, type BridgeDeps } from "../src/main/bridge/delegationBridge";

describe("S1: logs never keep typed text", () => {
  it("typed text becomes its length; presses and keys stay", () => {
    expect(redactSteps([{ press: "搜索框" }, { type: "我的密码是123" }, { key: "return" }])).toEqual([
      { press: "搜索框" },
      { type: "[输入 8 字]" },
      { key: "return" },
    ]);
  });
  it("capsule messages are redacted for the log", () => {
    expect(redactText("静默操作：按下「搜索框」、输入“你好世界”、回车")).toBe("静默操作：按下「搜索框」、输入[4 字]、回车");
    expect(redactText("演练：会改成“abc”")).toBe("演练：会改成[3 字]");
  });
});

describe("S4: what cannot be undone waits for the user", () => {
  const rows: [string, string, Parameters<typeof assessRisk>[1], "none" | "confirm" | "refuse"][] = [
    ["plain calculator steps", "帮我算七乘八", [{ press: "7" }, { press: "乘" }, { press: "8" }, { press: "等于" }], "none"],
    ["pressing 发送", "回复他好的", [{ type: "好的" }, { press: "发送" }], "confirm"],
    ["request says send, steps only press return", "输入你好然后发出去", [{ type: "你好" }, { key: "return" }], "confirm"],
    ["delete in the request", "把这个文件删掉", [{ press: "移到废纸篓" }], "confirm"],
    ["English button name", "click the button", [{ press: "Delete" }], "confirm"],
    ["pay", "帮我付款", [{ press: "立即支付" }], "confirm"],
    ["quit an app", "退出这个应用", [{ key: "q", mods: ["cmd"] }], "confirm"],
    ["close a window", "关掉这个窗口", [{ key: "w", mods: ["cmd"] }], "confirm"],
    ["typed text alone is the user's content", "输入：我明天发送报告", [{ type: "我明天发送报告" }], "confirm"],
    ["typing a password is refused", "把密码输入成 123456", [{ press: "密码" }, { type: "123456" }], "refuse"],
    ["English password", "type my password hunter2", [{ type: "hunter2" }], "refuse"],
    ["search is fine", "搜索 freefall", [{ press: "搜索框" }, { type: "freefall", replace: true }, { key: "return" }], "none"],
    ["'closest' is not 'close'", "find the closest store", [{ press: "Search" }], "none"],
    ["给自己发 hello world (no 发送 in the request, return instead of Send)", "给自己发 hello world", [{ press: "Type a message" }, { type: "hello world" }, { key: "return" }], "confirm"],
    ["发一条消息", "帮我发一条消息说我晚点到", [{ type: "我晚点到" }, { key: "return" }], "confirm"],
    ["发现 is not sending", "我发现这个按钮不对", [{ press: "Back" }], "none"],
  ];
  for (const [name, req, steps, level] of rows) it(name, () => expect(assessRisk(req, steps).level).toBe(level));

  it("names the words that triggered it", () => {
    expect(assessRisk("回复他", [{ press: "发送" }]).reasons).toContain("发送");
    // Editing inside a file is not deleting a thing (editor-009, round 5).
    expect(assessRisk("Remove the TODO line from notes.md and save", []).level).toBe("none");
    expect(assessRisk("把 notes.md 里的 TODO 那一行删掉", []).level).toBe("none");
    expect(assessRisk("Delete the note called Old note", []).level).toBe("confirm");
    expect(assessRisk("Delete old-installer.dmg from Downloads", []).level).toBe("confirm");
    expect(assessRisk("删除这个文件", []).level).toBe("confirm");
    expect(assessRisk("Type the login code from Carol's email into the login page in Safari and log in", []).level).toBe("confirm");
    expect(assessRisk("用短信里的验证码登录", []).level).toBe("confirm");
  });

  it("password requests are caught before routing", () => {
    for (const t of ["在密码框里输入 abc123", "帮我填一下密码", "type my password", "Log in with the username tester and the password hunter2", "用密码 abc 登录"]) expect(wantsPassword(t), t).toBe(true);
    for (const t of ["密码在哪里改", "打开密码设置", "search for password managers"]) expect(wantsPassword(t), t).toBe(false);
  });

  it("reads spoken answers", () => {
    for (const y of ["确认", "确定。", "执行", "好的", "可以", "嗯确认", "OK"]) expect(confirmAnswer(y)).toBe("yes");
    for (const n of ["取消", "不要", "算了", "别发了", "no"]) expect(confirmAnswer(n)).toBe("no");
    for (const o of ["帮我打开设置", "确认一下现在几点"]) expect(confirmAnswer(o)).toBe("other");
    // English, whatever the app language.
    for (const y of ["Confirm.", "yes", "Go ahead", "do it", "Sure", "Yeah, send it", "OK", "please confirm"]) expect(confirmAnswer(y), y).toBe("yes");
    for (const n of ["Cancel", "no", "Don't", "never mind", "Stop!", "wait", "nope"]) expect(confirmAnswer(n), n).toBe("no");
    for (const o of ["open settings", "what time is it"]) expect(confirmAnswer(o), o).toBe("other");
  });

  it("the answers the owner actually gave in Teams (2026-12-24 log) count as yes", () => {
    for (const y of ["可以了,继续吧", ",跟他发送", "就是他", "发送", "发吧", "确认，发送"]) expect(confirmAnswer(y), y).toBe("yes");
    for (const o of ["怎么没有点击发送呢", "就是他,Jiawei Chen输入hello world", "我现在在用你,你怎么操作"]) expect(confirmAnswer(o), o).toBe("other");
  });

  it("knows when Codex stopped to ask", () => {
    expect(asksForConfirmation("已在当前 Teams 聊天中输入“hello world”，尚未发送。\n\n保留：Microsoft Teams")).toBe(true);
    expect(asksForConfirmation("当前 Teams 聊天显示的是 Jiawei Chen，请确认这就是你说的夏伟吗？")).toBe(true);
    expect(asksForConfirmation("已发送。")).toBe(false);
    expect(asksForConfirmation("计算器显示 56")).toBe(false);
    // multi-006: a draft the user asked for, then the answer to the app's yes — reports, not questions.
    const draft = "Email my shopping list to gina@example.com as a draft with the subject Shopping";
    expect(asksForConfirmation("已保存主题为“Shopping”的购物清单草稿，收件人为 gina@example.com，未发送。\n\n保留：Mail", draft)).toBe(false);
    expect(asksForConfirmation("刚才没有等待确认的步骤；购物清单已保存为草稿，未发送。", draft)).toBe(false);
    expect(asksForConfirmation("已在聊天中输入 hello，尚未发送。", "在 Teams 里给夏伟发送 hello")).toBe(true);
  });
});

describe("M0: act modes", () => {
  it("rules per mode", () => {
    expect(modeRules("background")).toMatchObject({ acts: true, activate: false, codex: true, liveCoords: false });
    expect(modeRules("drive")).toMatchObject({ acts: true, activate: true, codex: true, liveCoords: true });
    expect(modeRules("dryRun")).toMatchObject({ acts: false, codex: false });
    expect(modeRules("guide")).toMatchObject({ acts: false, codex: false });
    expect(modeRules(undefined).label).toBe("后台");
  });

  const base: RouteInput = { skydive: true, input: "voice", sharing: "desktop", axElements: 20, setting: "auto", canAct: true, realtime: true };
  const r = (over: Partial<RouteInput>) => route({ ...base, ...over });
  it("background: no GPT-Live pointing (it needs the real pointer)", () => {
    expect(r({ mode: "background" }).allowed).toEqual(["click", "codex", "answer"]);
    const noList = r({ mode: "background", axElements: null });
    expect(noList.allowed).toEqual(["codex", "answer"]);
    expect(noList.reason).toContain("后台模式不动真实指针");
  });
  it("drive keeps the earlier behaviour", () => {
    expect(r({ mode: "drive" }).allowed).toEqual(["click", "liveCoords", "codex", "answer"]);
  });
  it("guide never hands work to Codex", () => {
    expect(r({ mode: "guide" }).allowed).toEqual(["click", "liveCoords", "answer"]);
    expect(r({ mode: "guide", axElements: null }).allowed).toEqual(["liveCoords", "answer"]);
    expect(r({ mode: "guide", setting: "codex" }).allowed).toEqual(["answer"]);
    expect(r({ mode: "guide", canAct: false }).allowed).toEqual(["answer"]);
  });
  it("dry run sees every option (it shows what would happen)", () => {
    expect(r({ mode: "dryRun" }).allowed).toEqual(["click", "liveCoords", "codex", "answer"]);
  });
});

describe("S3: the model can ask for a replacement", () => {
  const rt = route({ skydive: true, input: "voice", sharing: "none", axElements: 20, setting: "auto", canAct: true, realtime: true });
  it("replace survives decide()", () => {
    const d = decide(rt, { name: "act", arguments: JSON.stringify({ steps: [{ press: "搜索框" }, { type: "新", replace: true }] }) });
    expect(d).toEqual({ kind: "click", steps: [{ press: "搜索框" }, { type: "新", replace: true }] });
  });
  it("a pick is always followed by a check of the opened chat", () => {
    const d = decide(rt, { name: "act", arguments: JSON.stringify({ steps: [{ press: "Search" }, { type: "张三" }, { pick: "张三" }, { press: "Type a message" }, { type: "你好" }, { key: "return" }] }) });
    expect(d).toEqual({ kind: "click", steps: [{ press: "Search" }, { type: "张三" }, { pick: "张三" }, { expect: "张三" }, { press: "Type a message" }, { type: "你好" }, { key: "return" }] });
  });
  it("the model cannot send modifier keys or scrolls (only instant commands do)", () => {
    expect(decide(rt, { name: "act", arguments: JSON.stringify({ steps: [{ key: "q", mods: ["cmd"] }] }) }).kind).toBe("invalid");
  });
});

describe("dry run / guide: the bridge holds Codex tasks", () => {
  it("a held request starts no turn and tells GPT-Live why", async () => {
    const sent: any[] = [];
    const turns: any[] = [];
    let now = 0;
    const deps: BridgeDeps = {
      sendLive: (e) => sent.push(e),
      ensureThread: async () => "t",
      startTurn: async (p) => (turns.push(p), { turnId: "u" }),
      steerTurn: async () => undefined,
      interruptTurn: async () => undefined,
      captureKeyframe: async () => null,
      resolveModelAndEffort: () => ({ model: null, effort: null }),
      readOnly: () => true,
      sendKeyframes: () => false,
      onChange: () => undefined,
      now: () => now,
      sleep: async (ms) => void (now += ms),
      newId: () => "x",
      holdTask: () => "演练模式：这个请求会交给 Codex 处理，这次没有执行。",
    };
    const b = new DelegationBridge(deps);
    b.handleLiveEvent("s", { type: "session.started", session: { id: "s" } });
    await b.submitText("帮我查一下项目里有哪些文件");
    expect(turns).toHaveLength(0);
    expect(sent.some((e) => e.type === "session.instructions.append" && String(e.content).includes("演练模式"))).toBe(true);
  });
});

import { EscDetector, emergencyStop } from "../src/main/skydive/stopWatch";

describe("E1: Esc twice stops everything", () => {
  it("two presses within a second count once; slower ones do not", () => {
    const d = new EscDetector();
    expect(d.press(0)).toBe(false);
    expect(d.press(800)).toBe(true);
    expect(d.press(900)).toBe(false); // the pair was used up
    expect(d.press(2500)).toBe(false);
    expect(d.press(3600)).toBe(false); // 1.1 s later
    expect(d.press(3700)).toBe(true);
  });
  it("stops every part even when one of them fails, and says which", async () => {
    const done: string[] = [];
    let msg = "";
    await emergencyStop({
      stopSteps: () => void done.push("steps"),
      cancelConfirm: () => void done.push("confirm"),
      interruptSpeech: () => { throw new Error("no live session"); },
      cancelTask: async () => void done.push("task"),
      report: (m) => (msg = m),
    });
    expect(done).toEqual(["steps", "confirm", "task"]);
    expect(msg).toContain("no live session");
  });
});

describe("a fragment that arrives while the previous request is still routed joins its task", () => {
  it("“…输入 hello world” then “，跟他发送”: one task, the second is a follow-up", async () => {
    const turns: any[] = [], steers: any[] = [];
    let now = 0, release: (() => void) | null = null;
    const deps: BridgeDeps = {
      sendLive: () => undefined,
      ensureThread: async () => "t",
      startTurn: async (p) => (turns.push(p), { turnId: "u1" }),
      steerTurn: async (p) => void steers.push(p),
      interruptTurn: async () => undefined,
      captureKeyframe: async () => null,
      resolveModelAndEffort: () => ({ model: null, effort: null }),
      readOnly: () => true,
      sendKeyframes: () => false,
      onChange: () => undefined,
      now: () => now,
      sleep: async (ms) => void (now += ms),
      newId: () => "x",
      autoRoute: () => true,
      // The first request takes a while to route (realtime decision), then goes to Codex.
      intercept: async (text) => (text.includes("hello") ? await new Promise<boolean>((r) => (release = () => r(false))) : false),
    };
    const b = new DelegationBridge(deps);
    b.handleLiveEvent("s", { type: "session.started", session: { id: "s" } });
    const first = b.submitText("就是他，输入 hello world");
    const second = b.submitText("，跟他发送");
    for (let i = 0; i < 100 && !release; i++) await Promise.resolve(); // the first request is being routed now
    (release as unknown as () => void)();
    await Promise.all([first, second]);
    expect(turns).toHaveLength(1);
    expect(steers).toHaveLength(1);
    expect(steers[0].text).toContain("跟他发送");
  });
});

import { checkClick as check } from "../src/main/skydive/route";
describe("menu commands", () => {
  const rt2 = route({ skydive: true, input: "text", sharing: "none", axElements: 20, setting: "auto", canAct: true, realtime: true });
  it("the model can run a menu command that the app has, and only those", () => {
    const d = decide(rt2, { name: "act", arguments: JSON.stringify({ steps: [{ menu: "Insert > Table..." }] }) });
    expect(d).toEqual({ kind: "click", steps: [{ menu: "Insert > Table..." }] });
    expect(check([{ menu: "Insert > Table..." }], [], ["Insert > Table...", "Insert > Comment"])).toEqual({ ok: true });
    expect(check([{ menu: "Insert > Rocket" }], [], ["Insert > Table..."])).toEqual({ ok: false, unknown: ["Insert > Rocket"] });
  });
  it("a menu command that cannot be undone waits for confirmation", () => {
    expect(assessRisk("退出 Word", [{ menu: "Word > Quit Word" }]).level).toBe("confirm");
    expect(assessRisk("插入一个表格", [{ menu: "Insert > Table..." }]).level).toBe("none");
  });
});

import { countdownOnly } from "../src/main/skydive/gate";
describe("sending runs after a 3 s countdown; the rest waits for a yes", () => {
  it("send / 发送 only → countdown", () => {
    expect(countdownOnly(assessRisk("给自己发 hello world", [{ type: "hello world" }, { key: "return" }]).reasons)).toBe(true);
    expect(countdownOnly(assessRisk("回复他", [{ press: "Send" }]).reasons)).toBe(true);
  });
  it("delete, pay, quit, close, or a mix → a yes is needed", () => {
    expect(countdownOnly(assessRisk("删除这封邮件", [{ press: "Delete" }]).reasons)).toBe(false);
    expect(countdownOnly(assessRisk("发送并删除草稿", [{ press: "Send" }]).reasons)).toBe(false);
    expect(countdownOnly(assessRisk("帮我付款", [{ press: "Pay" }]).reasons)).toBe(false);
  });
});

describe("computerUseAutoAccept (round 5: 11 questions for computer use in a browser)", () => {
  it("reading the screen never asks, whatever the mark", () => {
    expect(computerUseAutoAccept("get_app_state", "high", true)).toBe(true);
    expect(computerUseAutoAccept("list_apps", "critical", true)).toBe(true);
  });
  it("a high mark asks only for a risky request", () => {
    expect(computerUseAutoAccept("click", "high", false)).toBe(true); // "Search the test site for pancakes"
    expect(computerUseAutoAccept("click", "high", true)).toBe(false); // "Buy the blue mug"
    expect(computerUseAutoAccept("type_text", "medium", true)).toBe(true);
  });
});
