// README demo recordings (GIF) from REAL runs of the installed app: real Azure, test data only.
//   node scripts/readme-demos.mjs [typing] [voice] [share]   → docs/images/demo-*.gif (look at every one before committing)
// --alc-demo hides the resource name; --alc-record lets the capsule show in a screen recording. Voice requests are
// synthesized Chinese speech (macOS `say`) played as the microphone; the recording has no sound.
// The screen region holds only the app's window, the target app's window and the capsule; other apps are hidden
// while recording and shown again after. Everything a scene creates is removed after it.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
import { root, sleep } from "./lib/fixture.mjs";
await deleteTestThreadsOnExit();

const APP = "/Applications/Azure Live for Codex.app";
const PORT = 9339;
const OUT = path.join(root, "docs/images");
const WORK = path.join(os.tmpdir(), `alc-demos-${process.pid}`);
const WAV = path.join(WORK, "mic.wav");
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
mkdirSync(WORK, { recursive: true });
// The Mac stays awake for the whole run: a screen lock mid-recording records the lock screen (it happened).
const awake = spawn("caffeinate", ["-dimsu"], { stdio: "ignore" });
process.on("exit", () => awake.kill());
const sh = (c, a, t = 60000) => execFileSync(c, a, { encoding: "utf8", timeout: t }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch (e) { return `ERR ${e.message.split("\n")[0]}`; } };
const scenes = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const want = (n) => !scenes.length || scenes.includes(n);

