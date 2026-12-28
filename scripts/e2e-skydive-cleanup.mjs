// The "leave the desktop as you found it" rule in the INSTALLED app (real GPT-Live + real Codex + @oai/sky).
// Skydive routed to Codex; two typed requests in two sessions:
//   A. "用计算器帮我算一下七乘八，只告诉我结果"  -> Calculator was only a means: closed when Skydive ends
//   B. "打开计算器"                              -> the user asked for it: kept (executor writes "保留：计算器")
// Calculator must not be running before the test. The test itself restores the desktop at the end.
//   node scripts/e2e-skydive-cleanup.mjs
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runningApps, snapshotDesktop } from "./lib/desktop.mjs";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const PORT = 9333;
const appPath = "/Applications/Azure Live for Codex.app";
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const calcRunning = () => runningApps().some((a) => a.name === "Calculator");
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

const silent = "/tmp/alc-e2e-cleanup-silence.wav";
{ const n = 24000 * 4, h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + n * 2, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(n * 2, 40); writeFileSync(silent, Buffer.concat([h, Buffer.alloc(n * 2)])); }

if (calcRunning()) { console.log("Calculator is running; quit it first so the test can tell who opened it."); process.exit(2); }
const desktop = snapshotDesktop();
try { execFileSync("osascript", ["-e", 'quit app "Azure Live for Codex"']); } catch {}
await sleep(2500); // a running instance would keep the debugging port
spawn("open", ["-n", appPath, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${silent}`], { stdio: "ignore" });
let s;
for (let i = 0; i < 120; i++) { await sleep(500); try { s = await state(); if (s.codex.status === "ready") break; } catch {} }
if (!s) { console.log("FAIL  app did not come up within 60 s"); desktop.restore(); process.exit(1); }
const before = s.settings;
await evaluate(`window.azureLive.saveSettings({ skydiveRoute: "codex", skydiveMouseTakeover: false })`);

async function session(request) {
  const mark = statSync(logFile).size;
  void evaluate("window.azureLive.skydive('start')");
  for (let i = 0; i < 60; i++) { await sleep(500); s = await state(); if (s.skydive.phase === "ready" || s.skydive.phase === "error") break; }
  const ready = s.skydive.phase === "ready";
  await evaluate(`window.azureLive.submitText(${JSON.stringify(request)})`);
  let done = null, sawCalc = false;
  for (let i = 0; i < 240 && !done; i++) {
    await sleep(500);
    if (!sawCalc && calcRunning()) sawCalc = true; // seen while the task ran
    s = await state();
    if (s.approvals.length) await evaluate(`(() => { const b = [...document.querySelectorAll('.modal button')].find(b => b.textContent.trim() === '本次会话都允许') || [...document.querySelectorAll('.modal button')].find(b => b.textContent.trim() === '允许一次'); b && b.click(); return !!b; })()`);
    const t = [...s.history, ...(s.task ? [s.task] : [])].find((x) => x.request.includes(request.slice(0, 6)));
    if (t?.endedAt) done = t;
  }
  const calcAtTaskEnd = calcRunning();
  await evaluate("window.azureLive.skydive('stop')");
  await sleep(4000);
  const log = readFileSync(logFile).subarray(mark).toString("utf8").split("\n").filter((l) => l.includes(" skydive.cleanup "));
  return { ready, done, calcDuringTask: sawCalc || calcAtTaskEnd, closedByExecutor: sawCalc && !calcAtTaskEnd, calcAfter: calcRunning(), cleanup: log.at(-1) ?? "" };
}

try {
  // A only tests the rule if the executor really used Calculator (it sometimes just computes): retry up to 3 times.
  let a;
  for (let i = 0; i < 3; i++) {
    a = await session("借助计算器算出一百二十三乘四十五的结果，不要心算，只把结果告诉我");
    console.log(`      A try ${i + 1}:`, (a.done?.finalText ?? "").replace(/\s+/g, " ").slice(0, 100), "| used Calculator:", a.calcDuringTask, "|", a.cleanup.slice(25, 200));
    if (a.calcDuringTask) break;
    if (calcRunning()) desktop.restore();
  }
  check("A: executor finished the task", a.ready && a.done?.status === "completed", a.done?.status);
  check("A: the executor really used Calculator (otherwise the rule was not exercised)", a.calcDuringTask);
  check("A: Calculator closed after Skydive (it was only a means)", a.calcDuringTask && !a.calcAfter, a.closedByExecutor ? "closed by the executor itself" : `closed by the app's ledger: ${a.cleanup.slice(25, 200)}`);
  const b = await session("打开计算器");
  console.log("      B answer:", (b.done?.finalText ?? "").replace(/\s+/g, " ").slice(0, 120), "|", b.cleanup.slice(25, 200));
  check("B: task finished", b.done?.status === "completed", b.done?.status);
  check("B: Calculator kept (the user asked for it)", b.calcAfter, b.cleanup.slice(25, 200));
} finally {
  await evaluate(`window.azureLive.saveSettings(${JSON.stringify({ skydiveRoute: before.skydiveRoute, skydiveMouseTakeover: before.skydiveMouseTakeover })})`).catch(() => undefined);
  await evaluate("window.azureLive.skydive('stop')").catch(() => undefined);
  await sleep(1500);
  const closed = desktop.restore(); // the test's own cleanup: anything it opened, including the app under test
  console.log("      test cleanup closed:", closed.join(", ") || "nothing");
  rmSync(silent, { force: true });
}
console.log(`\n${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
