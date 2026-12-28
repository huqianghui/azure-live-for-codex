// End-to-end computer use through the packaged app (REAL Azure + REAL Codex, operates Calculator).
// Voice: “帮我打开计算器，用点按键的方式算一下十二乘以三十四，然后告诉我结果。” Every approval is
// answered with 本次会话都允许 and counted.   node scripts/e2e-computer-use.mjs [app]
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2] ?? path.join(root, "out/Azure Live for Codex-darwin-arm64/Azure Live for Codex.app");
const wav = "/tmp/alc-scenario-computer-use.wav";
copyFileSync(path.join(root, "spikes/fixtures/scenario-computer-use.wav"), wav);
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const state = () => evaluate("window.azureLive.getState()");
for (let i = 0; i < 40; i++) { try { execFileSync("pgrep", ["-f", "Azure Live for Codex.app/Contents/MacOS/"]); await sleep(250); } catch { break; } }
spawn("open", ["-n", app, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${wav}`], { stdio: "ignore" });
const checks = [];
const check = (name, ok, detail = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
let s;
for (let i = 0; i < 40; i++) { await sleep(500); try { s = await state(); if (s.codex.status === "ready") break; } catch {} }
check("codex ready", s?.codex.status === "ready");
await click("开始语音");
for (let i = 0; i < 40; i++) { await sleep(250); s = await state(); if (s.live.status === "connected") break; }
check("live connected", s.live.status === "connected");
const approvals = [];
const t0 = Date.now();
for (let i = 0; i < 200; i++) {
  await sleep(1000);
  s = await state();
  if (s.approvals.length) {
    approvals.push(`${s.approvals[0].title}${s.approvals[0].canAllowSession ? "" : " (no session option)"}`);
    const ok = await click("本次会话都允许");
    if (!ok) await click("允许一次");
  }
  if (s.task && ["completed", "failed", "interrupted"].includes(s.task.status)) break;
}
const task = s.task;
console.log(`      approval prompts shown: ${approvals.length}\n        ${approvals.join("\n        ")}`);
check("request transcribed", s.transcript.some((e) => e.role === "user" && /计算器/.test(e.text)));
check("one Codex task, completed", task?.status === "completed" && s.history.length === 0, `${Math.round((Date.now() - t0) / 1000)} s, effort=${task?.effort}`);
const toolSteps = (task?.steps ?? []).filter((x) => x.kind === "tool" && /node_repl|cua_repl|computer/i.test(x.text));
check("Codex actually called its computer-use tool", toolSteps.length > 0, toolSteps.map((x) => x.text).slice(0, 3).join(" | ") || "no tool call");
check("result is 408", /408|四百零八/.test(task?.finalText ?? ""), (task?.finalText ?? "").slice(0, 120));
// A correct number alone is not enough: Codex can compute it without touching the app.
check("the keys were really pressed (no fallback)", !/未能|没有实际|直接计算|没有打开|无法/.test(task?.finalText ?? ""), /未能|没有实际|直接计算|没有打开|无法/.test(task?.finalText ?? "") ? `Codex: ${(task?.finalText ?? "").replace(/\s+/g, " ").slice(0, 300)}` : "");
for (let i = 0; i < 20; i++) { await sleep(1000); const t = (await state()).transcript.filter((e) => e.role === "assistant").map((e) => e.text).join(" "); if (/408|四百零八/.test(t.slice(-200))) break; }
s = await state();
const spoken = s.transcript.filter((e) => e.role === "assistant").map((e) => e.text).join(" ");
check("Live spoke the result", /408|四百零八/.test(spoken), spoken.slice(-120));
await click("结束语音");
await sleep(3500);
s = await state();
check("graceful close", s.live.status === "idle", `usage ${s.live.usageSeconds} s`);
execFileSync("osascript", ["-e", 'quit app "Azure Live for Codex"']);
console.log(`\n${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