// ---- CDP ---------------------------------------------------------------------------------------------------
async function session(match) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(pages.find(match).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const call = (method, params = {}) => new Promise((res) => {
    const my = ++id;
    ws.addEventListener("message", function f(m) { const j = JSON.parse(m.data); if (j.id === my) { ws.removeEventListener("message", f); res(j.result); } });
    ws.send(JSON.stringify({ id: my, method, params }));
  });
  const run = async (body) => {
    const r = await call("Runtime.evaluate", { expression: `(async()=>{ ${body} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result?.value;
  };
  return { call, run, close: () => ws.close() };
}
const MAIN = (p) => p.type === "page" && !p.url.includes("#");
async function ev(expr) { const s = await session(MAIN); try { return await s.run(`return (${expr});`); } finally { s.close(); } }
const state = () => ev("window.azureLive.getState()");
async function waitFor(f, ms = 30000) { for (let t = 0; t < ms; t += 300) { const v = await f().catch(() => null); if (v) return v; await sleep(300); } return null; }
const logSince = (mark, name) => readFileSync(logFile).subarray(mark).toString("utf8").split("\n").filter((l) => l.includes(` ${name} `)).map((l) => JSON.parse(l.slice(l.indexOf("{"))));

/** Type into the composer one character at a time (what a person sees), then Enter. */
async function typeVisibly(text) {
  const s = await session(MAIN);
  try {
    await s.run("document.querySelector('input.type').focus();");
    for (const ch of text) { await s.call("Input.insertText", { text: ch }); await sleep(55); }
    await sleep(400);
    for (const type of ["keyDown", "keyUp"]) await s.call("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  } finally { s.close(); }
}

// ---- the screen --------------------------------------------------------------------------------------------
const SCREEN = osa('tell application "Finder" to get bounds of window of desktop').split(", ").map(Number); // 0,0,W,H
const [SW, SH] = [SCREEN[2], SCREEN[3]];
const TOP = 128; // below the capsule
// The main window's minimum width is 980; top-left, it also covers the desktop widgets there.
const MAIN_RECT = [8, 40, 980, SH - 80];
const TARGET_RECT = [996, TOP, SW - 996 - 8, SH - TOP - 40];
const REGION = [0, 36, SW, SH - 36 - 24];
/** Move and size an app's window: the one named `title`, else its first window that is not minimized. */
function place(proc, [x, y, w, h], title) {
  if (proc === "Azure Live for Codex") {
    // Our main window (not the capsule): the standard window titled like the app; retried while it appears.
    for (let i = 0; i < 20; i++) {
      const r = osa('tell application "System Events" to tell (first process whose name is "Azure Live for Codex")', `set w to (first window whose subrole is "AXStandardWindow")`, `set position of w to {${x}, ${y}}`, `set size of w to {${w}, ${h}}`, 'return (position of w as text) & " " & (size of w as text)', "end tell");
      if (!r.startsWith("ERR")) { console.log("place", proc, r); return; }
      execFileSync("sleep", ["0.5"]);
    }
    console.log("place", proc, "failed");
    return;
  }
  if (["Safari", "TextEdit", "Finder"].includes(proc)) {
    const r = osa(`tell application ${JSON.stringify(proc)} to set bounds of front window to {${x}, ${y}, ${x + w}, ${y + h}}`, `tell application ${JSON.stringify(proc)} to return bounds of front window as text`);
    console.log("place", proc, r);
    if (!r.startsWith("ERR")) return;
  }
  const win = title ? `window ${JSON.stringify(title)}` : '(first window whose value of attribute "AXMinimized" is false)';
  const r = osa(`tell application "System Events" to tell process ${JSON.stringify(proc)}`, `set position of ${win} to {${x}, ${y}}`, `set size of ${win} to {${w}, ${h}}`, `return (position of ${win} as text) & " " & (size of ${win} as text)`, "end tell");
  console.log("place", proc, r);
}
let hidden = [];
function hideOthers(keep) {
  const procs = osa('tell application "System Events" to get name of every process whose background only is false and visible is true').split(", ").filter(Boolean);
  const now = procs.filter((p) => !keep.includes(p));
  for (const p of now) osa(`tell application "System Events" to set visible of process ${JSON.stringify(p)} to false`);
  hidden = [...new Set([...hidden, ...now])];
}
// The target app's other windows (an owner's workbook) are minimized while recording and restored after.
let minimized = [];
function minimizeOthers(proc, keepTitle) {
  const names = osa(`tell application "System Events" to get name of every window of process ${JSON.stringify(proc)}`).split(", ").filter((n) => n && n !== keepTitle && !n.startsWith("ERR"));
  for (const n of names) osa(`tell application "System Events" to set value of attribute "AXMinimized" of window ${JSON.stringify(n)} of process ${JSON.stringify(proc)} to true`);
  minimized = names.map((n) => [proc, n]);
}
function restoreMinimized() { for (const [p, n] of minimized) osa(`tell application "System Events" to set value of attribute "AXMinimized" of window ${JSON.stringify(n)} of process ${JSON.stringify(p)} to false`); minimized = []; }
function showHidden() { for (const p of hidden) osa(`tell application "System Events" to set visible of process ${JSON.stringify(p)} to true`); hidden = []; }

/** Record the region until stop(): SIGINT ends screencapture and writes the file (with -V it discards it). */
function record(file) {
  const p = spawn("screencapture", ["-x", "-v", `-R${REGION.join(",")}`, file], { stdio: "ignore" });
  return { stop: async () => { p.kill("SIGINT"); await new Promise((r) => p.on("exit", r)); } };
}
/** MOV → GIF: `speed`× faster, 7 frames a second, 1000 px wide, its own palette. */
function toGif(mov, gif, speed = 1.5) {
  sh("ffmpeg", ["-y", "-loglevel", "error", "-i", mov, "-vf", `setpts=PTS/${speed},fps=7,scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, gif], 300000);
  return Math.round(statSync(gif).size / 1024);
}

/** Speech for the microphone: `lead` seconds of quiet, the sentence (Tingting), quiet after. 24 kHz mono WAV. */
function speech(text, lead = 2.5) {
  const aiff = path.join(WORK, "s.aiff");
  sh("say", ["-v", "Tingting", "-o", aiff, text]);
  sh("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-t", String(lead), "-i", "anullsrc=r=24000:cl=mono", "-i", aiff, "-f", "lavfi", "-t", "20", "-i", "anullsrc=r=24000:cl=mono",
    "-filter_complex", "[1:a]aresample=24000,aformat=channel_layouts=mono[s];[0:a][s][2:a]concat=n=3:v=0:a=1", "-c:a", "pcm_s16le", WAV]);
}
function silence() { sh("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-t", "4", "-i", "anullsrc=r=24000:cl=mono", "-c:a", "pcm_s16le", WAV]); }

