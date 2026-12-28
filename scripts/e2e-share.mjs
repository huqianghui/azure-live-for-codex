// End-to-end window + desktop sharing in the INSTALLED app (real Azure; needs Screen Recording granted).
// Opens a Safari window with a code word, shares only that window and asks for the code by voice,
// changes the code, switches to the whole desktop and asks again, then checks no frames follow a stop.
//   node scripts/e2e-share.mjs [app]
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2] ?? "/Applications/Azure Live for Codex.app";
// The microphone carries silence; questions are sent when each share is ready, so the timing does
// not depend on how long a person takes in the macOS picker. (Spoken questions are covered by
// e2e-live.mjs.)
const wav = "/tmp/alc-silence.wav";
{
  const n = 24000 * 2;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  (await import("node:fs")).writeFileSync(wav, b);
}
const ASK = "请立刻用一句话说出你在当前共享画面里看到的那串大写英文加数字的编码；如果画面是黑的或看不清，就直接说看不清。";
const ask = () => evaluate(`window.__alcAsk(${JSON.stringify(ASK)})`);
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const osa = (script) => execFileSync("osascript", ["-e", script]).toString().trim();
async function evaluate(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  return msg.result.result.value;
}
const click = (label) => evaluate(`(() => { const L = ${JSON.stringify(label)}; const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === L || (b.title || '').startsWith(L)); if (!b || b.disabled) return false; b.click(); return true; })()`);
const clickSource = (needle) => evaluate(`(() => { const b = [...document.querySelectorAll('.source')].find(b => b.textContent.includes(${JSON.stringify(needle)})); if (!b) return [...document.querySelectorAll('.source')].map(b => b.textContent); b.click(); return true; })()`);
const state = () => evaluate("window.azureLive.getState()");
const spokenSince = async (n) => (await state()).transcript.filter((e) => e.role === "assistant").slice(n).map((e) => e.text).join(" ");
const checks = [];
const check = (name, ok, detail = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

// Test targets are local pages we control (TextEdit can come up with its Open panel instead of a
// document). Window step: one Safari window with PURPLE-5830. Desktop step: a second window with
// ORANGE-2417 brought to the front.
const { writeFileSync } = await import("node:fs");
const page = (code, color) => `<!doctype html><meta charset="utf-8"><title>ALC ${code}</title><body style="margin:0;display:grid;place-items:center;height:100vh;background:#fff;font:bold 18vw/1 -apple-system,Helvetica;color:${color}">${code}</body>`;
writeFileSync("/tmp/alc-code-1.html", page("PURPLE-5830", "#6b21a8"));
writeFileSync("/tmp/alc-code-2.html", page("ORANGE-2417", "#c2410c"));
execFileSync("open", ["-na", "Safari", "/tmp/alc-code-1.html"]);
await sleep(2500);
const winTitle = "ALC PURPLE-5830";
for (let i = 0; i < 40; i++) { try { execFileSync("pgrep", ["-f", "Azure Live for Codex.app/Contents/MacOS/"]); await sleep(250); } catch { break; } }
spawn("open", ["-n", app, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${wav}`], { stdio: "ignore" });
let s;
for (let i = 0; i < 40; i++) { await sleep(500); try { s = await state(); if (s.codex.status === "ready") break; } catch {} }
await click("开始语音");
for (let i = 0; i < 40; i++) { await sleep(200); s = await state(); if (s.live.status === "connected") break; }
check("live connected", s.live.status === "connected", s.live.model);

// Saves the frame actually being sent and returns the share of pixels close to `rgb`, so the test
// proves the target is in the shared picture instead of trusting the model's answer.
const saveFrame = async (name, rgb) => {
  const res = await evaluate(`(async () => {
    const url = await window.__alcKeyframe();
    if (!url) return null;
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; const [r, gg, b] = ${JSON.stringify(rgb)};
    let hit = 0; for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i]-r) < 40 && Math.abs(d[i+1]-gg) < 40 && Math.abs(d[i+2]-b) < 40) hit++;
    return { url, ratio: hit / (d.length / 16) };
  })()`);
  if (res?.url) (await import("node:fs")).writeFileSync(`/tmp/${name}.jpg`, Buffer.from(String(res.url).split(",")[1], "base64"));
  return res ? res.ratio : 0;
};
const skipWindow = process.env.SKIP_WINDOW === "1";
let n = 0;
let said = "";
// 1) Share only that Safari window (picked by a person in the macOS picker).
if (!skipWindow) {
// The window is chosen in the macOS content picker (handles Stage Manager / other Spaces) — by a person.
await click("共享画面"); await sleep(200); await click("共享窗口");
await sleep(1500);
osa('tell application "Safari" to activate'); // with Stage Manager the window must be on the current stage
console.log(`      >>> In the macOS picker, choose the Safari window “${winTitle}” showing PURPLE-5830 (60 s) <<<`);
// Record the screen while waiting, so we can see whether the macOS picker actually appeared.
for (let i = 0; i < 60; i++) {
  await sleep(1000);
  if (i === 2 || i === 8 || i === 20) { try { execFileSync("screencapture", ["-x", "-t", "jpg", `/tmp/alc-picker-${i}.jpg`]); } catch {} }
  s = await state();
  if (s.share.kind !== "none") break;
}
check("single window shared (system picker)", s.share.kind === "window", `${s.share.kind} ${s.share.label ?? ""}`);
await sleep(2500);
n = (await state()).transcript.filter((e) => e.role === "assistant").length;
await ask();
for (let i = 0; i < 30; i++) { await sleep(1000); said = await spokenSince(n); if (/PURPLE|5830|五八三零|看不清/i.test(said)) break; }
console.log("      Live said on the window:", JSON.stringify(said.slice(0, 200)));
check("Live read the code from the shared window", /PURPLE|5830|五八三零/i.test(said), said.slice(0, 140));

const purple = await saveFrame("alc-frame-window", [107, 33, 168]);
check("shared window frame really shows the purple code page", purple > 0.01, `purple pixels ${(purple * 100).toFixed(1)}%`);
}
// 2) Bring a second page with a new code to the front and share the whole desktop.
// Only the orange page may be on screen: quit Safari (closing the purple window) and reopen.
try { osa('tell application "Safari" to quit'); } catch {}
await sleep(1500);
execFileSync("open", ["-na", "Safari", "/tmp/alc-code-2.html"]);
await sleep(2500);
await click("共享画面"); await sleep(200); await click("共享桌面"); await sleep(1500);
const picker = await evaluate("document.querySelectorAll('.source').length");
if (picker) await clickSource("");
await sleep(1500);
s = await state();
check("whole desktop shared", s.share.kind === "screen", s.share.label ?? "");
// Bring the orange page to the front of the desktop before asking.
osa('tell application "Safari" to activate');
await sleep(2500);
const orange = await saveFrame("alc-frame-desktop", [194, 65, 12]);
check("desktop frame really shows the orange code page", orange > 0.01, `orange pixels ${(orange * 100).toFixed(1)}%`);
const st = await evaluate("window.__alcStats()");
console.log(`      outbound video ${st.frameWidth}x${st.frameHeight}, frames ${st.framesSent}`);
n = (await state()).transcript.filter((e) => e.role === "assistant").length;
await ask();
for (let i = 0; i < 30; i++) { await sleep(1000); said = await spokenSince(n); if (/ORANGE|2417|二四一七|看不清/i.test(said)) break; }
console.log("      Live said after the desktop switch:", JSON.stringify(said.slice(0, 200)));
check("Live read the NEW code from the desktop", /ORANGE|2417|二四一七/i.test(said), said.slice(0, 140));
check("Live did not repeat the old code as current", !/PURPLE|5830/i.test(said) || /ORANGE|2417/i.test(said));

// 3) Stop sharing: no new frames.
await click("共享画面"); await sleep(200); await click("停止共享"); await sleep(1500);
const a = await evaluate("window.__alcStats()"); await sleep(3000); const b = await evaluate("window.__alcStats()");
check("no frames after stop", a.videoTrack === null && a.framesSent === b.framesSent, `frames ${a.framesSent} -> ${b.framesSent}`);
await click("结束语音"); await sleep(3500);
s = await state();
check("graceful close", s.live.status === "idle", `usage ${s.live.usageSeconds} s`);

execFileSync("osascript", ["-e", 'quit app "Azure Live for Codex"']);
console.log(`\n${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
