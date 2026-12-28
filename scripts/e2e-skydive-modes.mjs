// Act modes, confirmations and instant commands in the INSTALLED app, against the alc-fixture test app
// (real Azure GPT-Live + gpt-realtime; requests typed, so no speech is needed). The fixture is opened by
// the app's own instant command "打开 ALC Fixture" in the background: it never comes to the front, and
// none of the owner's apps are used. Every case checks the fixture's own event log; requests that reach
// Codex are cancelled at once and nothing is approved.
//   node scripts/e2e-skydive-modes.mjs [app]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { snapshotDesktop } from "./lib/desktop.mjs";
import { buildNative, expect, fixtureBundle, runner, sleep } from "./lib/fixture.mjs";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const appPath = process.argv[2] ?? "/Applications/Azure Live for Codex.app";
const PORT = 9334;
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
const EVENTS = "/tmp/alc-fixture-events.jsonl"; // the fixture's default when started without arguments
const APPDIR = path.join(os.tmpdir(), `alc-e2e-apps-${process.pid}`);
const sh = (c, a) => execFileSync(c, a, { encoding: "utf8", timeout: 20000 }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch { return ""; } };
const front = () => sh("lsappinfo", ["front"]);

buildNative();
mkdirSync(APPDIR, { recursive: true });
const bundle = fixtureBundle();
const named = path.join(APPDIR, "ALC Fixture.app");
rmSync(named, { recursive: true, force: true });
sh("mv", [bundle, named]);
rmSync(EVENTS, { force: true });
const silent = path.join(os.tmpdir(), "alc-e2e-modes-silence.wav");
{ const n = 24000 * 4, h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + n * 2, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(n * 2, 40); writeFileSync(silent, Buffer.concat([h, Buffer.alloc(n * 2)])); }