// ---- run ---------------------------------------------------------------------------------------------------
silence();
let before = null;
/** A fresh app (an empty conversation) for each scene. */
async function launch() {
  osa('quit app "Azure Live for Codex"');
  await sleep(3000);
  spawn("open", ["-n", APP, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", "--alc-demo", "--alc-record", `--alc-e2e-audio=${WAV}`], { stdio: "ignore" });
  let st;
  for (let i = 0; i < 80; i++) { await sleep(500); try { st = await state(); if (st?.codex.status === "ready") break; } catch { /* starting */ } }
  before ??= st.settings;
  await ev(`window.azureLive.saveSettings({ skydiveActMode: "background", skydiveRoute: "auto", skydiveDirectClick: true })`);
}
const made = [];

let keepApps = [];
async function skydiveOn() {
  void ev("window.azureLive.skydive('start')");
  await waitFor(async () => { const s = await state(); return s.skydive.active && s.live.status === "connected"; }, 45000);
  await sleep(2500);
  // Starting Skydive can bring a hidden app's window back (the warm-up): hide again, our window in front.
  if (keepApps.length) { hideOthers(keepApps); osa('tell application "Azure Live for Codex" to activate'); await sleep(500); }
}
async function skydiveOff() { await ev("window.azureLive.skydive('stop')").catch(() => undefined); await sleep(2000); }

try {
  /** One recorded scene: arrange the windows, start Skydive (the session plays mic.wav), act, record, GIF. */
  async function scene(name, { app, setup, act, cleanup, speed = 2 }) {
    const title = await setup();
    await launch(); // after setup: the voice scenes' speech is in mic.wav before the app reads it
    keepApps = ["Azure Live for Codex", app];
    hideOthers(keepApps);
    minimizeOthers(app, title);
    place(app, TARGET_RECT, title);
    place("Azure Live for Codex", MAIN_RECT);
    osa('tell application "Azure Live for Codex" to activate');
    await sleep(800);
    // Skydive starts BEFORE the recording: starting it can bring a hidden window back for a moment (a terminal
    // with the owner's workspace names got into a frame), and skydiveOn() hides them again.
    await skydiveOn();
    await sleep(1500); // the target window drawn before the first frame
    const mov = path.join(WORK, `${name}.mov`);
    const rec = record(mov);
    try {
      await sleep(1200);
      await act();
      await sleep(3000);
    } finally {
      await rec.stop();
      await skydiveOff();
      await cleanup().catch((e) => console.log("cleanup", e.message));
      restoreMinimized();
      showHidden();
    }
    made.push(`demo-${name}.gif ${toGif(mov, path.join(OUT, `demo-${name}.gif`), speed)} KB`);
  }
  const untilPlanner = async (m, ms = 90000) => waitFor(async () => logSince(m, "skydive.planner")[0], ms);

  if (want("typing")) {
    // Finder: a demo folder on the Desktop with a few photos and other files; typed request.
    const dir = path.join(os.homedir(), "Desktop", "Skydive 演示");
    await scene("typing", {
      app: "Finder",
      setup: async () => {
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        for (const [f, c] of [["旅行-海边.jpg", "#3a8fd6"], ["旅行-山顶.jpg", "#4caf6e"], ["猫.png", "#e0a13a"]]) sh("magick", ["-size", "640x480", `gradient:${c}-white`, path.join(dir, f)]);
        writeFileSync(path.join(dir, "季度报告.pdf"), "%PDF-1.4\n");
        writeFileSync(path.join(dir, "预算.csv"), "项目,金额\n");
        writeFileSync(path.join(dir, "会议纪要.txt"), "下周一 10:00\n");
        osa(`tell application "Finder" to open (POSIX file ${JSON.stringify(dir)} as alias)`, 'tell application "Finder" to set current view of front window to icon view');
        await sleep(1500);
        return "Skydive 演示";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await typeVisibly("把这个文件夹里的照片放进新建的“照片”文件夹");
        await untilPlanner(m);
      },
      cleanup: async () => { osa(`tell application "Finder" to close (every window whose name is "Skydive 演示" or name is "照片")`); rmSync(dir, { recursive: true, force: true }); },
    });
  }

  if (want("voice")) {
    // TextEdit: an empty document; the request is spoken (synthesized speech as the microphone).
    const doc = path.join(WORK, "会议通知.txt");
    await scene("voice", {
      app: "TextEdit",
      setup: async () => {
        writeFileSync(doc, "");
        speech("在这个文档里写：明天上午十点，在三楼会议室开周会，请带上本周进度。", 9);
        sh("open", ["-a", "TextEdit", doc]);
        await sleep(1800);
        return "会议通知.txt";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await untilPlanner(m, 120000);
      },
      cleanup: async () => {
        osa('tell application "TextEdit" to close (every document whose name is "会议通知.txt") saving no');
        // TextEdit was started for this scene: quit it when nothing else is open in it.
        if (osa('tell application "TextEdit" to count documents') === "0") osa('tell application "TextEdit" to quit');
        silence();
      },
    });
  }

  let site = null;
  if (want("share")) {
    // Safari: a test invoice page; Skydive shares the desktop; the question is spoken.
    const page = path.join(WORK, "invoice.html");
    await scene("share", {
      app: "Safari",
      setup: async () => {
        writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>发票 INV-2026-118</title><style>body{font:18px -apple-system,PingFang SC,sans-serif;margin:48px;color:#18202a}h1{font-size:26px}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #dde3ea;padding:10px;text-align:left}td.n,th.n{text-align:right}tr.t td{font-weight:700;border-top:2px solid #18202a}</style>
<h1>发票 INV-2026-118</h1><p>示例科技有限公司 · 2026-12-20</p>
<table><tr><th>项目</th><th class="n">数量</th><th class="n">单价</th><th class="n">金额</th></tr>
<tr><td>显示器</td><td class="n">2</td><td class="n">¥1,299</td><td class="n">¥2,598</td></tr>
<tr><td>键盘</td><td class="n">3</td><td class="n">¥349</td><td class="n">¥1,047</td></tr>
<tr><td>上门安装</td><td class="n">1</td><td class="n">¥200</td><td class="n">¥200</td></tr>
<tr class="t"><td>合计</td><td></td><td></td><td class="n">¥3,845</td></tr></table>`);
        speech("这张发票的合计是多少？哪一项最贵？", 9);
        site = spawn("python3", ["-I", "-m", "http.server", "8765", "--bind", "127.0.0.1", "--directory", WORK], { stdio: "ignore" });
        await sleep(800);
        sh("open", ["-a", "Safari", "http://127.0.0.1:8765/invoice.html"]);
        await waitFor(async () => /发票/.test(osa('tell application "Safari" to get name of front window')), 15000);
        osa('tell application "Safari" to activate');
        await sleep(1200);
        return "发票 INV-2026-118";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await waitFor(async () => { const t = (await state()).transcript ?? []; return t.some((x) => x.role === "assistant" && /3,?845|3845/.test(x.text)) || logSince(m, "skydive.planner")[0]; }, 60000);
        await sleep(4000);
      },
      cleanup: async () => { osa('tell application "Safari" to close (every window whose name is "发票 INV-2026-118")'); site?.kill(); silence(); },
    });
  }
} finally {
  restoreMinimized();
  showHidden();
  if (before) await ev(`window.azureLive.saveSettings(${JSON.stringify({ skydiveActMode: before.skydiveActMode ?? "background", skydiveRoute: before.skydiveRoute, skydiveDirectClick: before.skydiveDirectClick })})`).catch(() => undefined);
  await skydiveOff();
  osa('quit app "Azure Live for Codex"');
  if (!process.argv.includes("--keep-raw")) rmSync(WORK, { recursive: true, force: true });
  console.log("wrote:", made.join(", ") || "nothing");
}
process.exit(0);
