// End-to-end check of the packaged app against REAL Azure GPT-Live and REAL Codex (costs a few cents).
// It launches the app with an injected WAV as the microphone and Chromium's test-pattern camera, runs
// the first acceptance scenario, and checks that no video frames are sent after sharing stops.
//
//   node scripts/e2e-live.mjs [path/to/Azure Live for Codex.app]
//
// Prerequisites: the app's settings.json points `workspace` at a readable test project (outside
// ~/Documents, ~/Downloads, ~/Desktop unless the app has been granted access), e.g. /tmp/alc-testproj.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = process.argv[2] ?? path.join(root, "out/Azure Live for Codex-darwin-arm64/Azure Live for Codex.app");
const wav = "/tmp/alc-scenario-e2e.wav"; // outside TCC-protected folders so the app can read it
copyFileSync(path.join(root, "spikes/fixtures/scenario-e2e.wav"), wav);
// The throwaway project the scenario talks about (/tmp is cleaned now and then): recreate it if missing.
const proj = "/tmp/alc-testproj";
if (!existsSync(path.join(proj, "client.js"))) {
  mkdirSync(proj, { recursive: true });
  writeFileSync(path.join(proj, "client.js"), [
    "// Minimal Azure OpenAI client used by the e2e scenario.",
    "const endpoint = process.env.AZURE_OPENAI_ENDPOINT;",
    "const url = `${endpoint}/openai/deployments/chat/chat/completions?api-version=2023-05-15`;",
    "export async function ask(prompt) {",
    "  const r = await fetch(url, { method: \"POST\", headers: { \"content-type\": \"application/json\" }, body: JSON.stringify({ messages: [{ role: \"user\", content: prompt }] }) });",
    "  if (!r.ok) throw new Error(`HTTP ${r.status}: resource not found`);",
    "  return (await r.json()).choices[0].message.content;",
    "}",
    "",
  ].join("\n"));
  writeFileSync(path.join(proj, "package.json"), JSON.stringify({ name: "alc-testproj", type: "module", version: "0.0.0" }, null, 2) + "\n");
  console.log("      recreated", proj);
}
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evaluate(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  if (msg.result.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 500));
  return msg.result.result.value;
}
// Buttons are found by visible text or by their title (icon buttons), as a user would read them.
const click = (label) => evaluate(`(() => { const L = ${JSON.stringify(label)}; const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === L || (b.title || '').startsWith(L)); if (!b || b.disabled) return false; b.click(); return true; })()`);
const state = () => evaluate("window.azureLive.getState()");
const shotDir = process.env.E2E_SHOTS;
async function shot(name) {
  if (!shotDir) return;
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Page.captureScreenshot", params: { format: "png" } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  (await import("node:fs")).writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(msg.result.data, "base64"));
}

// A previous instance still shutting down holds the single-instance lock and would make the new
// one exit immediately; wait until no instance is running.
for (let i = 0; i < 40; i++) {
  try { execFileSync("pgrep", ["-f", "Azure Live for Codex.app/Contents/MacOS/"]); await sleep(250); } catch { break; }
}
// Optional: E2E_CODEX_HOME runs the app against a separate Codex home (clean thread list), and
// E2E_DEMO=1 adds --alc-demo (resource name hidden) — used for README screenshots.
const openEnv = process.env.E2E_CODEX_HOME ? ["--env", `CODEX_HOME=${process.env.E2E_CODEX_HOME}`] : [];
const demoArg = process.env.E2E_DEMO === "1" ? ["--alc-demo"] : [];
spawn("open", ["-n", ...openEnv, app, "--args", ...demoArg, `--remote-debugging-port=${PORT}`, "--alc-lang=zh", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--alc-e2e-audio=${wav}`], { stdio: "ignore" });
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
let s;
for (let i = 0; i < 40; i++) { await sleep(500); try { s = await state(); if (s.codex.status === "ready") break; } catch { /* not up yet */ } }
check("app up from LaunchServices with codex ready", s?.codex.status === "ready", `${s?.env.codexPath} ${s?.env.codexVersion}`);
check("no environment problems", (s?.env.problems ?? ["?"]).length === 0, (s?.env.problems ?? []).join("; "));

await click("开始语音");
for (let i = 0; i < 40; i++) { await sleep(250); s = await state(); if (s.live.status === "connected") break; }
check("live session connected", s.live.status === "connected", `${s.live.model} video=${s.live.withVideo}`);
await click("共享画面");
await sleep(200);
await click("摄像头");
await sleep(1500);
s = await state();
check("camera shared", s.share.kind === "camera", s.share.label ?? "");

const t0 = Date.now();
let task = null;
const approvalsSeen = [];
for (let i = 0; i < 120; i++) {
  await sleep(1000);
  s = await state();
  task = s.task;
  if (i === 22) await shot("e2e-running");
  if (s.approvals.length) {
    approvalsSeen.push(s.approvals[0].title);
    await evaluate(`(() => { const bs = [...document.querySelectorAll('.modal button')]; const b = bs.find(b => b.textContent.trim() === '本次会话都允许') || bs.find(b => b.textContent.trim() === '允许一次'); b && b.click(); return !!b; })()`);
  }
  if (task && ["completed", "failed", "interrupted"].includes(task.status)) break;
}
console.log(`      approvals answered (允许): ${approvalsSeen.length ? approvalsSeen.join(" | ") : "none"}`);
const userLines = s.transcript.filter((e) => e.role === "user").map((e) => e.text).join(" | ");
check("request transcribed", /检查当前项目/.test(userLines), userLines.slice(0, 120));
check("exactly one Codex task created", !!task && s.history.length === 0, `delegations=${task?.delegationIds.length}`);
check("follow-up steered into the running task", (task?.steers ?? []).some((x) => /API/.test(x)), (task?.steers ?? []).join(" | "));
check("keyframe attached", task?.keyframe === true);
check("task completed read-only", task?.status === "completed", `${Math.round((Date.now() - t0) / 1000)} s, effort=${task?.effort}`);
check("result mentions the API version", /2023\s*[-年]\s*0?5\s*[-月]\s*15/.test(task?.finalText ?? ""), (task?.spokenSummary ?? "").slice(0, 120));
await sleep(8000);
s = await state();
await shot("e2e-done");
const spoken = s.transcript.filter((e) => e.role === "assistant").map((e) => e.text).join(" ");
check("Live spoke the conclusion", /2023|二零二三/.test(spoken), spoken.slice(-140));

// No new frames after sharing stops.
await click("共享画面");
await sleep(200);
await click("停止共享");
await sleep(1500);
const a = await evaluate("window.__alcStats()");
await sleep(3000);
const b = await evaluate("window.__alcStats()");
check("no frames after stop sharing", a.videoTrack === null && b.framesSent === a.framesSent, `frames ${a.framesSent} -> ${b.framesSent}`);
check("audio still flowing after stop sharing", b.audioBytes > a.audioBytes, `audio bytes ${a.audioBytes} -> ${b.audioBytes}`);

await click("结束语音");
for (let i = 0; i < 20; i++) { await sleep(500); s = await state(); if (s.live.status === "idle" && s.transcript.some((e) => /close_requested/.test(e.text))) break; }
check("graceful close", s.live.status === "idle" && s.transcript.some((e) => /close_requested/.test(e.text)), `usage ${s.live.usageSeconds} s`);
execFileSync("osascript", ["-e", 'quit app "Azure Live for Codex"']);
const failed = checks.filter((c) => !c.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
rmSync(wav, { force: true }); // the copied recording is the test's own temp file
process.exit(failed ? 1 : 0);
