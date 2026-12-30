// README demo recordings (GIF) from REAL runs of the installed app: real Azure, test data only.
//   node scripts/readme-demos.mjs [excel] [typing] [voice] [share]   → docs/images/demo-*.gif (look at every one before committing)
// excel (the README's top picture): Excel full screen, nothing of the desktop, the capsule floating on it as it is.
// --alc-demo hides the resource name; --alc-record lets the capsule show in a screen recording. English UI and English
// requests: one set for both READMEs (owner, 2026-12-30). Voice requests are synthesized English speech (macOS `say`)
// played as the microphone; the recording has no sound.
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
// Every CDP step has a time limit: a call the app never answers stopped a run for 15 minutes (2026-12-30).
const limit = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`CDP: no answer to ${what} in ${ms} ms`)), ms))]);
async function session(match) {
  const pages = await limit(fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()), 5000, "json/list");
  const ws = new WebSocket(pages.find(match).webSocketDebuggerUrl);
  await limit(new Promise((r) => ws.addEventListener("open", r, { once: true })), 5000, "open");
  let id = 0;
  const call = (method, params = {}) => limit(new Promise((res) => {
    const my = ++id;
    ws.addEventListener("message", function f(m) { const j = JSON.parse(m.data); if (j.id === my) { ws.removeEventListener("message", f); res(j.result); } });
    ws.send(JSON.stringify({ id: my, method, params }));
  }), 20000, method);
  const run = async (body) => {
    const r = await call("Runtime.evaluate", { expression: `(async()=>{ ${body} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result?.value;
  };
  return { call, run, close: () => ws.close() };
}
const MAIN = (p) => p.type === "page" && !p.url.includes("#");
const CAP = (p) => p.url.includes("#capsule");
async function ev(expr, m = MAIN) { const s = await session(m); try { return await s.run(`return (${expr});`); } finally { s.close(); } }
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
// The Dock stays out of the picture: the windows end above it.
const DOCK_H = (() => { const v = osa('tell application "System Events" to tell process "Dock" to get size of list 1').split(", ").map(Number); return v.length === 2 && v[1] > 0 && v[1] < 200 ? v[1] : 0; })();
let BOTTOM = SH - DOCK_H - 8; // and inside the work area the app keeps its window in (read once it runs)
// Below the capsule (top-centre, y 44, 149 high with its preview folded, 2026-12-30); checked once SkyLive runs.
let TOP = 205;
// The main window's minimum width is 980; top-left, it also covers the desktop widgets there.
const mainRect = () => [8, TOP, 980, BOTTOM - TOP];
const targetRect = () => [996, TOP, SW - 996 - 8, BOTTOM - TOP];
let REGION = [0, 36, SW, BOTTOM + 4 - 36];
let CAP_RECT = null; // the capsule on screen, in points
/** ffmpeg boxes (in the recording's pixels) over everything in the region that is not the capsule or the two
 *  windows: the desktop's own files and widgets around them never get into a recording. */
function maskBoxes() {
  const k = `iw/${REGION[2]}`, oy = REGION[1];
  const box = (x, y, w, h) => (w > 0 && h > 0 ? `drawbox=x=${x}*${k}:y=${y - oy}*${k}:w=${w}*${k}:h=${h}*${k}:color=0xE4EAF2:t=fill` : null);
  const c = CAP_RECT ?? { x: 0, y: oy, w: 0, h: 0 };
  return [
    box(0, oy, c.x, TOP - oy), box(c.x + c.w, oy, SW - c.x - c.w, TOP - oy), // beside the capsule
    box(c.x, c.y + c.h, c.w, TOP - c.y - c.h), // under it, above the windows
    box(0, TOP, 8, BOTTOM - TOP), box(988, TOP, 8, BOTTOM - TOP), box(SW - 8, TOP, 8, BOTTOM - TOP), // the gaps
    box(0, BOTTOM, SW, REGION[1] + REGION[3] - BOTTOM),
  ].filter(Boolean).join(",");
}
/** Move and size an app's window: the one named `title`, else its first window that is not minimized. */
function place(proc, [x, y, w, h], title) {
  if (proc === "Azure Live for Codex") {
    // Our main window (not the capsule): the standard window titled like the app; retried while it appears.
    for (let i = 0; i < 20; i++) {
      // With SkyLive on, the capsule is a standard window too (it was moved by mistake, 2026-12-30): the main
      // window is the wide one (its minimum width is 980; the capsule is 600).
      const r = osa('tell application "System Events" to tell (first process whose name is "Azure Live for Codex")', 'set w to missing value', 'repeat with c in (every window whose subrole is "AXStandardWindow")', 'if item 1 of (size of c as list) > 900 then set w to c', 'end repeat', 'if w is missing value then error "no main window"', `set size of w to {${w}, ${h}}`, `set position of w to {${x}, ${y}}`, 'return (position of w as text) & " " & (size of w as text)', "end tell");
      // Size first: a taller window moved down first hangs below the work area and the app moves it up.
      // The app can still move its own window just after launch (880 high once, y 167 once): placed again
      // until it holds, a second after.
      execFileSync("sleep", ["1"]);
      const now = osa('tell application "System Events" to tell (first process whose name is "Azure Live for Codex")', 'repeat with c in (every window whose subrole is "AXStandardWindow")', 'if item 1 of (size of c as list) > 900 then return (position of c as text) & " " & (size of c as text)', 'end repeat', 'end tell');
      // AppleScript joins a list with no separator: "8205 980841".
      if (!r.startsWith("ERR") && now === `${x}${y} ${w}${h}`) { console.log("place", proc, now); return; }
      if (!r.startsWith("ERR")) console.log("place", proc, "moved to", now, "— again");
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
  // The exit is watched from the start (an exit before stop() was missed and the run waited forever, 2026-12-30),
  // and stop() gives up after 15 s.
  const exited = new Promise((r) => p.once("exit", r));
  return { stop: async () => { if (p.exitCode === null && p.signalCode === null) p.kill("SIGINT"); await Promise.race([exited, sleep(15000)]); } };
}
/** Record the whole screen with ffmpeg, no pointer. `screencapture -v` stopped by itself 15 s into the full-screen
 *  Excel scene, right as SkyLive began acting (2026-12-30); ffmpeg is stopped with "q" on its stdin. */
function recordScreen(file) {
  const list = (() => { try { execFileSync("ffmpeg", ["-hide_banner", "-f", "avfoundation", "-list_devices", "true", "-i", ""], { encoding: "utf8", stdio: "pipe" }); return ""; } catch (e) { return String(e.stderr ?? ""); } })();
  const dev = list.match(/\[(\d+)\] Capture screen 0/)?.[1] ?? "1";
  const p = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "avfoundation", "-capture_cursor", "0", "-framerate", "30", "-pixel_format", "nv12", "-i", `${dev}:none`, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", file], { stdio: ["pipe", "ignore", "inherit"] });
  const exited = new Promise((r) => p.once("exit", r));
  return { stop: async () => { if (p.exitCode === null && p.signalCode === null) { p.stdin.write("q"); p.stdin.end(); } await Promise.race([exited, sleep(15000)]); } };
}
/** MOV → GIF: `speed`× faster, 7 frames a second, 1000 px wide, its own palette. */
function toGif(mov, gif, speed = 1.5, masks = true) {
  sh("ffmpeg", ["-y", "-loglevel", "error", "-i", mov, "-vf", `${masks ? `${maskBoxes()},` : ""}setpts=PTS/${speed},fps=7,scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, gif], 300000);
  return Math.round(statSync(gif).size / 1024);
}

