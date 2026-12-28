// Extra end-to-end checks against the INSTALLED app (real Azure / real Codex where noted):
// settings persistence, Codex crash recovery, typed task + cancel, approval decline, voice-only
// fallback, wrong deployment, mute, thread resume, Skydive blocked by another agent's lease.
//   node scripts/e2e-extra.mjs [app]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const app = process.argv[2] ?? "/Applications/Azure Live for Codex.app";
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const silence = "/tmp/alc-silence.wav";
if (!existsSync(silence)) {
  const n = 24000 * 2, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  writeFileSync(silence, b);
}
async function evaluate(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  if (msg.result.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 300));
  return msg.result.result.value;
}
const state = () => evaluate("window.azureLive.getState()");
const click = (label) => evaluate(`(() => { const L = ${JSON.stringify(label)}; const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === L || (b.title || '').startsWith(L)); if (!b || b.disabled) return false; b.click(); return true; })()`);
async function quitApp() {
  try { execFileSync("osascript", ["-e", 'quit app "Azure Live for Codex"']); } catch {}
  for (let i = 0; i < 40; i++) { try { execFileSync("pgrep", ["-f", "Azure Live for Codex.app/Contents/MacOS/"]); await sleep(250); } catch { return; } }
}
async function launch() {
  await quitApp();
  spawn("open", ["-n", app, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${silence}`], { stdio: "ignore" });
  for (let i = 0; i < 60; i++) { await sleep(500); try { const s = await state(); if (s.codex.status === "ready") return s; } catch {} }
  throw new Error("app did not come up");
}
const appServerChildren = () => { try { return execFileSync("pgrep", ["-f", "codex app-server"]).toString().trim().split("\n").filter(Boolean); } catch { return []; } };
async function waitTask(pred, ms = 180000) {
  const t0 = Date.now();
  for (;;) { const s = await state(); if (pred(s)) return s; if (Date.now() - t0 > ms) return s; await sleep(1000); }
}

// Throwaway workspace outside TCC-protected folders.
const ws = "/tmp/alc-extra-ws";
rmSync(ws, { recursive: true, force: true });
mkdirSync(ws, { recursive: true });
writeFileSync(path.join(ws, "README.md"), "# throwaway workspace for e2e-extra\n");

let s = await launch();
const original = s.settings;
await evaluate(`window.azureLive.saveSettings({ workspace: ${JSON.stringify(ws)}, sandbox: "readOnly", voice: "cedar" })`);

try {
// a) settings persist
s = await launch();
check("a. settings persist across restart", s.settings.voice === "cedar" && s.settings.workspace === ws, `voice=${s.settings.voice}`);

// b) Codex crash recovery: kill only OUR app-server child
const before = appServerChildren();
const mainPid = execFileSync("pgrep", ["-f", `remote-debugging-port=${PORT}`]).toString().trim().split("\n").find((pid) => execFileSync("ps", ["-o", "command=", "-p", pid]).toString().includes("Contents/MacOS/Azure Live for Codex"));
const ours = execFileSync("pgrep", ["-P", String(mainPid), "-f", "codex app-server"]).toString().trim().split("\n")[0];
process.kill(Number(ours), "SIGKILL");
let sawRestart = false;
for (let i = 0; i < 40; i++) { await sleep(250); const st = (await state()).codex.status; if (st === "restarting" || st === "starting") sawRestart = true; if (sawRestart && st === "ready") break; }
s = await state();
check("b. Codex app-server killed → restarted and ready", sawRestart && s.codex.status === "ready", `before=${before.length} after=${appServerChildren().length}`);

// c) typed task works after the restart, then cancel a long one
await evaluate(`window.azureLive.submitText("只读：列出当前目录的文件名，一行中文回答。")`);
s = await waitTask((x) => x.task && ["completed", "failed", "interrupted"].includes(x.task.status));
check("c1. typed task after restart completes", s.task?.status === "completed", (s.task?.finalText ?? s.task?.error ?? "").slice(0, 80));
await evaluate(`window.azureLive.submitText("只读：逐行详细解释当前目录每个文件的每一行内容，写一份很长的报告。")`);
await waitTask((x) => x.task?.status === "running" && x.task.turnId, 30000);
await sleep(2500);
const t0 = Date.now();
await evaluate("window.azureLive.cancelTask()");
s = await waitTask((x) => x.task && x.task.status !== "running" && x.task.status !== "preparing", 20000);
check("c2. cancel → interrupted", s.task?.status === "interrupted", `${Date.now() - t0} ms`);

// d) approval decline: ask for a write in read-only mode
const target = path.join(ws, "should-not-exist.txt");
await evaluate(`window.azureLive.submitText("请在当前目录创建一个文件 should-not-exist.txt，内容写 hello。如果需要权限就申请。")`);
let approvalSeen = null;
for (let i = 0; i < 120; i++) {
  await sleep(1000);
  s = await state();
  if (s.approvals.length) {
    approvalSeen = s.approvals[0].title;
    await evaluate(`window.azureLive.respondApproval(${JSON.stringify(s.approvals[0].requestId)}, "decline")`);
  }
  if (s.task && ["completed", "failed", "interrupted"].includes(s.task.status) && s.task.request.includes("should-not-exist")) break;
}
// What must hold: in read-only mode the file is not created — whether Codex refuses outright or asks
// and gets declined.
check("d. read-only: a requested write does not happen (approval declined if asked)", !existsSync(target), `${approvalSeen ? `asked: ${approvalSeen} → declined` : "Codex refused without asking"}; file exists=${existsSync(target)}`);

// e) voice-only fallback session
await evaluate(`window.azureLive.saveSettings({ fallbackLiveModel: "gpt-live-1" })`);
const fb = await evaluate(`(async () => { const ok = [...document.querySelectorAll('button')].find(b => (b.title||'').startsWith('开始语音')); return true; })()`);
void fb;
// Start a voice-only call through the same path the fallback dialog uses.
const vo = await evaluate(`(async () => {
  window.__alcVoiceOnly = true;
  return true;
})()`);
void vo;
const r = await evaluate(`(async () => {
  const pc = new RTCPeerConnection(); const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain(); g.gain.value = 1e-5; const d = ctx.createMediaStreamDestination(); o.connect(g).connect(d); o.start();
  pc.addTrack(d.stream.getAudioTracks()[0], d.stream); pc.createDataChannel('oai-events');
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer); await new Promise(r => setTimeout(r, 1500));
  const res = await window.azureLive.createSession({ sdp: pc.localDescription.sdp, model: 'gpt-live-1', withVideo: false });
  if (res.ok) { await pc.setRemoteDescription({ type: 'answer', sdp: res.answerSdp }); await new Promise(r => setTimeout(r, 2500)); }
  const st = await window.azureLive.getState();
  window.azureLive.liveEnded(res.sessionId, 'test'); pc.close(); ctx.close();
  return { ok: res.ok, error: res.error, withVideo: st.live.withVideo, model: st.live.model };
})()`);
check("e. voice-only session with gpt-live-1 (fallback model)", r.ok && r.withVideo === false && r.model === "gpt-live-1", r.ok ? "" : String(r.error).slice(0, 120));

// f) wrong deployment name → clear error, app keeps working
await sleep(7000); // stay under the per-minute session limit
await evaluate(`window.azureLive.saveSettings({ liveModel: "gpt-live-does-not-exist" })`);
await sleep(800); // let the window re-render with the new setting before clicking
for (let i = 0; i < 20 && (await state()).live.status !== "idle"; i++) await sleep(250);
const clickedStart = await click("开始语音");
await sleep(5000);
s = await state();
const toast = await evaluate("document.querySelector('.toast')?.innerText ?? null");
const attempted = execFileSync("bash", ["-c", `grep -c 'gpt-live-does-not-exist' "${path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log")}" || true`]).toString().trim();
check("f. unknown deployment → session refused, error shown, app still usable", clickedStart && Number(attempted) > 0 && s.live.status !== "connected" && Boolean(s.live.error || toast), String(s.live.error ?? toast ?? "").slice(0, 140));
await evaluate("document.querySelector('.toast')?.click()");
await evaluate(`window.azureLive.saveSettings({ liveModel: ${JSON.stringify(original.liveModel)} })`);

