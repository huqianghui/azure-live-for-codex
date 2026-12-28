// End-to-end Skydive in the INSTALLED app (real Azure + real Codex + @oai/sky on Calculator).
// Start Skydive (as Control+Space would), then three spoken steps. Records per-step latency from the
// spoken request to Codex's answer, approvals shown, and the lease held/released.
//   node scripts/e2e-skydive.mjs [app]
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2] ?? "/Applications/Azure Live for Codex.app";
const wav = "/tmp/alc-scenario-skydive.wav";
copyFileSync(path.join(root, "spikes/fixtures/scenario-skydive.wav"), wav);
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const leaseScript = path.join(os.homedir(), ".codex/jev-runtime/control.py");
const leaseStatus = () => (existsSync(leaseScript) ? JSON.parse(execFileSync("python3", [leaseScript, "status"]).toString()) : null);
async function evaluate(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  return msg.result.result.value;
}
const state = () => evaluate("window.azureLive.getState()");
const checks = [];
const check = (name, ok, detail = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
for (let i = 0; i < 40; i++) { try { execFileSync("pgrep", ["-f", "Azure Live for Codex.app/Contents/MacOS/"]); await sleep(250); } catch { break; } }
execFileSync("open", ["-a", "Calculator"]);
spawn("open", ["-n", app, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${wav}`], { stdio: "ignore" });
let s;
for (let i = 0; i < 40; i++) { await sleep(500); try { s = await state(); if (s.codex.status === "ready") break; } catch {} }
check("lease free before start", leaseStatus()?.busy === false, JSON.stringify(leaseStatus()));
if (process.env.TAKEOVER === "0") await evaluate("window.azureLive.saveSettings({ skydiveMouseTakeover: false })");
else await evaluate("window.azureLive.saveSettings({ skydiveMouseTakeover: true })");
const t0 = Date.now();
void evaluate("window.azureLive.skydive('start')");
let readyAt = null;
const approvals = [];
const seenTasks = new Map();
for (let i = 0; i < 260; i++) {
  await sleep(500);
  s = await state();
  if (!readyAt && s.skydive.phase === "ready") readyAt = Date.now() - t0;
  if (s.approvals.length) {
    approvals.push(s.approvals[0].title);
    await evaluate(`(() => { const b = [...document.querySelectorAll('.modal button')].find(b => b.textContent.trim() === '本次会话都允许') || [...document.querySelectorAll('.modal button')].find(b => b.textContent.trim() === '允许一次'); b && b.click(); return !!b; })()`);
  }
  for (const t of [...s.history, ...(s.task ? [s.task] : [])]) {
    if (!seenTasks.has(t.id)) seenTasks.set(t.id, { request: t.request, startedAt: t.startedAt });
    const rec = seenTasks.get(t.id);
    if (t.endedAt && !rec.ms) { rec.ms = t.endedAt - t.startedAt; rec.status = t.status; rec.answer = t.finalText; }
  }
  const done = [...seenTasks.values()].filter((r) => r.ms).length;
  if (done >= 3 || (i > 200 && done >= 1 && !s.task)) break;
}
const lease = leaseStatus();
console.log(`      skydive ready after ${readyAt} ms; phase now ${s.skydive.phase}: ${s.skydive.message}`);
console.log(`      lease while active: ${JSON.stringify(lease)}`);
console.log(`      approvals shown: ${approvals.length} ${approvals.join(" | ")}`);
for (const r of seenTasks.values()) console.log(`      step "${r.request.slice(0, 24)}" → ${r.ms ?? "?"} ms ${r.status ?? ""}: ${(r.answer ?? "").replace(/\s+/g, " ").slice(0, 90)}`);
console.log("      transcript:\n        " + s.transcript.slice(-14).map((e) => `${e.role[0]}: ${e.text.replace(/\s+/g, " ").slice(0, 110)}`).join("\n        "));
const last = s.task;
if (last) console.log("      last task steps:\n        " + last.steps.slice(-8).map((x) => x.text.slice(0, 100)).join("\n        "));
check("executor warmed up", readyAt !== null, `${readyAt} ms`);
check("app holds one lease for the session", lease?.busy === true && /azure-live-skydive/.test(lease?.owner ?? ""), lease?.owner ?? "");
const steps = [...seenTasks.values()];
check("three spoken steps executed", steps.filter((r) => r.status === "completed").length >= 3, `${steps.length} tasks`);
check("display read as 81", steps.some((r) => /81|八十一/.test(r.answer ?? "")));
check("whole desktop was shared", s.share.kind === "screen", s.share.kind);
await evaluate("window.azureLive.skydive('stop')");
await sleep(4000);
s = await state();
check("Skydive stopped, lease released, voice ended", !s.skydive.active && leaseStatus()?.busy === false && s.live.status === "idle", JSON.stringify(leaseStatus()));
execFileSync("osascript", ["-e", 'quit app "Azure Live for Codex"']);
console.log(`\n${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
