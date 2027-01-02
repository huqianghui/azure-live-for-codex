import { describe, expect, it } from "vitest";
import { chooseHandler, HEAVY, isHeavy, jevChoose, ROUTER_OPTIONS } from "../src/main/skydive/router";

describe("router: rules, then the decision model, then the planner", () => {
  it("obvious heavy work goes to Codex by rule, without asking the model", async () => {
    let asked = 0;
    const r = await chooseHandler("跑一下单元测试，看看哪里挂了", "Code", async () => { asked++; return { choice: "answer", confidence: 1 }; });
    expect(r).toMatchObject({ handler: "codex", by: "rules" });
    expect(asked).toBe(0);
  });
  it("the decision model's choice is taken", async () => {
    const r = await chooseHandler("Bookmark this page", "Safari", async () => ({ choice: "realtime", confidence: 0.86 }));
    expect(r).toMatchObject({ handler: "realtime", by: "decider", confidence: 0.86 });
  });
  it("no model, or no answer: the planner, as before the router", async () => {
    expect(await chooseHandler("Flag the invoice email", "Mail")).toMatchObject({ handler: "planner", by: "default" });
    expect(await chooseHandler("Flag the invoice email", "Mail", async () => null)).toMatchObject({ handler: "planner", by: "default" });
    expect(await chooseHandler("Flag the invoice email", "Mail", async () => { throw new Error("down"); })).toMatchObject({ handler: "planner", by: "default" });
  });
  it("HEAVY does not catch ordinary words (old-installer.dmg once matched install)", () => {
    for (const t of ["Delete old-installer.dmg from Downloads", "Open the Wallpaper settings", "把明天的周会改到下午三点"]) expect(HEAVY.test(t), t).toBe(false);
    for (const t of ["Install the dependencies and start the dev server", "检查一下这个项目，先别改代码", "Run git status and tell me what changed"]) expect(HEAVY.test(t), t).toBe(true);
  });
});

describe("jevChoose", () => {
  const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  it("reads the choice and its confidence; sends the four options", async () => {
    let sent: any = null;
    const f = (async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response(JSON.stringify({ answers: { route: { type: "choice", choice: "answer", confidence: 0.9 } } })); }) as unknown as typeof fetch;
    expect(await jevChoose("k", { fetchImpl: f })("你好", "Finder")).toEqual({ choice: "answer", confidence: 0.9 });
    expect(Object.keys(sent.questions.route.criteria)).toEqual(Object.keys(ROUTER_OPTIONS));
    expect(sent.state.text).toBe("Request: 你好\nApp in front: Finder");
  });
  it("strong (harder app work, the stronger planner model) is one of the choices and comes through", async () => {
    expect(Object.keys(ROUTER_OPTIONS)).toEqual(["answer", "realtime", "planner", "strong", "codex"]);
    expect(await jevChoose("k", { fetchImpl: reply({ answers: { route: { choice: "strong", confidence: 0.8 } } }) })("Move all the photos from Downloads into Photos", "Finder")).toEqual({ choice: "strong", confidence: 0.8 });
  });
  it("an unknown choice, an error status or a bad body is no answer", async () => {
    expect(await jevChoose("k", { fetchImpl: reply({ answers: { route: { choice: "instant" } } }) })("x", "y")).toBeNull();
    expect(await jevChoose("k", { fetchImpl: reply({}, 500) })("x", "y")).toBeNull();
    expect(await jevChoose("k", { fetchImpl: (async () => new Response("nope")) as typeof fetch })("x", "y")).toBeNull();
  });
  it("a refused or failed call (451, 429, 5xx) is asked once more; a second failure is no answer (2026-12-31: 10 of 40 fell back)", async () => {
    const seq = (...statuses: number[]) => { let i = 0; const calls = { n: 0 }; const f = (async () => { calls.n++; const st = statuses[Math.min(i++, statuses.length - 1)]!; return new Response(JSON.stringify(st === 200 ? { answers: { route: { choice: "planner", confidence: 0.7 } } } : {}), { status: st }); }) as typeof fetch; return { f, calls }; };
    const once = seq(451, 200);
    expect(await jevChoose("k", { fetchImpl: once.f, retryDelayMs: 0 })("Buy the blue mug", "Safari")).toEqual({ choice: "planner", confidence: 0.7 });
    expect(once.calls.n).toBe(2);
    const twice = seq(451, 451);
    expect(await jevChoose("k", { fetchImpl: twice.f, retryDelayMs: 0 })("x", "y")).toBeNull();
    expect(twice.calls.n).toBe(2);
    const bad = seq(400, 200); // a request it will never take: not asked again
    expect(await jevChoose("k", { fetchImpl: bad.f, retryDelayMs: 0 })("x", "y")).toBeNull();
    expect(bad.calls.n).toBe(1);
  });
});

describe("the web goes to Codex unless an app is named (2027-01-02)", () => {
  it("a web question with no app: Codex", () => {
    expect(isHeavy("网上查一下明天北京的天气")).toBe(true);
    expect(isHeavy("上网搜一下 Electron 最新版本")).toBe(true);
  });
  it("using an app for it: not the rule's to decide", () => {
    expect(isHeavy("用 Copilot 网上查一下 Microsoft IQ 包括哪几个部分，告诉我")).toBe(false);
    expect(isHeavy("在浏览器里网上查一下这个词")).toBe(false);
  });
  it("code work still goes to Codex", () => expect(isHeavy("在这个仓库里跑一下单元测试")).toBe(true));
});
