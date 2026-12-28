// README screenshots from REAL runs of the installed app in demo mode (--alc-demo hides the resource name).
// Real Azure GPT-Live + gpt-realtime; requests are typed. Only the windows that matter are captured — the
// app's own pages over CDP, the target app's window by its bounds — never the whole desktop. Use cases avoid
// personal content (Appearance instead of Bluetooth, the test app instead of Safari's tab bar).
// Everything the run opens is closed, its temp files removed and its Codex threads deleted.
//   node scripts/readme-screenshots.mjs        → docs/images/*.png (look at every image before committing)
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
import { snapshotDesktop } from "./lib/desktop.mjs";
import { buildNative, Fixture, Helper, root, sleep } from "./lib/fixture.mjs";
await deleteTestThreadsOnExit();

const APP = "/Applications/Azure Live for Codex.app";
const PORT = 9339;
const OUT = path.join(root, "docs/images");
const RAW = path.join(os.tmpdir(), `alc-readme-raw-${process.pid}`);
const WORK = path.join(os.tmpdir(), `alc-readme-${process.pid}`);
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
mkdirSync(RAW, { recursive: true });
mkdirSync(WORK, { recursive: true });
const sh = (c, a) => execFileSync(c, a, { encoding: "utf8", timeout: 30000 }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch { return ""; } };
buildNative();