/** Speech for the microphone: `lead` seconds of quiet, the sentence (Samantha), quiet after. 24 kHz mono WAV. */
function speech(text, lead = 2.5) {
  const aiff = path.join(WORK, "s.aiff");
  sh("say", ["-v", "Samantha", "-o", aiff, text]);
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
  spawn("open", ["-n", APP, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=en", "--alc-demo", "--alc-record", `--alc-e2e-audio=${WAV}`], { stdio: "ignore" });
  let st;
  for (let i = 0; i < 80; i++) { await sleep(500); try { st = await state(); if (st?.codex.status === "ready") break; } catch { /* starting */ } }
  before ??= st.settings;
  // The app moves its window back inside the display's work area (above the Dock): the windows end there.
  const work = await ev("({ top: screen.availTop, h: screen.availHeight })").catch(() => null);
  if (work && work.top + work.h - 4 < BOTTOM) { BOTTOM = work.top + work.h - 4; REGION = [0, 36, SW, BOTTOM + 4 - 36]; console.log("work area ends at", work.top + work.h); }
  await ev(`window.azureLive.saveSettings({ skydiveActMode: "background", skydiveRoute: "auto", skydiveDirectClick: true })`);
}
const made = [];

let keepApps = [];
async function skydiveOn() {
  void ev("window.azureLive.skydive('start')");
  await waitFor(async () => { const s = await state(); return s.skydive.active && s.live.status === "connected"; }, 45000);
  await sleep(2500);
  // Starting SkyLive can bring a hidden app's window back (the warm-up): hide again, our window in front.
  if (keepApps.length) { hideOthers(keepApps); osa('tell application "Azure Live for Codex" to activate'); await sleep(500); }
  // The capsule's picture preview (a small copy of the whole screen) is folded; it is opened again at the end.
  if (await ev("(()=>{ if(!document.querySelector('.cap-preview img')) return false; document.querySelector('.cap-preview-head button.link').click(); return true; })()", CAP).catch(() => false)) previewFolded = true;
  await sleep(700);
  CAP_RECT = await ev("(()=>{ const r=document.querySelector('.capsule-root').getBoundingClientRect(); return { x: Math.round(screenX + r.x), y: Math.round(screenY + r.y), w: Math.round(r.width), h: Math.round(r.height) }; })()", CAP).catch(() => null);
  const top = CAP_RECT ? CAP_RECT.y + CAP_RECT.h + 12 : 200;
  if (top !== TOP) { TOP = top; place(sceneApp, targetRect(), sceneTitle); place("Azure Live for Codex", mainRect()); osa('tell application "Azure Live for Codex" to activate'); await sleep(800); }
  console.log("capsule", JSON.stringify(CAP_RECT), "windows from y", TOP, "to", BOTTOM);
}
let previewFolded = false, sceneApp = null, sceneTitle = null;
async function skydiveOff() { await ev("window.azureLive.skydive('stop')").catch(() => undefined); await sleep(2000); }

try {
  /** One recorded scene: arrange the windows, start SkyLive (the session plays mic.wav), act, record, GIF. */
  async function scene(name, { app, setup, act, cleanup, speed = 2 }) {
    const title = await setup();
    await launch(); // after setup: the voice scenes' speech is in mic.wav before the app reads it
    keepApps = ["Azure Live for Codex", app];
    sceneApp = app; sceneTitle = title;
    hideOthers(keepApps);
    minimizeOthers(app, title);
    place(app, targetRect(), title);
    place("Azure Live for Codex", mainRect());
    osa('tell application "Azure Live for Codex" to activate');
    await sleep(800);
    // SkyLive starts BEFORE the recording: starting it can bring a hidden window back for a moment (a terminal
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
  // Done: the planner's outcome, or a one-go step (gpt-realtime / a direct click) timed in skydive.timing.
  const untilPlanner = async (m, ms = 90000) => { const r = await waitFor(async () => logSince(m, "skydive.planner")[0] || logSince(m, "skydive.timing")[0], ms); if (r) await sleep(5000); return r; };

  if (want("excel")) {
    // Excel full screen (its own space: no desktop, no other window), a new blank workbook at 200 %; the request is
    // spoken. The capsule is filmed exactly as the app shows it (owner, 2026-12-30: never restyled for a recording);
    // only its preview is folded, with its own Hide button, and opened again after.
    const X = (s) => osa(`tell application "Microsoft Excel" to ${s}`);
    const excelWasRunning = osa('application "Microsoft Excel" is running') === "true";
    let book = null, full = false;
    speech("In A1 type Customer, B1 Amount, A2 Alice, B2 300, A3 Bob, B3 120, and put the sum in B4.", 14);
    await launch();
    try {
      sh("open", ["-a", "Microsoft Excel"]);
      await waitFor(async () => osa('application "Microsoft Excel" is running') === "true", 20000);
      await sleep(3000);
      if (!excelWasRunning) { X("close every workbook saving no"); await sleep(800); }
      const had = X("get name of every workbook").split(", ").filter(Boolean);
      X("make new workbook");
      await sleep(1500);
      book = X("get name of every workbook").split(", ").find((n) => n && !had.includes(n)) ?? null;
      if (!book) throw new Error("no new workbook");
      minimizeOthers("Microsoft Excel", book);
      X("activate");
      await sleep(800);
      osa(`tell application "System Events" to tell process "Microsoft Excel" to set value of attribute "AXFullScreen" of window ${JSON.stringify(book)} to true`);
      full = true;
      await sleep(2500); // the full-screen animation
      X("set zoom of active window to 200");
      await sleep(800);
      void ev("window.azureLive.skydive('start')");
      await waitFor(async () => { const s = await state(); return s.skydive.active && s.live.status === "connected"; }, 45000);
      await sleep(2500);
      if (await ev("(()=>{ if(!document.querySelector('.cap-preview img')) return false; document.querySelector('.cap-preview-head button.link').click(); return true; })()", CAP).catch(() => false)) previewFolded = true;
      X("activate");
      await sleep(1500);
      const mov = path.join(WORK, "excel.mp4");
      const rec = recordScreen(mov);
      try {
        await sleep(1000);
        // Done: the app's "Done: …" line in the conversation (a log line from before the request ended it early).
        await waitFor(async () => (await state()).transcript.some((t) => t.role === "system" && /^Done: /.test(t.text)), 150000);
        await waitFor(async () => (await state()).skydive.phase !== "acting", 15000);
        await sleep(4000);
      } finally {
        await rec.stop();
        await skydiveOff();
        silence();
      }
      made.push(`demo-excel.gif ${toGif(mov, path.join(OUT, "demo-excel.gif"), 2, false)} KB`);
    } finally {
      // A dialog the planner opened (Go To, once) blocks closing the workbook and quitting: cancelled first.
      osa('tell application "System Events" to tell process "Microsoft Excel" to repeat with d in (every window whose subrole is "AXDialog")', 'if exists button "Cancel" of d then click button "Cancel" of d', 'end repeat');
      if (full && osa(`tell application "System Events" to tell process "Microsoft Excel" to get value of attribute "AXFullScreen" of window ${JSON.stringify(book)}`) === "true") { osa(`tell application "System Events" to tell process "Microsoft Excel" to set value of attribute "AXFullScreen" of window ${JSON.stringify(book)} to false`); await sleep(2500); }
      if (book) X(`close workbook ${JSON.stringify(book)} saving no`);
      restoreMinimized();
      if (!excelWasRunning) X("quit saving no");
    }
  }

  let finderSidebarHidden = false;
  if (want("typing")) {
    // Finder: a demo folder on the Desktop with a few photos and other files; typed request.
    const dir = path.join(os.homedir(), "Desktop", "SkyLive demo");
    await scene("typing", {
      app: "Finder",
      setup: async () => {
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        for (const [f, c] of [["Trip - beach.jpg", "#3a8fd6"], ["Trip - summit.jpg", "#4caf6e"], ["Cat.png", "#e0a13a"]]) sh("magick", ["-size", "640x480", `gradient:${c}-white`, path.join(dir, f)]);
        writeFileSync(path.join(dir, "Quarterly report.pdf"), "%PDF-1.4\n");
        writeFileSync(path.join(dir, "Budget.csv"), "Item,Amount\n");
        writeFileSync(path.join(dir, "Meeting notes.txt"), "Next Monday 10:00\n");
        osa(`tell application "Finder" to open (POSIX file ${JSON.stringify(dir)} as alias)`, 'tell application "Finder" to set current view of front window to icon view');
        await sleep(1500);
        // The sidebar lists the owner's favourites (the home folder's name) and tags: hidden in this window, shown
        // again before it closes (Finder keeps the last choice for new windows).
        osa('tell application "Finder" to activate');
        if (osa('tell application "System Events" to tell process "Finder" to exists menu item "Hide Sidebar" of menu "View" of menu bar 1') === "true") {
          osa('tell application "System Events" to tell process "Finder" to click menu item "Hide Sidebar" of menu "View" of menu bar 1');
          finderSidebarHidden = true;
          await sleep(500);
        }
        return "SkyLive demo";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await typeVisibly("Put the photos in this folder into a new folder called Photos");
        await untilPlanner(m);
      },
      cleanup: async () => {
        if (finderSidebarHidden) {
          osa('tell application "Finder" to activate', 'tell application "Finder" to set index of (first window whose name is "SkyLive demo") to 1');
          osa('tell application "System Events" to tell process "Finder" to click menu item "Show Sidebar" of menu "View" of menu bar 1');
          finderSidebarHidden = false;
          await sleep(400);
        }
        // Finder does not take "close every window whose name is": each window by its name.
        for (const w of ["SkyLive demo", "Photos"]) osa(`tell application "Finder" to if exists window ${JSON.stringify(w)} then close window ${JSON.stringify(w)}`);
        rmSync(dir, { recursive: true, force: true });
      },
    });
  }

  if (want("voice")) {
    // TextEdit: an empty document; the request is spoken (synthesized speech as the microphone).
    const doc = path.join(WORK, "Meeting notice.txt");
    await scene("voice", {
      app: "TextEdit",
      setup: async () => {
        writeFileSync(doc, "");
        speech("In this document, write: Weekly meeting tomorrow at 10 a.m. in the third-floor meeting room. Please bring this week's progress.", 9);
        sh("open", ["-a", "TextEdit", doc]);
        await sleep(1800);
        return "Meeting notice.txt";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await untilPlanner(m, 120000);
      },
      cleanup: async () => {
        osa('tell application "TextEdit" to close (every document whose name is "Meeting notice.txt") saving no');
        // TextEdit was started for this scene: quit it when nothing else is open in it.
        if (osa('tell application "TextEdit" to count documents') === "0") osa('tell application "TextEdit" to quit');
        silence();
      },
    });
  }

  let site = null;
  let sidebarsHidden = [];
  let safariWasRunning = true;
  if (want("share")) {
    // Safari: a test invoice page; SkyLive shares the desktop; the question is spoken.
    const page = path.join(WORK, "invoice.html");
    await scene("share", {
      app: "Safari",
      setup: async () => {
        writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Invoice INV-2026-118</title><style>body{font:26px -apple-system,sans-serif;margin:40px;color:#18202a}h1{font-size:34px}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #dde3ea;padding:10px;text-align:left}td.n,th.n{text-align:right}tr.t td{font-weight:700;border-top:2px solid #18202a}</style>
<h1>Invoice INV-2026-118</h1><p>Example Tech Ltd. · 2026-12-20</p>
<table><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Amount</th></tr>
<tr><td>Monitor</td><td class="n">2</td><td class="n">$1,299</td><td class="n">$2,598</td></tr>
<tr><td>Keyboard</td><td class="n">3</td><td class="n">$349</td><td class="n">$1,047</td></tr>
<tr><td>On-site installation</td><td class="n">1</td><td class="n">$200</td><td class="n">$200</td></tr>
<tr class="t"><td>Total</td><td></td><td></td><td class="n">$3,845</td></tr></table>`);
        speech("What is the total on this invoice, and which item costs the most?", 9);
        safariWasRunning = osa('application "Safari" is running') === "true";
        site = spawn("python3", ["-I", "-m", "http.server", "8765", "--bind", "127.0.0.1", "--directory", WORK], { stdio: "ignore" });
        await sleep(800);
        sh("open", ["-a", "Safari", "http://127.0.0.1:8765/invoice.html"]);
        await waitFor(async () => /Invoice/.test(osa('tell application "Safari" to get name of front window')), 15000);
        osa('tell application "Safari" to activate');
        await sleep(800);
        // The sidebar shows the owner's own bookmarks (they got into a recording, 2026-12-29): hide it while
        // recording, and show it again after only if it was showing.
        for (const which of ["Bookmarks Sidebar", "Sidebar"]) {
          if (osa(`tell application "System Events" to tell process "Safari" to exists menu item "Hide ${which}" of menu "View" of menu bar 1`) !== "true") continue;
          osa(`tell application "System Events" to tell process "Safari" to click menu item "Hide ${which}" of menu "View" of menu bar 1`);
          sidebarsHidden.push(which);
          await sleep(400);
        }
        await sleep(1000);
        return "Invoice INV-2026-118";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await waitFor(async () => { const t = (await state()).transcript ?? []; return t.some((x) => x.role === "assistant" && /3,?845|3845/.test(x.text)) || logSince(m, "skydive.planner")[0]; }, 60000);
        await sleep(4000);
      },
      cleanup: async () => {
        if (sidebarsHidden.length) osa('tell application "Safari" to activate');
        for (const which of sidebarsHidden.reverse()) osa(`tell application "System Events" to tell process "Safari" to click menu item "Show ${which}" of menu "View" of menu bar 1`);
        sidebarsHidden = [];
        osa('tell application "Safari" to close (every window whose name is "Invoice INV-2026-118")'); site?.kill(); silence();
        if (!safariWasRunning) osa('tell application "Safari" to quit');
      },
    });
  }
} finally {
  restoreMinimized();
  showHidden();
  // The preview's fold is kept in localStorage, shared by the capsule and the main window (one origin).
  if (previewFolded) await ev("localStorage.setItem('capPreview', '1')").catch(() => undefined);
  if (before) await ev(`window.azureLive.saveSettings(${JSON.stringify({ skydiveActMode: before.skydiveActMode ?? "background", skydiveRoute: before.skydiveRoute, skydiveDirectClick: before.skydiveDirectClick })})`).catch(() => undefined);
  await skydiveOff();
  osa('quit app "Azure Live for Codex"');
  if (!process.argv.includes("--keep-raw")) rmSync(WORK, { recursive: true, force: true });
  console.log("wrote:", made.join(", ") || "nothing");
}
process.exit(0);