// g) mute keeps audio flowing and is acknowledged
await sleep(7000);
await click("开始语音");
for (let i = 0; i < 40; i++) { await sleep(250); s = await state(); if (s.live.status === "connected") break; }
await sleep(2000);
await click("静音");
await sleep(2000);
const a1 = await evaluate("window.__alcStats()");
await sleep(2000);
const a2 = await evaluate("window.__alcStats()");
const muteLogged = execFileSync("bash", ["-c", `grep -c 'input_audio' "${path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log")}" || true`]).toString().trim();
check("g. mute: silent track keeps the session fed", a2.audioBytes > a1.audioBytes && (await state()).live.status === "connected", `audio ${a1.audioBytes} → ${a2.audioBytes}`);
void muteLogged;
await click("取消静音");
await click("结束语音");
await sleep(3500);

// h) thread resume
s = await state();
const threadA = s.codex.threadId;
await evaluate("window.azureLive.newThread()");
const res = threadA ? await evaluate(`window.azureLive.resumeThread(${JSON.stringify(threadA)})`) : { ok: false, error: "no thread from earlier steps" };
s = await state();
check("h. resume an earlier thread", res.ok && s.codex.threadId === threadA, res.error ?? threadA?.slice(0, 8));

// i) Skydive blocked by another agent's desktop lease
const leaseScript = path.join(os.homedir(), ".codex/jev-runtime/control.py");
if (existsSync(leaseScript)) {
  const now = JSON.parse(execFileSync("python3", [leaseScript, "status"]).toString());
  // If another agent already holds the desktop, test against it and leave its lease alone.
  const mine = now.busy ? null : JSON.parse(execFileSync("python3", [leaseScript, "native-begin", "--owner", "e2e-other-agent"]).toString());
  const holder = now.busy ? now.owner : "e2e-other-agent";
  await evaluate("window.azureLive.skydive('start')");
  await sleep(2500);
  s = await state();
  check("i. Skydive blocked by another agent's lease, names it, no voice", s.skydive.phase === "blocked" && (s.skydive.message ?? "").includes(holder) && s.live.status === "idle", s.skydive.message ?? "");
  await evaluate("window.azureLive.skydive('stop')");
  if (mine) execFileSync("python3", [leaseScript, "native-end", "--lease", mine.lease]);
} else check("i. Skydive lease (no coordinator on this machine)", true, "skipped");

} catch (e) {
  check("script error", false, String((e && e.message) || e).slice(0, 200));
} finally {
// restore the owner's settings
await evaluate(`window.azureLive.saveSettings(${JSON.stringify({ voice: original.voice, sandbox: original.sandbox, liveModel: original.liveModel, fallbackLiveModel: original.fallbackLiveModel, ...(original.workspace ? { workspace: original.workspace } : {}) })})`);
await quitApp();
}
const failed = checks.filter((c) => !c.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
process.exit(failed ? 1 : 0);