// ---- CDP: size override and capture in ONE session (an override does not outlive its connection) ----------
async function session(match) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const p = pages.find(match);
  const ws = new WebSocket(p.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const call = (method, params = {}) => new Promise((res) => {
    const my = ++id;
    ws.addEventListener("message", function f(m) { const j = JSON.parse(m.data); if (j.id === my) { ws.removeEventListener("message", f); res(j.result); } });
    ws.send(JSON.stringify({ id: my, method, params }));
  });
  // A function body, so steps can be several statements; a thrown error is reported, not swallowed.
  const run = async (body) => {
    const r = await call("Runtime.evaluate", { expression: `(async()=>{ ${body} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result?.value;
  };
  return { call, close: () => ws.close(), run, ev: (expr) => run(`return (${expr});`) };
}
const MAIN = (p) => p.type === "page" && !p.url.includes("#");
const CAP = (p) => p.url.includes("#capsule");
async function ev(expr, m = MAIN) { const s = await session(m); try { return await s.ev(expr); } finally { s.close(); } }
const state = () => ev("window.azureLive.getState()");
const type = (t) => ev(`window.azureLive.submitText(${JSON.stringify(t)})`);
async function waitFor(f, ms = 20000) { for (let t = 0; t < ms; t += 250) { const v = await f(); if (v) return v; await sleep(250); } return null; }
const logEvents = (mark, name) => readFileSync(logFile).subarray(mark).toString("utf8").split("\n").filter((l) => l.includes(` ${name} `)).map((l) => JSON.parse(l.slice(l.indexOf("{"))));

/** The main window at a fixed 1200×780 (2× pixels), whatever size the owner's window has. */
async function shootMain(file, before) {
  const s = await session(MAIN);
  try {
    await s.call("Emulation.setDeviceMetricsOverride", { width: 1200, height: 780, deviceScaleFactor: 2, mobile: false });
    if (before) { await s.run(before); await sleep(500); }
    writeFileSync(path.join(OUT, file), Buffer.from((await s.call("Page.captureScreenshot", { format: "png" })).data, "base64"));
  } finally {
    await s.call("Emulation.clearDeviceMetricsOverride");
    s.close();
  }
}
/** The capsule with a transparent background (it floats over the desktop). */
async function shootCapsule(file) {
  const s = await session(CAP);
  try {
    await s.call("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    writeFileSync(file, Buffer.from((await s.call("Page.captureScreenshot", { format: "png" })).data, "base64"));
  } finally { s.close(); }
}
/** One app's front window by its window id (screencapture -l: that window only, nothing behind it, no shadow).
 *  overlayFile: also the guide overlay's pixels over the same rectangle (its own window, rendered by the app). */
async function shootWindow(target, file, overlayFile) {
  if (target.bundle) osa(`tell application id "${target.bundle}" to activate`);
  let w = null;
  for (let i = 0; i < 12 && !w; i++) {
    const h = new Helper();
    const r = (await h.send({ op: "maskrects", bundles: target.bundle ? [target.bundle] : [], names: target.names ?? [] })).rects ?? [];
    h.close();
    w = r.filter((x) => x.layer === 0 && x.w > 120 && x.h > 80).sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null;
    if (!w) await sleep(250);
  }
  if (!w) throw new Error(`no on-screen window for ${JSON.stringify(target)}`);
  await sleep(300);
  sh("screencapture", ["-x", "-o", `-l${w.id}`, file]);
  if (overlayFile) {
    const s = await session((p) => p.url.includes("#overlay"));
    try {
      await s.call("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
      const shot = await s.call("Page.captureScreenshot", { format: "png", clip: { x: w.x, y: w.y, width: w.w, height: w.h, scale: 2 } });
      writeFileSync(overlayFile, Buffer.from(shot.data, "base64"));
    } finally { s.close(); }
  }
}
/** Capsule above the target window on a soft background: one picture per use case. */
function compose(out, capsule, windowShot, caption, overlay = "") {
  sh("python3", ["-I", path.join(root, "scripts/compose-shot.py"), out, capsule, windowShot, caption, overlay]);
}

// ---- run -----------------------------------------------------------------------------------------------
const desktop = snapshotDesktop();
const front0 = sh("lsappinfo", ["info", "-only", "bundleid", sh("lsappinfo", ["front"])]).match(/"([^"]+)"/)?.[1];
osa('quit app "Azure Live for Codex"');
await sleep(2500);
const silent = path.join(WORK, "silence.wav");
{ const n = 24000 * 4, h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + n * 2, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(n * 2, 40); writeFileSync(silent, Buffer.concat([h, Buffer.alloc(n * 2)])); }
spawn("open", ["-n", APP, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", "--alc-demo", `--alc-e2e-audio=${silent}`], { stdio: "ignore" });
let st;
for (let i = 0; i < 60; i++) { await sleep(500); try { st = await state(); if (st?.codex.status === "ready") break; } catch { /* starting */ } }
const before = st.settings;
const done = [];
const fx = new Fixture();
try {
  // Settings pages, whole and at a fixed size.
  const open = "[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='设置')?.click()";
  const go = (label) => `${open}; await new Promise(r=>setTimeout(r,300)); const b=[...document.querySelectorAll('.settings-nav .nav-item')].find(b=>b.textContent.trim()===${JSON.stringify(label)}); if(!b) throw new Error("no nav ${label}"); b.click();`;
  await shootMain("settings.png", go("Skydive"));
  await shootMain("settings-privacy.png", go("数据与隐私"));
  await ev("[...document.querySelectorAll('.settings-nav .nav-item')].find(b=>b.textContent.trim()==='返回应用')?.click()");
  done.push("settings.png", "settings-privacy.png");

  // Skydive on, background mode.
  await ev(`window.azureLive.saveSettings({ skydiveActMode: "background", skydiveRoute: "auto", skydiveDirectClick: true })`);
  void ev("window.azureLive.skydive('start')");
  await waitFor(async () => { const s = await state(); return s.skydive.directClick === "on" && s.live.status === "connected"; }, 40000);
  await sleep(2000);

  async function useCase(name, setup, say, target, caption) {
    await setup();
    const m = statSync(logFile).size;
    await type(say);
    await waitFor(() => logEvents(m, "skydive.act")[0] || logEvents(m, "skydive.instant")[0], 25000);
    await sleep(1500);
    await shootCapsule(path.join(RAW, `${name}-capsule.png`));
    await shootWindow(target, path.join(RAW, `${name}-window.png`));
    compose(path.join(OUT, `usecase-${name}.png`), path.join(RAW, `${name}-capsule.png`), path.join(RAW, `${name}-window.png`), caption);
    done.push(`usecase-${name}.png`);
  }

  await useCase("calculator", async () => {
    sh("open", ["-a", "Calculator"]); await sleep(800);
    osa('tell application "Calculator" to activate', "delay 0.3", 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53');
    await sleep(500);
  }, "帮我在计算器上算一百二十三乘四十五，再减去六百七十八", { bundle: "com.apple.calculator" }, "“帮我在计算器上算一百二十三乘四十五，再减去六百七十八” — 静默按键，约 3 秒");

  const note = path.join(WORK, "会议.txt");
  await useCase("textedit", async () => {
    writeFileSync(note, "");
    sh("open", ["-a", "TextEdit", note]); await sleep(1500);
    osa('tell application "TextEdit" to activate'); await sleep(400);
  }, "写一句明天上午十点开会", { bundle: "com.apple.TextEdit" }, "“写一句明天上午十点开会” — 静默输入到文档");

  // The test app, in front and on screen, for the rest.
  // A regular app (the helper only acts in regular apps), brought to the front: macOS then shows it even when
  // the owner's current Space is a full-screen app.
  await fx.start();
  const toFront = async () => { const h = new Helper(); await h.send({ op: "axlist", pid: fx.pid }); await h.send({ op: "axact", steps: [], activate: true, pid: fx.pid }); h.close(); await sleep(700); };

  await toFront();
  {
    const m = statSync(logFile).size;
    await type("点发送");
    if (!(await waitFor(async () => (await state()).skydive.confirm, 20000))) throw new Error("no confirmation shown");
    await sleep(800);
    await shootCapsule(path.join(RAW, "confirm-capsule.png"));
    await shootWindow({ names: ["alc-fixture"] }, path.join(RAW, "confirm-window.png"));
    compose(path.join(OUT, "usecase-confirm.png"), path.join(RAW, "confirm-capsule.png"), path.join(RAW, "confirm-window.png"), "“点发送” — 撤不回，先等你说“确认”或点“执行”");
    await ev("window.azureLive.skydive('cancelConfirm')", CAP);
    done.push("usecase-confirm.png");
    void m;
  }

  await ev(`window.azureLive.saveSettings({ skydiveActMode: "guide" })`);
  await toFront();
  {
    const m = statSync(logFile).size;
    await type("在搜索框里输入 freefall 然后点搜索");
    if (!(await waitFor(() => logEvents(m, "skydive.guide")[0]?.marks?.length, 20000))) throw new Error("no guide marks");
    await sleep(900);
    await shootCapsule(path.join(RAW, "guide-capsule.png"));
    await shootWindow({ names: ["alc-fixture"] }, path.join(RAW, "guide-window.png"), path.join(RAW, "guide-overlay.png"));
    compose(path.join(OUT, "usecase-guide.png"), path.join(RAW, "guide-capsule.png"), path.join(RAW, "guide-window.png"), "引导模式：“在搜索框里输入 freefall 然后点搜索” — 只标出位置，不替你操作", path.join(RAW, "guide-overlay.png"));
    done.push("usecase-guide.png");
  }

  await ev(`window.azureLive.saveSettings({ skydiveActMode: "dryRun" })`);
  await toFront();
  {
    const m = statSync(logFile).size;
    await type("把搜索框改成 freefall");
    if (!(await waitFor(() => logEvents(m, "skydive.act.preview")[0], 20000))) throw new Error("no dry-run preview");
    await sleep(900);
    await shootCapsule(path.join(RAW, "dryrun-capsule.png"));
    await shootWindow({ names: ["alc-fixture"] }, path.join(RAW, "dryrun-window.png"));
    compose(path.join(OUT, "usecase-dryrun.png"), path.join(RAW, "dryrun-capsule.png"), path.join(RAW, "dryrun-window.png"), "演练模式：“把搜索框改成 freefall” — 说出会做什么，输入框没变");
    done.push("usecase-dryrun.png");
  }
} finally {
  await ev(`window.azureLive.saveSettings(${JSON.stringify({ skydiveActMode: before.skydiveActMode ?? "background", skydiveRoute: before.skydiveRoute, skydiveDirectClick: before.skydiveDirectClick })})`).catch(() => undefined);
  await ev("window.azureLive.skydive('stop')").catch(() => undefined);
  await sleep(2500);
  osa('quit app "Azure Live for Codex"');
  fx.stop();
  osa('tell application "TextEdit" to close every document saving no');
  await sleep(1500);
  console.log("closed:", desktop.restore().join(", ") || "nothing");
  rmSync(RAW, { recursive: true, force: true });
  rmSync(WORK, { recursive: true, force: true });
  if (front0) osa(`tell application id "${front0}" to activate`);
  console.log("wrote:", done.join(", "));
}
process.exit(0);
