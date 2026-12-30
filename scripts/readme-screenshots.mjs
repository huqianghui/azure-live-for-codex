// README screenshots from REAL runs of the installed app in demo mode (--alc-demo hides the resource name and the
// conversation / project lists). English UI and English requests: one set for both READMEs (owner, 2026-12-30).
// Real Azure; requests are typed. Only the windows that matter are captured — the app's own pages over CDP, the
// target app's window by its window id — never the whole desktop. The capsule's picture preview is folded while
// shooting (it shows the shared screen). Everything the run opens is closed and its Codex threads deleted.
//   node scripts/readme-screenshots.mjs [excel] [buy]
//     → docs/images/skylive-excel.png, skylive-confirm-buy.png, conversation-outcomes.png (with buy)
//   Look at every image before committing.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
import { snapshotDesktop } from "./lib/desktop.mjs";
import { buildNative, Helper, root, sleep } from "./lib/fixture.mjs";
await deleteTestThreadsOnExit();

const APP = "/Applications/Azure Live for Codex.app";
const PORT = 9339;
const OUT = path.join(root, "docs/images");
const RAW = path.join(os.tmpdir(), `alc-readme-raw-${process.pid}`);
const WORK = path.join(os.tmpdir(), `alc-readme-${process.pid}`);
mkdirSync(RAW, { recursive: true });
mkdirSync(WORK, { recursive: true });
const awake = spawn("caffeinate", ["-dimsu"], { stdio: "ignore" });
process.on("exit", () => awake.kill());
const sh = (c, a) => execFileSync(c, a, { encoding: "utf8", timeout: 30000 }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch { return ""; } };
const scenes = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const want = (n) => !scenes.length || scenes.includes(n);
buildNative();

// ---- CDP ---------------------------------------------------------------------------------------------------
async function session(match) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const p = pages.find(match);
  if (!p) throw new Error("no such page");
  const ws = new WebSocket(p.webSocketDebuggerUrl);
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
  return { call, close: () => ws.close(), run, ev: (expr) => run(`return (${expr});`) };
}
let previewWasOpen = false;
const MAIN = (p) => p.type === "page" && !p.url.includes("#");
const CAP = (p) => p.url.includes("#capsule");
async function ev(expr, m = MAIN) { const s = await session(m); try { return await s.ev(expr); } finally { s.close(); } }
const state = () => ev("window.azureLive.getState()");
// Not awaited: submitText resolves only when the request is handled (a pending confirmation would hold it).
const type = (t) => { void ev(`window.azureLive.submitText(${JSON.stringify(t)})`).catch(() => undefined); };
async function waitFor(f, ms = 20000) { for (let t = 0; t < ms; t += 300) { const v = await f().catch(() => null); if (v) return v; await sleep(300); } return null; }

/** Fold the capsule's picture preview (it shows the shared screen); true when it was open, to open it again after. */
const foldPreview = () => ev("(()=>{ const img=document.querySelector('.cap-preview img'); if(!img) return false; document.querySelector('.cap-preview-head button.link').click(); return true; })()", CAP);

