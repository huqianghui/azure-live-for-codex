import { describe, expect, it } from "vitest";
import { DesktopLease, parseLeaseOutput, type LeaseRunner } from "../src/main/skydive/lease";
import { SkydiveController, SKYDIVE_INSTRUCTIONS, WARMUP, warmupSucceeded } from "../src/main/skydive/controller";

function fakeLease(initial: { busy: boolean; owner: string | null; lease: string | null }) {
  let st = { ...initial };
  const calls: string[][] = [];
  const runner: LeaseRunner = {
    run: async (args) => {
      calls.push(args);
      if (args[0] === "status") return JSON.stringify(st);
      if (args[0] === "native-begin") { st = { busy: true, owner: args[2]!, lease: "abc123abc123abc123" }; return JSON.stringify({ lease: st.lease }); }
      if (args[0] === "native-end") { st = { busy: false, owner: null, lease: null }; return "{}"; }
      return "{}";
    },
  };
  return { runner, calls };
}

describe("desktop lease", () => {
  it("parses JSON and loose text", () => {
    expect(parseLeaseOutput('{"busy": true, "owner": "x", "lease": "7a1d"}')).toEqual({ busy: true, owner: "x", lease: "7a1d" });
    expect(parseLeaseOutput("ok lease=0123456789abcdef0123").lease).toBe("0123456789abcdef0123");
  });
  it("refuses when someone else holds the desktop, naming them", async () => {
    const { runner } = fakeLease({ busy: true, owner: "mindforge-agent", lease: "zzz" });
    await expect(new DesktopLease(runner, "azure-live").acquire()).rejects.toThrow("mindforge-agent");
  });
  it("takes one lease and releases it", async () => {
    const { runner, calls } = fakeLease({ busy: false, owner: null, lease: null });
    const l = new DesktopLease(runner, "azure-live-skydive");
    expect(await l.acquire()).toBe("abc123abc123abc123");
    expect(await l.acquire()).toBe("abc123abc123abc123");
    await l.release();
    expect(calls.filter((c) => c[0] === "native-begin")).toHaveLength(1);
    expect(calls.at(-1)).toEqual(["native-end", "--lease", "abc123abc123abc123"]);
  });
  it("is a no-op without a coordinator", async () => {
    const l = new DesktopLease(null, "x");
    expect(await l.acquire()).toBeNull();
    expect((await l.status()).available).toBe(false);
  });
});

describe("SkydiveController", () => {
  function setup(lease: DesktopLease) {
    const turns: any[] = [];
    const threads: any[] = [];
    const ctl = new SkydiveController({
      startThread: async (p) => { threads.push(p); return "sky-thread"; },
      runTurn: async (p) => { turns.push(p); return { turnId: "t1" }; },
      onChange: () => undefined,
      now: () => 0,
    }, lease);
    return { ctl, turns, threads };
  }
  it("blocks with the holder's name when the desktop is busy", async () => {
    const { runner } = fakeLease({ busy: true, owner: "mindforge-agent", lease: "zzz" });
    const { ctl, threads } = setup(new DesktopLease(runner, "me"));
    await ctl.start("gpt-6.1-terra");
    expect(ctl.state.phase).toBe("blocked");
    expect(ctl.state.message).toContain("mindforge-agent");
    expect(threads).toHaveLength(0);
  });
  it("takes the lease once, tells Codex its id, warms sky, and releases on stop", async () => {
    const { runner, calls } = fakeLease({ busy: false, owner: null, lease: null });
    const { ctl, turns, threads } = setup(new DesktopLease(runner, "me"));
    await ctl.start("gpt-6.1-terra");
    expect(threads[0].developerInstructions).toContain("abc123abc123abc123");
    expect(threads[0].developerInstructions).toContain("不要再执行 native-begin");
    expect(turns[0].text).toContain("@oai/sky");
    expect(turns[0].effort).toBe("low");
    ctl.turnCompleted(true);
    expect(ctl.state.phase).toBe("ready");
    await ctl.stop();
    expect(calls.at(-1)?.[0]).toBe("native-end");
    expect(ctl.state.active).toBe(false);
  });
  it("keeps step prompts short", () => {
    const { ctl } = setup(new DesktopLease(null, "x"));
    expect(ctl.stepPrompt("把深色模式打开", ["先别保存"])).toBe("用户刚说：把深色模式打开\n补充：先别保存");
    expect(SKYDIVE_INSTRUCTIONS(null)).toContain("没有桌面租约机制");
  });
});

describe("Skydive warm-up", () => {
  it("never tells the executor that sky is already loaded, and the warm-up spells out the import", () => {
    expect(SKYDIVE_INSTRUCTIONS("x")).not.toContain("已在第一轮加载");
    expect(SKYDIVE_INSTRUCTIONS("x")).toContain("globalThis.sky ??= (await import('@oai/sky')).sky;");
    expect(WARMUP).toContain("globalThis.sky ??= (await import('@oai/sky')).sky;");
  });
  it("only counts a warm-up the executor reports as ready", () => {
    expect(warmupSucceeded(true, "就绪")).toBe(true);
    expect(warmupSucceeded(true, "未就绪：当前运行环境中 `sky` 未定义。")).toBe(false);
    expect(warmupSucceeded(false, "就绪")).toBe(false);
  });
});