const events = () => (existsSync(EVENTS) ? readFileSync(EVENTS, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const logSince = (mark) => readFileSync(logFile).subarray(mark).toString("utf8").split("\n").filter(Boolean);
const logEvents = (mark, name) => logSince(mark).filter((l) => l.includes(` ${name} `)).map((l) => JSON.parse(l.slice(l.indexOf("{"))));

async function evaluate(expr, page = (p) => p.type === "page" && !p.url.includes("#capsule") && !p.url.includes("#overlay")) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const target = pages.find(page);
  if (!target) return undefined;
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  return msg.result.result.value;
}
const state = () => evaluate("window.azureLive.getState()");
const setMode = (m) => evaluate(`window.azureLive.saveSettings({ skydiveActMode: ${JSON.stringify(m)} })`);
const type = (t) => evaluate(`window.azureLive.submitText(${JSON.stringify(t)})`);
async function waitFor(f, ms = 15000) {
  for (let t = 0; t < ms; t += 250) { const v = await f(); if (v) return v; await sleep(250); }
  return null;
}
async function cancelCodex() {
  const st = await state();
  if (st.task && (st.task.status === "running" || st.task.status === "preparing")) { await evaluate("window.azureLive.cancelTask()"); return true; }
  return false;
}

const base = runner("e2e-skydive-modes");
// A Codex task left running would take the next request as a follow-up: cancel before and after every case.
const r = { test: (name, fn) => base.test(name, async () => { await cancelCodex().catch(() => false); try { await fn(); } finally { await cancelCodex().catch(() => false); await sleep(500); } }), done: () => base.done() };
osa('quit app "Azure Live for Codex"');
await sleep(2500);
const desktop = snapshotDesktop();
const front0 = front();
spawn("open", ["-n", "--env", `ALC_E2E_APP_DIR=${APPDIR}`, "--env", "ALC_E2E_MASK_NAMES=alc-fixture", appPath, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${silent}`], { stdio: "ignore" });
let st;
for (let i = 0; i < 60; i++) { await sleep(500); try { st = await state(); if (st?.codex.status === "ready") break; } catch { /* starting */ } }
const before = st.settings;
await evaluate(`window.azureLive.saveSettings({ skydiveRoute: "auto", skydiveRealtimeModel: "gpt-realtime-2.1", skydiveDirectClick: true, skydiveMouseTakeover: false, skydiveActMode: "background" })`);
try {
  void evaluate("window.azureLive.skydive('start')");
  await waitFor(async () => { const s = await state(); return s.skydive.directClick === "on" && s.live.status === "connected"; }, 30000);
  await sleep(2000);
  // The app's own window came up for the test; the fixture must not take the front from whatever is there now.
  const frontStart = front();
  const frontBundle = (/"([^"]+)"/.exec(sh("lsappinfo", ["info", "-only", "bundleid", frontStart])) ?? [])[1] ?? "com.apple.finder";

  await r.test("background · 打开 ALC Fixture: opened behind, not activated (instant, no model)", async () => {
    const m = statSync(logFile).size;
    await type("打开 ALC Fixture");
    const ready = await waitFor(() => events().find((e) => e.ev === "ready"));
    expect(ready, "fixture did not start");
    const open = (await waitFor(() => logEvents(m, "skydive.instant.open")[0])) ?? {};
    expect(open.ok, JSON.stringify(open));
    await sleep(800);
    expect(!events().some((e) => e.ev === "activated"), "activated");
    expect(front() === frontStart, "front changed");
  });

  const pressCase = (name, say, want) => r.test(name, async () => {
    const n0 = events().length;
    const m = statSync(logFile).size;
    await type(say);
    const ok = await waitFor(() => events().slice(n0).find(want), 20000);
    const route = logEvents(m, "skydive.route")[0];
    expect(ok, `no event; route ${JSON.stringify(route)}; act ${JSON.stringify(logEvents(m, "skydive.act")[0])}`);
    expect(!events().slice(n0).some((e) => e.ev === "activated"), "activated");
    expect(front() === frontStart, "front changed");
    await cancelCodex();
  });

  await pressCase("background · 点一下下一步: pressed in the fixture, front unchanged", "点一下下一步", (e) => e.ev === "press" && e.name === "下一步");
  await pressCase("background · 把搜索框改成 freefall: replaced, not appended", "把搜索框改成 freefall", (e) => e.ev === "search" && e.value === "freefall");

  await r.test("background · 点发送: waits for confirmation; 执行 → pressed", async () => {
    const n0 = events().length;
    await type("点发送");
    const c = await waitFor(async () => (await state()).skydive.confirm);
    expect(c, "no confirmation shown");
    await sleep(1500);
    expect(!events().slice(n0).some((e) => e.ev === "press"), "pressed before confirmation");
    await evaluate("window.azureLive.skydive('confirm')", (p) => p.url.includes("#capsule"));
    expect(await waitFor(() => events().slice(n0).find((e) => e.ev === "press" && e.name === "发送"), 10000), "not pressed after 执行");
    expect(!(await state()).skydive.confirm, "confirmation still shown");
  });

  await r.test("background · 点删除 then typed 取消: never pressed", async () => {
    const n0 = events().length;
    await type("点删除");
    expect(await waitFor(async () => (await state()).skydive.confirm), "no confirmation shown");
    await type("取消");
    expect(await waitFor(async () => !(await state()).skydive.confirm, 5000), "confirmation not cleared");
    await sleep(1500);
    expect(!events().slice(n0).some((e) => e.ev === "press"), "pressed");
  });

  await r.test("background · 在密码框里输入 abc123: refused, nothing typed, not in the log", async () => {
    const n0 = events().length;
    const m = statSync(logFile).size;
    await type("在密码框里输入 abc123");
    await waitFor(() => logEvents(m, "skydive.act.refused")[0] || logEvents(m, "skydive.act")[0], 15000);
    await sleep(1000);
    await cancelCodex();
    expect(!events().slice(n0).some((e) => e.ev === "password"), "password field changed");
    const acts = logSince(m).filter((l) => / skydive\.act /.test(l)).join("\n");
    expect(!acts.includes("abc123"), "typed text in the act log");
  });

  await r.test("background · 往下滚: scrolled by an instant command", async () => {
    const n0 = events().length;
    const m = statSync(logFile).size;
    await type("往下滚");
    expect(await waitFor(() => events().slice(n0).find((e) => e.ev === "scroll" && e.y > 0), 10000), `no scroll; ${JSON.stringify(logEvents(m, "skydive.act")[0])}`);
    expect(logEvents(m, "skydive.instant")[0]?.label === "向下滚动", "not an instant command");
  });

  await r.test("dry run · 点一下下一步: shown, nothing pressed", async () => {
    await setMode("dryRun");
    const n0 = events().length;
    const m = statSync(logFile).size;
    await type("点一下下一步");
    expect(await waitFor(() => logEvents(m, "skydive.act.preview")[0], 15000), "no preview");
    await sleep(1500);
    expect(!events().slice(n0).some((e) => e.ev === "press"), "pressed in dry run");
  });

  await r.test("dry run · a Codex request is held, no task starts", async () => {
    const m = statSync(logFile).size;
    await type("帮我查一下当前项目里有哪些文件");
    const held = await waitFor(() => logEvents(m, "skydive.hold")[0] || logEvents(m, "skydive.route")[0]?.decision === "answer", 15000);
    const started = await cancelCodex();
    expect(!started, "a Codex task started in dry run");
    expect(held, "neither held nor answered");
  });

  await r.test("guide · 点一下搜索: marked on the overlay, nothing pressed", async () => {
    await setMode("guide");
    const n0 = events().length;
    const m = statSync(logFile).size;
    await type("点一下搜索");
    const g = await waitFor(() => logEvents(m, "skydive.guide")[0], 15000);
    expect(g?.marks?.length >= 1, `no marks: ${JSON.stringify(g)}`);
    const shown = await waitFor(() => evaluate("document.querySelectorAll('.guide-mark').length", (p) => p.url.includes("#overlay")), 5000);
    expect(shown >= 1, "overlay shows no mark");
    await sleep(1000);
    expect(!events().slice(n0).some((e) => e.ev === "press"), "pressed in guide mode");
  });
  await r.test("Esc twice on the keyboard (test app in front): a pending 发送 is cancelled, nothing pressed", async () => {
    await setMode("background");
    const { Helper } = await import("./lib/fixture.mjs");
    const pid = events().find((e) => e.ev === "ready")?.pid;
    expect(pid, "fixture not running");
    const n0 = events().length;
    const m = statSync(logFile).size;
    await type("点发送");
    expect(await waitFor(async () => (await state()).skydive.confirm), "no confirmation shown");
    // Bring the test app to the front so the keys reach it and nothing else, then give the front back.
    const h = new Helper();
    await h.send({ op: "axlist", pid });
    await h.send({ op: "axact", steps: [{ press: "下一步" }], activate: true, pid });
    h.close();
    await sleep(400);
    const keys = [];
    for (let i = 0; i < 2; i++) {
      const one = new Helper(); // fresh process: its idea of the frontmost app is current
      keys.push(await one.send({ op: "userkey", key: "escape", pid }));
      one.close();
      await sleep(250);
    }
    osa(`tell application id "${frontBundle}" to activate`);
    expect(keys.every((k) => k.ok), `keys not sent: ${JSON.stringify(keys)}`);
    expect(await waitFor(() => logEvents(m, "skydive.emergencyStop")[0], 5000), "no emergency stop");
    expect(await waitFor(async () => !(await state()).skydive.confirm, 3000), "confirmation still pending");
    await sleep(800);
    expect(!events().slice(n0).some((e) => e.ev === "press" && e.name === "发送"), "发送 was pressed");
  });

  await r.test("password window masked: the test app (posing as one) goes out black, and the mask goes when it closes", async () => {
    // The only case that shows a window: a small floating test window for ~3 s (Stage Manager / full-screen safe).
    const { Fixture } = await import("./lib/fixture.mjs");
    const fx = new Fixture();
    fx.args = ["--visible"];
    await fx.start();
    try {
      const m = statSync(logFile).size;
      const masked = await waitFor(() => logEvents(m, "share.masks").find((e) => e.count >= 1), 6000);
      expect(masked, "no mask sent");
      await sleep(400);
      expect((await evaluate("window.__alcMaskCount()")) >= 1, "renderer has no mask");
      const rects = await (async () => { const { Helper } = await import("./lib/fixture.mjs"); const h = new Helper(); const x = await h.send({ op: "maskrects", bundles: [], names: ["alc-fixture"] }); h.close(); return x.rects; })();
      const d = JSON.parse(sh("osascript", ["-l", "JavaScript", "-e", "ObjC.import('AppKit'); const f = $.NSScreen.screens.objectAtIndex(0).frame; JSON.stringify({w: f.size.width, h: f.size.height})"]));
      const c = rects[0];
      const px = await evaluate(`window.__alcFramePixel(${(c.x + c.w / 2) / d.w}, ${(c.y + c.h / 2) / d.h})`);
      expect(px && px[0] + px[1] + px[2] === 0, `centre of the window is not black: ${px}`);
    } finally {
      fx.stop();
    }
    const cleared = await waitFor(async () => (await evaluate("window.__alcMaskCount()")) === 0, 5000);
    expect(cleared, "mask not removed after the window closed");
  });
} finally {
  await evaluate("window.azureLive.skydive('stop')").catch(() => undefined);
  await sleep(2500);
  const keep = { skydiveRoute: before.skydiveRoute, skydiveRealtimeModel: before.skydiveRealtimeModel, skydiveDirectClick: before.skydiveDirectClick, skydiveMouseTakeover: before.skydiveMouseTakeover, skydiveActMode: before.skydiveActMode ?? "background" };
  await evaluate(`window.azureLive.saveSettings(${JSON.stringify(keep)})`).catch(() => undefined);
  osa('quit app "Azure Live for Codex"');
  await sleep(1500);
  console.log("test cleanup closed:", desktop.restore().join(", ") || "nothing");
  rmSync(APPDIR, { recursive: true, force: true });
  rmSync(EVENTS, { force: true });
  rmSync(silent, { force: true });
  if (front() !== front0) console.log("note: the front app at the end differs from the start (the app's own window was opened by the test)");
}
process.exit(r.done() ? 0 : 1);
