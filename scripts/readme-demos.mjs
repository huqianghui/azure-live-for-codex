// README demo recordings (GIF) from REAL runs of the installed app: real Azure, test data only.
//   node scripts/readme-demos.mjs [excel] [voice] [share] [typing]   → docs/images/demo-*.gif (look at every one before committing)
// How they are filmed (owner, 2026-12-30): nothing of the desktop, and the capsule exactly as the app shows it (its
// preview folded with its own Hide), floating on the work.
//   excel, voice, share: the target app full screen (its own space); the Azure Live window is not in the picture.
//   typing: the one that shows the app itself: its window and Finder side by side, filling the screen below the
//   menu bar, the request typed into its input box.
// --alc-demo hides the resource name; --alc-record lets the capsule show in a screen recording. English UI and English
// requests: one set for both READMEs. Voice requests are synthesized English speech (macOS `say`) played as the
// microphone; the recording has no sound. Everything a scene creates is removed after it.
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
// The work area (below the menu bar, above the Dock), read from the app once it runs.
let WTOP = 37, BOTTOM = SH;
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

/** Record the whole screen with ffmpeg, no pointer. `screencapture -v` stopped by itself 15 s into the full-screen
 *  Excel scene, right as SkyLive began acting (2026-12-30); ffmpeg is stopped with "q" on its stdin. */