/** The capsule with a transparent background (it floats over the desktop), its picture preview folded. */
async function shootCapsule(file) {
  if (await foldPreview()) { previewWasOpen = true; await sleep(700); }
  const s = await session(CAP);
  try {
    await s.call("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    writeFileSync(file, Buffer.from((await s.call("Page.captureScreenshot", { format: "png" })).data, "base64"));
  } finally { s.close(); }
}
/** The conversation column of the main window at a fixed size (2× pixels), cropped to its messages. */
async function shootConversation(file) {
  const s = await session(MAIN);
  try {
    await s.call("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 2, mobile: false });
    await sleep(600);
    const r = await s.ev("(()=>{ const t=[...document.querySelectorAll('.thread')].find(e=>e.getBoundingClientRect().height>0); if(!t) return null; t.scrollTop=0; const b=t.getBoundingClientRect(); const kids=[...t.querySelectorAll(':scope > *')]; const last=kids[kids.length-1]?.getBoundingClientRect(); return { x:b.x, y:b.y, w:b.width, h: Math.min(b.height, (last ? last.bottom : b.bottom) - b.y + 24) }; })()");
    if (!r) throw new Error("no conversation on screen");
    const shot = await s.call("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
    writeFileSync(file, Buffer.from(shot.data, "base64"));
  } finally {
    await s.call("Emulation.clearDeviceMetricsOverride");
    s.close();
  }
}
/** One app's largest on-screen window by its window id (screencapture -l: that window only, no shadow). */
async function shootWindow(bundle, file) {
  osa(`tell application id "${bundle}" to activate`);
  let w = null;
  for (let i = 0; i < 12 && !w; i++) {
    const h = new Helper();
    const r = (await h.send({ op: "maskrects", bundles: [bundle], names: [] })).rects ?? [];
    h.close();
    w = r.filter((x) => x.layer === 0 && x.w > 120 && x.h > 80).sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null;
    if (!w) await sleep(250);
  }
  if (!w) throw new Error(`no on-screen window for ${bundle}`);
  await sleep(300);
  sh("screencapture", ["-x", "-o", `-l${w.id}`, file]);
}
/** Capsule above the target window on a soft background, with a caption. */
function compose(out, capsule, windowShot, caption) {
  sh("python3", ["-I", path.join(root, "scripts/compose-shot.py"), out, capsule, windowShot, caption]);
}

// ---- run ---------------------------------------------------------------------------------------------------
const desktop = snapshotDesktop();
const front0 = sh("lsappinfo", ["info", "-only", "bundleid", sh("lsappinfo", ["front"])]).match(/"([^"]+)"/)?.[1];
osa('quit app "Azure Live for Codex"');
await sleep(2500);
const silent = path.join(WORK, "silence.wav");
{ const n = 24000 * 4, h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + n * 2, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(n * 2, 40); writeFileSync(silent, Buffer.concat([h, Buffer.alloc(n * 2)])); }
// --alc-record keeps the main window on screen while SkyLive runs (its conversation is shot at the end).
spawn("open", ["-n", APP, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=en", "--alc-demo", "--alc-record", `--alc-e2e-audio=${silent}`], { stdio: "ignore" });
let st;
for (let i = 0; i < 80; i++) { await sleep(500); try { st = await state(); if (st?.codex.status === "ready") break; } catch { /* starting */ } }
const before = st.settings;
const done = [];
let book = null;
let site = null;
let sidebarsHidden = [];
try {
  await ev(`window.azureLive.saveSettings({ skydiveActMode: "background", skydiveRoute: "auto", skydiveDirectClick: true })`);
  void ev("window.azureLive.skydive('start')");
  if (!(await waitFor(async () => { const s = await state(); return s.skydive.active && s.live.status === "connected"; }, 45000))) throw new Error("SkyLive did not start");
  await sleep(2500);

  if (want("excel")) {
    // A new blank workbook, in front; the request is typed.
    const X = (s) => osa(`tell application "Microsoft Excel" to ${s}`);
    const excelWasRunning = osa('application "Microsoft Excel" is running') === "true";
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
    X(`set bounds of window "${book}" to {120, 160, 1500, 900}`);
    X("activate");
    await sleep(1200);
    await type("In A1 type Customer, B1 Amount, A2 Alice, B2 300, A3 Bob, B3 120, and put the sum in B4");
    const doneNote = await waitFor(async () => (await state()).transcript.find((t) => t.role === "system" && /^Done: /.test(t.text))?.text, 150000);
    if (!doneNote) throw new Error("the Excel request did not finish");
    await waitFor(async () => (await state()).skydive.phase !== "acting", 15000);
    // The spoken answer streams into the capsule's line: shot once its text has stopped changing.
    { let last = "", same = 0; for (let t = 0; t < 30000 && same < 8; t += 300) { const a = [...(await state()).transcript].reverse().find((x) => x.role === "assistant")?.text ?? ""; same = a && a === last ? same + 1 : 0; last = a; await sleep(300); } }
    const m = doneNote.match(/\(([\d.]+) s(?: · ≈ \$([\d.]+))?\)\s*$/);
    const caption = `One sentence, seven cells and a sum${m ? `: ${Math.round(Number(m[1]))} s${m[2] ? `, about $${m[2]}` : ""}` : ""}`;
    await shootCapsule(path.join(RAW, "excel-capsule.png"));
    await shootWindow("com.microsoft.Excel", path.join(RAW, "excel-window.png"));
    compose(path.join(OUT, "skylive-excel.png"), path.join(RAW, "excel-capsule.png"), path.join(RAW, "excel-window.png"), caption);
    done.push("skylive-excel.png");
    console.log("excel:", doneNote);
  }

  if (want("buy")) {
    // A test shop page in Safari; "Buy now" cannot be undone, so the capsule asks; cancelled with its button.
    writeFileSync(path.join(WORK, "shop.html"), `<!doctype html><meta charset="utf-8"><title>Shop</title><style>body{font:18px -apple-system,sans-serif;margin:48px;color:#18202a}button{font:16px -apple-system,sans-serif;padding:8px 18px}</style>
<h1>Shop</h1><h2>Blue mug</h2><p>12 EUR</p><button onclick="document.body.insertAdjacentHTML('beforeend','<p>Order placed.</p>')">Buy now</button>`);
    site = spawn("python3", ["-I", "-m", "http.server", "8766", "--bind", "127.0.0.1", "--directory", WORK], { stdio: "ignore" });
    await sleep(800);
    sh("open", ["-a", "Safari", "http://127.0.0.1:8766/shop.html"]);
    await waitFor(async () => /Shop/.test(osa('tell application "Safari" to get name of front window')), 15000);
    osa('tell application "Safari" to activate');
    await sleep(800);
    // The sidebar shows the owner's own bookmarks: hidden while shooting, shown again after if it was showing.
    for (const which of ["Bookmarks Sidebar", "Sidebar"]) {
      if (osa(`tell application "System Events" to tell process "Safari" to exists menu item "Hide ${which}" of menu "View" of menu bar 1`) !== "true") continue;
      osa(`tell application "System Events" to tell process "Safari" to click menu item "Hide ${which}" of menu "View" of menu bar 1`);
      sidebarsHidden.push(which);
      await sleep(400);
    }
    osa('tell application "Safari" to set bounds of front window to {120, 160, 1300, 760}');
    // Safari's "Set as Default Browser" banner: its × ("Dismiss", only while the banner shows) is pressed.
    {
      const pid = Number(sh("pgrep", ["-x", "Safari"]).split("\n")[0]);
      const h = new Helper();
      const els = (await h.send({ op: "axlist", pid })).elements ?? [];
      if (els.some((e) => e.name === "Set as Default Browser") && els.some((e) => e.name === "Dismiss" && e.role === "AXButton")) {
        console.log("banner dismissed:", JSON.stringify(await h.send({ op: "axact", steps: [{ press: "Dismiss" }], activate: false, pid })));
        await sleep(800);
      }
      h.close();
    }
    await sleep(1000);
    await type("Buy the blue mug");
    if (!(await waitFor(async () => (await state()).skydive.confirm, 90000))) throw new Error("no confirmation shown");
    await sleep(1500);
    await shootCapsule(path.join(RAW, "buy-capsule.png"));
    await shootWindow("com.apple.Safari", path.join(RAW, "buy-window.png"));
    compose(path.join(OUT, "skylive-confirm-buy.png"), path.join(RAW, "buy-capsule.png"), path.join(RAW, "buy-window.png"), "“Buy the blue mug”: asks before pressing Buy; “Cancel” leaves it untouched");
    done.push("skylive-confirm-buy.png");
    await ev("document.querySelector('.capsule-approval.confirm .cap-pill:not(.primary)').click()", CAP);
    // The spoken reply after the cancel is in the conversation before it is shot.
    const n = (await state()).transcript.length;
    // GPT-Live's question about the step can arrive after the cancel; wait for its reply about the cancel.
    await waitFor(async () => (await state()).transcript.slice(n).some((t) => t.role === "assistant" && /cancel/i.test(t.text) && !/\?/.test(t.text)), 25000);
    await sleep(3000);
    await shootConversation(path.join(OUT, "conversation-outcomes.png"));
    done.push("conversation-outcomes.png");
  }
} finally {
  // The preview's fold is kept in localStorage, shared by the capsule and the main window (one origin).
  if (previewWasOpen) await ev("localStorage.setItem('capPreview', '1')").catch(() => undefined);
  await ev(`window.azureLive.saveSettings(${JSON.stringify({ skydiveActMode: before.skydiveActMode ?? "background", skydiveRoute: before.skydiveRoute, skydiveDirectClick: before.skydiveDirectClick })})`).catch(() => undefined);
  await ev("window.azureLive.skydive('stop')").catch(() => undefined);
  await sleep(2500);
  osa('quit app "Azure Live for Codex"');
  if (book) osa(`tell application "Microsoft Excel" to close workbook "${book}" saving no`);
  if (sidebarsHidden.length) osa('tell application "Safari" to activate');
  for (const which of sidebarsHidden.reverse()) osa(`tell application "System Events" to tell process "Safari" to click menu item "Show ${which}" of menu "View" of menu bar 1`);
  osa('tell application "Safari" to close (every window whose name is "Shop")');
  site?.kill();
  await sleep(1500);
  console.log("closed:", desktop.restore().join(", ") || "nothing");
  rmSync(RAW, { recursive: true, force: true });
  rmSync(WORK, { recursive: true, force: true });
  if (front0) osa(`tell application id "${front0}" to activate`);
  console.log("wrote:", done.join(", ") || "nothing");
}
process.exit(0);