import { resolveSkydiveEffort, resolveSkydiveModel } from "../src/main/skydive/modelChoice";

describe("Skydive model choice", () => {
  const mk = (model: string, isDefault = false, efforts = ["low", "medium", "high"]) =>
    ({ id: model, model, displayName: model, isDefault, defaultEffort: "medium", efforts });
  const models = [mk("gpt-6.3-astra", true), mk("gpt-6.1-terra", false, ["none", "low", "medium"])];

  it("uses the preferred model when Codex offers it", () => {
    expect(resolveSkydiveModel("gpt-6.1-terra", "", models, "gpt-6.3-astra")).toBe("gpt-6.1-terra");
  });
  it("falls back to the normal-mode model, then the Codex default, when terra is missing", () => {
    const noTerra = [mk("gpt-6.3-astra", true), mk("gpt-6.2-other")];
    expect(resolveSkydiveModel("gpt-6.1-terra", "gpt-6.2-other", noTerra, null)).toBe("gpt-6.2-other");
    expect(resolveSkydiveModel("gpt-6.1-terra", "", noTerra, null)).toBe("gpt-6.3-astra");
  });
  it("trusts the settings before the model list has loaded", () => {
    expect(resolveSkydiveModel("gpt-6.1-terra", "", [], "gpt-6.3-astra")).toBe("gpt-6.1-terra");
    expect(resolveSkydiveModel("", "", [], "gpt-6.3-astra")).toBe("gpt-6.3-astra");
  });
  it("keeps a supported effort and clamps an unsupported one to the nearest", () => {
    expect(resolveSkydiveEffort("medium", "gpt-6.1-terra", models)).toBe("medium");
    expect(resolveSkydiveEffort("high", "gpt-6.1-terra", models)).toBe("medium");
    expect(resolveSkydiveEffort("", "unknown", models)).toBe("low");
  });
});

describe("Skydive effort ordering", () => {
  it("knows the max and ultra levels Codex lists", () => {
    const m = [{ id: "t", model: "t", displayName: "t", isDefault: true, defaultEffort: "low", efforts: ["low", "max"] }];
    expect(resolveSkydiveEffort("ultra", "t", m)).toBe("max");
  });
});

describe("Skydive degraded start", () => {
  it("a failed Codex warm-up can leave Skydive ready for the app's own actions", async () => {
    const runner = async (args: string[]) => (args[0] === "status" ? '{"busy":false}' : args[0] === "native-begin" ? '{"lease":"L1"}' : '{"released":true}');
    const ctl = new SkydiveController(
      { startThread: async () => "t1", runTurn: async () => ({ turnId: "w" }), onChange: () => undefined, now: () => 0, log: () => undefined },
      new DesktopLease(runner as any, "test"),
    );
    await ctl.start("gpt-6.1-terra");
    ctl.degraded("Codex 的电脑操作工具没有就绪；界面上的简单操作仍可直接完成");
    expect(ctl.state.phase).toBe("ready");
    expect(ctl.state.message).toContain("简单操作仍可直接完成");
  });
});

import { skydiveCwd } from "../src/main/skydive/modelChoice";

describe("Skydive thread working directory", () => {
  it("uses the workspace when it exists", () => expect(skydiveCwd("/tmp/proj", () => true, "/Users/me")).toBe("/tmp/proj"));
  it("falls back home when the workspace is gone (node_repl cannot start in a missing directory)", () => {
    expect(skydiveCwd("/tmp/deleted", () => false, "/Users/me")).toBe("/Users/me");
    expect(skydiveCwd(null, () => true, "/Users/me")).toBe("/Users/me");
  });
});

describe("desktop lease: our own stale lease is released, another agent's is not", () => {
  const runner = (owner: string) => {
    const calls: string[][] = [];
    let busy = true;
    return { calls, r: { run: async (args: string[]) => { calls.push(args); if (args[0] === "native-end") busy = false; return JSON.stringify(args[0] === "status" ? { busy, owner, lease: "abcdef0123456789abcd" } : { lease: "feedfacefeedface0000" }); } } };
  };
  it("a dead azure-live-skydive pid", async () => {
    const t = runner("azure-live-skydive-4899");
    const st = await new DesktopLease(t.r, "azure-live-skydive-1").reclaimStale(() => false);
    expect(t.calls).toContainEqual(["native-end", "--lease", "abcdef0123456789abcd"]);
    expect(st.busy).toBe(false);
  });
  it("another agent, or ours still alive", async () => {
    for (const [owner, alive] of [["jev-agent", false], ["azure-live-skydive-4899", true]] as const) {
      const t = runner(owner);
      const st = await new DesktopLease(t.r, "azure-live-skydive-1").reclaimStale(() => alive);
      expect(t.calls.some((c) => c[0] === "native-end")).toBe(false);
      expect(st.busy).toBe(true);
    }
  });
});