function recordScreen(file) {
  const list = (() => { try { execFileSync("ffmpeg", ["-hide_banner", "-f", "avfoundation", "-list_devices", "true", "-i", ""], { encoding: "utf8", stdio: "pipe" }); return ""; } catch (e) { return String(e.stderr ?? ""); } })();
  const dev = list.match(/\[(\d+)\] Capture screen 0/)?.[1] ?? "1";
  const p = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "avfoundation", "-capture_cursor", "0", "-framerate", "30", "-pixel_format", "nv12", "-i", `${dev}:none`, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", file], { stdio: ["pipe", "ignore", "inherit"] });
  const exited = new Promise((r) => p.once("exit", r));
  return { stop: async () => { if (p.exitCode === null && p.signalCode === null) { p.stdin.write("q"); p.stdin.end(); } await Promise.race([exited, sleep(15000)]); } };
}
/** Screen video → GIF: `speed`× faster, 7 frames a second, 1000 px wide, its own palette; `crop` = [y, h] in points. */
function toGif(mov, gif, speed = 2, crop = null) {
  const c = crop ? `crop=iw:${crop[1]}*iw/${SW}:0:${crop[0]}*iw/${SW},` : "";
  sh("ffmpeg", ["-y", "-loglevel", "error", "-i", mov, "-vf", `${c}setpts=PTS/${speed},fps=7,scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, gif], 300000);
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
  const work = await ev("({ top: screen.availTop, h: screen.availHeight })").catch(() => null);
  if (work) { WTOP = work.top; BOTTOM = work.top + work.h; }
  await ev(`window.azureLive.saveSettings({ skydiveActMode: "background", skydiveRoute: "auto", skydiveDirectClick: true })`);
}
const made = [];

let previewFolded = false;
/** SkyLive on, connected; the capsule's preview folded with its own Hide (opened again at the end). */
async function skydiveOn() {
  void ev("window.azureLive.skydive('start')");
  if (!(await waitFor(async () => { const s = await state(); return s.skydive.active && s.live.status === "connected"; }, 45000))) throw new Error("SkyLive did not start");
  await sleep(2500);
  if (await ev("(()=>{ if(!document.querySelector('.cap-preview img')) return false; document.querySelector('.cap-preview-head button.link').click(); return true; })()", CAP).catch(() => false)) previewFolded = true;
  await sleep(700);
}
async function skydiveOff() { await ev("window.azureLive.skydive('stop')").catch(() => undefined); await sleep(2000); }
/** Done: the app's "Done: …" line in the conversation, then out of acting. */
async function untilDone(ms = 150000) {
  const ok = await waitFor(async () => (await state()).transcript.some((t) => t.role === "system" && /^Done: /.test(t.text)), ms);
  await waitFor(async () => (await state()).skydive.phase !== "acting", 15000);
  return ok;
}
const ax = (proc, win, attr) => `attribute ${JSON.stringify(attr)} of window ${JSON.stringify(win)} of process ${JSON.stringify(proc)}`;
/** Cancel any dialog a step left open (Excel's Go To, once): it blocks closing the window and quitting. */
function cancelDialogs(proc) {
  osa(`tell application "System Events" to tell process ${JSON.stringify(proc)} to repeat with d in (every window whose subrole is "AXDialog")`, 'if exists button "Cancel" of d then click button "Cancel" of d', "end repeat");
}

/** A full-screen scene: setup() opens the target window (its title returned) and prepares the speech; the app
 *  starts, the window goes full screen, SkyLive starts, the whole screen is recorded while act() runs. */
async function fullScene(name, { app, setup, ready, act, cleanup, speed = 2 }) {
  let title = null, full = false;
  try {
    title = await setup();
    await launch();
    minimizeOthers(app, title);
    osa(`tell application ${JSON.stringify(app)} to activate`);
    await sleep(800);
    osa(`tell application "System Events" to set value of ${ax(app, title, "AXFullScreen")} to true`);
    full = true;
    await sleep(2500); // the full-screen animation
    await ready?.();
    await skydiveOn();
    osa(`tell application ${JSON.stringify(app)} to activate`);
    await sleep(1500);
    const mov = path.join(WORK, `${name}.mp4`);
    const rec = recordScreen(mov);
    const mark = statSync(logFile).size;
    try { await sleep(1000); await act(); await sleep(4000); } finally { await rec.stop(); await skydiveOff(); silence(); }
    // Another app in front while recording (the owner's terminal got into a TextEdit take, 2026-12-30): the take is
    // thrown away, never turned into a GIF.
    const other = logSince(mark, "skydive.target").find((t) => t.app && t.app !== app && t.via === "frontmost");
    if (other) { console.log(`${name}: ${other.app} came in front while recording — no GIF`); return; }
    made.push(`demo-${name}.gif ${toGif(mov, path.join(OUT, `demo-${name}.gif`), speed)} KB`);
  } finally {
    cancelDialogs(app);
    if (full && osa(`tell application "System Events" to get value of ${ax(app, title, "AXFullScreen")}`) === "true") {
      osa(`tell application "System Events" to set value of ${ax(app, title, "AXFullScreen")} to false`);
      await sleep(2500);
    }
    await cleanup().catch((e) => console.log("cleanup", e.message));
    restoreMinimized();
  }
}

try {
  if (want("excel")) {
    // A new blank workbook at 200 %; the request is spoken.
    const X = (s) => osa(`tell application "Microsoft Excel" to ${s}`);
    const excelWasRunning = osa('application "Microsoft Excel" is running') === "true";
    let book = null;
    await fullScene("excel", {
      app: "Microsoft Excel",
      setup: async () => {
        speech("In A1 type Customer, B1 Amount, A2 Alice, B2 300, A3 Bob, B3 120, and put the sum in B4.", 14);
        sh("open", ["-a", "Microsoft Excel"]);
        await waitFor(async () => osa('application "Microsoft Excel" is running') === "true", 20000);
        await sleep(3000);
        // Started for this run: the blank workbook Excel opens at launch is closed, so ours is its only window.
        if (!excelWasRunning) { X("close every workbook saving no"); await sleep(800); }
        const had = X("get name of every workbook").split(", ").filter(Boolean);
        X("make new workbook");
        await sleep(1500);
        book = X("get name of every workbook").split(", ").find((n) => n && !had.includes(n)) ?? null;
        if (!book) throw new Error("no new workbook");
        return book;
      },
      ready: async () => { X("set zoom of active window to 200"); await sleep(800); },
      act: () => untilDone(),
      cleanup: async () => {
        if (book) X(`close workbook ${JSON.stringify(book)} saving no`);
        if (!excelWasRunning) X("quit saving no");
      },
    });
  }

  if (want("voice")) {
    // TextEdit: an empty document, zoomed in; the request is spoken.
    // Rich text with a large font: readable at GIF size (View > Zoom In on a plain-text document, tried once, left
    // the full-screen document with one element and nothing typed showed).
    const doc = path.join(WORK, "Meeting notice.rtf");
    const teWasRunning = osa('application "TextEdit" is running') === "true";
    await fullScene("voice", {
      app: "TextEdit",
      setup: async () => {
        // Empty large paragraphs first: what is typed after them is large and starts below the capsule (an empty
        // document took TextEdit's default size, and the first line ran under the capsule).
        writeFileSync(doc, "{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fswiss Helvetica;}}\\f0\\fs80 \\par\\par\\par\\par }");
        speech("In this document, write: Weekly meeting tomorrow at 10 a.m. in the third-floor meeting room. Please bring this week's progress.", 14);
        sh("open", ["-a", "TextEdit", doc]);
        await sleep(1800);
        return "Meeting notice.rtf";
      },
      ready: async () => { osa('tell application "System Events" to tell process "TextEdit" to key code 125 using command down'); await sleep(500); },
      act: () => untilDone(),
      cleanup: async () => {
        osa('tell application "TextEdit" to close (every document whose name is "Meeting notice.rtf") saving no');
        if (!teWasRunning && osa('tell application "TextEdit" to count documents') === "0") osa('tell application "TextEdit" to quit');
      },
    });
  }

  if (want("share")) {
    // Safari: a test invoice page; SkyLive shares the desktop; the question is spoken.
    const page = path.join(WORK, "invoice.html");
    let site = null, sidebarsHidden = [];
    const safariWasRunning = osa('application "Safari" is running') === "true";
    await fullScene("share", {
      app: "Safari",
      setup: async () => {
        writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Invoice INV-2026-118</title><style>body{font:30px -apple-system,sans-serif;max-width:1150px;margin:190px auto 60px;color:#18202a}h1{font-size:40px}table{border-collapse:collapse;width:100%;margin-top:20px}td,th{border-bottom:1px solid #dde3ea;padding:12px;text-align:left}td.n,th.n{text-align:right}tr.t td{font-weight:700;border-top:2px solid #18202a}</style>
<h1>Invoice INV-2026-118</h1><p>Example Tech Ltd. · 2026-12-20</p>
<table><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Amount</th></tr>
<tr><td>Monitor</td><td class="n">2</td><td class="n">$1,299</td><td class="n">$2,598</td></tr>
<tr><td>Keyboard</td><td class="n">3</td><td class="n">$349</td><td class="n">$1,047</td></tr>
<tr><td>On-site installation</td><td class="n">1</td><td class="n">$200</td><td class="n">$200</td></tr>
<tr class="t"><td>Total</td><td></td><td></td><td class="n">$3,845</td></tr></table>`);
        speech("What is the total on this invoice, and which item costs the most?", 14);
        site = spawn("python3", ["-I", "-m", "http.server", "8765", "--bind", "127.0.0.1", "--directory", WORK], { stdio: "ignore" });
        await sleep(800);
        sh("open", ["-a", "Safari", "http://127.0.0.1:8765/invoice.html"]);
        await waitFor(async () => /Invoice/.test(osa('tell application "Safari" to get name of front window')), 15000);
        osa('tell application "Safari" to activate');
        await sleep(800);
        // The sidebar shows the owner's own bookmarks: hidden while recording, shown again after only if it was.
        for (const which of ["Bookmarks Sidebar", "Sidebar"]) {
          if (osa(`tell application "System Events" to tell process "Safari" to exists menu item "Hide ${which}" of menu "View" of menu bar 1`) !== "true") continue;
          osa(`tell application "System Events" to tell process "Safari" to click menu item "Hide ${which}" of menu "View" of menu bar 1`);
          sidebarsHidden.push(which);
          await sleep(400);
        }
        return "Invoice INV-2026-118";
      },
      act: async () => {
        const m = statSync(logFile).size;
        await waitFor(async () => { const t = (await state()).transcript ?? []; return t.some((x) => x.role === "assistant" && /3,?845|three thousand eight hundred/i.test(x.text)) || logSince(m, "skydive.planner")[0]; }, 60000);
        await sleep(3000);
      },
      cleanup: async () => {
        if (sidebarsHidden.length) osa('tell application "Safari" to activate');
        for (const which of sidebarsHidden.reverse()) osa(`tell application "System Events" to tell process "Safari" to click menu item "Show ${which}" of menu "View" of menu bar 1`);
        osa('tell application "Safari" to close (every window whose name is "Invoice INV-2026-118")');
        site?.kill();
        if (!safariWasRunning) osa('tell application "Safari" to quit');
      },
    });
  }

  if (want("typing")) {
    // The one that shows the app: its window (left) and Finder (right) filling the screen below the menu bar, the
    // capsule floating on them; other apps hidden while recording. A demo folder on the Desktop; typed request.
    const dir = path.join(os.homedir(), "Desktop", "SkyLive demo");
    let finderSidebarHidden = false;
    try {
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
      await launch();
      const keep = ["Azure Live for Codex", "Finder"];
      hideOthers(keep);
      minimizeOthers("Finder", "SkyLive demo");
      const h = BOTTOM - WTOP;
      place("Finder", [980, WTOP, SW - 980, h], "SkyLive demo");
      place("Azure Live for Codex", [0, WTOP, 980, h]);
      osa('tell application "Azure Live for Codex" to activate');
      await sleep(800);
      await skydiveOn();
      // Starting SkyLive can bring a hidden app's window back: hidden again, our window in front.
      hideOthers(keep);
      osa('tell application "Azure Live for Codex" to activate');
      await sleep(1500);
      const mov = path.join(WORK, "typing.mp4");
      const rec = recordScreen(mov);
      try {
        await sleep(1200);
        await typeVisibly("Put the photos in this folder into a new folder called Photos");
        await untilDone();
        await sleep(4000);
      } finally { await rec.stop(); await skydiveOff(); }
      made.push(`demo-typing.gif ${toGif(mov, path.join(OUT, "demo-typing.gif"), 2, [WTOP, h])} KB`);
    } finally {
      if (finderSidebarHidden) {
        osa('tell application "Finder" to activate', 'tell application "Finder" to set index of (first window whose name is "SkyLive demo") to 1');
        osa('tell application "System Events" to tell process "Finder" to click menu item "Show Sidebar" of menu "View" of menu bar 1');
        await sleep(400);
      }
      // Finder does not take "close every window whose name is": each window by its name.
      for (const w of ["SkyLive demo", "Photos"]) osa(`tell application "Finder" to if exists window ${JSON.stringify(w)} then close window ${JSON.stringify(w)}`);
      rmSync(dir, { recursive: true, force: true });
      restoreMinimized();
      showHidden();
    }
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
