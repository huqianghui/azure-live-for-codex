// End-to-end silent acting in the INSTALLED app (real Azure GPT-Live + gpt-realtime + real Codex).
// Skydive starts (as Control+Space would), Calculator is brought to the front, and one recording plays
// as the microphone with four requests, one per path the router can take:
//   1. "帮我在计算器上算七乘八"                         -> silent acting, display 56
//   2. "再算一下一百二十三乘四十五，再减去六百七十八"     -> silent acting, display 4,857
//   3. "现在计算器显示的是多少？"                       -> not an action: GPT-Live answers
//   4. "帮我查一下当前项目里有哪些文件"                 -> handed to Codex
// Checks come from the app's own log (skydive.route / skydive.act) and from Calculator's display.
//   node scripts/e2e-skydive-act.mjs [app] [realtime-deployment]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { snapshotDesktop } from "./lib/desktop.mjs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const app = process.argv[2] ?? "/Applications/Azure Live for Codex.app";
const deployment = process.argv[3] ?? "gpt-realtime-2.1";
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c, a) => execFileSync(c, a, { encoding: "utf8" }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch { return ""; } };
const leaseScript = path.join(os.homedir(), ".codex/jev-runtime/control.py");
const leaseStatus = () => (existsSync(leaseScript) ? JSON.parse(sh("python3", [leaseScript, "status"])) : null);
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
const display = () => osa('tell application "Calculator" to activate', "delay 0.4", 'tell application "System Events" to tell process "Calculator" to get value of static text 1 of scroll area 2 of group 1 of group 1 of splitter group 1 of group 1 of window 1') || "(no window)";

// ---- the recording: four requests with room for each to finish -----------------------------------
const STEPS = [
  { at: 10, say: "帮我在计算器上算七乘八" },
  { at: 22, say: "再算一下一百二十三乘四十五，再减去六百七十八" },
  { at: 36, say: "现在计算器显示的是多少？" },
  { at: 50, say: "帮我查一下当前项目里有哪些文件" },
];
const END = 75;
function buildWav(file) {
  const rate = 24000;
  const total = new Int16Array(rate * END);
  for (const s of STEPS) {
    const aiff = `/tmp/alc-act-${s.at}.aiff`, wav = `/tmp/alc-act-${s.at}.wav`;
    sh("say", ["-v", "Tingting", "-o", aiff, s.say]);
    sh("afconvert", ["-f", "WAVE", "-d", "LEI16@24000", "-c", "1", aiff, wav]);
    const b = readFileSync(wav);
    let i = 12;
    while (b.toString("ascii", i, i + 4) !== "data") i += 8 + b.readUInt32LE(i + 4);
    const pcm = new Int16Array(b.buffer.slice(b.byteOffset + i + 8, b.byteOffset + i + 8 + b.readUInt32LE(i + 4)));
    total.set(pcm.subarray(0, Math.min(pcm.length, total.length - s.at * rate)), s.at * rate);
  }
  const data = Buffer.from(total.buffer);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(file, Buffer.concat([h, data]));
}
const wav = "/tmp/alc-e2e-skydive-act.wav";
buildWav(wav);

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

// ---- run --------------------------------------------------------------------------------------------
osa('quit app "Azure Live for Codex"');
await sleep(2500);
const desktop = snapshotDesktop(); // everything launched from here on is closed at the end
check("lease free before start", leaseStatus()?.busy === false, JSON.stringify(leaseStatus()));
sh("open", ["-a", "Calculator"]);
const logStart = existsSync(logFile) ? statSync(logFile).size : 0;
spawn("open", ["-n", app, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${wav}`], { stdio: "ignore" });
let s;
for (let i = 0; i < 60; i++) { await sleep(500); try { s = await state(); if (s.codex.status === "ready") break; } catch {} }
const before = s.settings;
await evaluate(`window.azureLive.saveSettings({ skydiveRoute: "auto", skydiveRealtimeModel: ${JSON.stringify(deployment)}, skydiveDirectClick: true, skydiveMouseTakeover: false })`);
try {
  osa('tell application "Calculator" to activate', "delay 0.3", 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53');
  const t0 = Date.now();
  void evaluate("window.azureLive.skydive('start')");
  await sleep(3000);
  osa('tell application "Calculator" to activate'); // the app's window came forward; the user works in Calculator
  const displays = {};
  const tasks = new Map();
  for (let i = 0; i < 2 * (END + 25); i++) {
    await sleep(500);
    const sec = (Date.now() - t0) / 1000;
    if (sec > 18 && !displays.first) displays.first = display();
    if (sec > 33 && !displays.second) displays.second = display();
    if (sec > 40 && sec < 41) osa('tell application "Calculator" to activate');
    s = await state();
    if (s.approvals.length) await evaluate(`(() => { const b = [...document.querySelectorAll('.modal button')].find(b => b.textContent.trim() === '本次会话都允许') || [...document.querySelectorAll('.modal button')].find(b => b.textContent.trim() === '允许一次'); b && b.click(); return !!b; })()`);
    for (const t of [...s.history, ...(s.task ? [s.task] : [])]) tasks.set(t.id, { request: t.request, status: t.status });
    if (sec > END + 5 && !s.task) break;
  }
  const lines = readFileSync(logFile).subarray(logStart).toString("utf8").split("\n"); // logStart is a byte offset
  const routes = lines.filter((l) => l.includes("skydive.route\"") || l.includes(" skydive.route ")).map((l) => l.slice(0, 400));
  const acts = lines.filter((l) => l.includes("skydive.act")).map((l) => l.slice(0, 400));
  console.log("      skydive:", s.skydive.phase, s.skydive.message, "| directClick:", s.skydive.directClick);
  console.log("      route log:\n        " + routes.join("\n        "));
  console.log("      act log:\n        " + acts.join("\n        "));
  console.log("      tasks:", JSON.stringify([...tasks.values()]));
  console.log("      transcript:\n        " + s.transcript.slice(-16).map((e) => `${e.role[0]}: ${e.text.replace(/\s+/g, " ").slice(0, 100)}`).join("\n        "));
  const decided = (re) => routes.find((l) => re.test(l)) ?? "";
  check("accessibility granted to the app (fast actions on)", s.skydive.directClick === "on", s.skydive.directClick);
  check("7×8 → silent acting", /"decision":"click"/.test(decided(/七乘八|7乘8|七成八/)), decided(/七乘八|7乘8|七成八/).slice(-160));
  check("Calculator shows 56", displays.first === "56", displays.first);
  check("123×45−678 → silent acting", /"decision":"click"/.test(decided(/四十五|45/)), "");
  check("Calculator shows 4,857", displays.second === "4,857", displays.second);
  // GPT-Live can read it from the shared screen; Codex can read the display: both are right, the log says which.
  check("'显示的是多少' → GPT-Live or Codex, not a key press", /"decision":"(answer|codex)"/.test(decided(/显示/)), (/"decision":"(\w+)"/.exec(decided(/显示/)) ?? [])[1] ?? "none");
  // Codex either directly, or reclaimed when GPT-Live delegated after the app had left it to GPT-Live.
  const reclaimed = lines.some((l) => l.includes(" skydive.route.reclaimed ") && /文件/.test(l));
  check("'当前项目里有哪些文件' → Codex", (/"decision":"codex"/.test(decided(/项目|文件/)) || reclaimed) && [...tasks.values()].some((t) => /文件/.test(t.request)), reclaimed ? "reclaimed from GPT-Live's delegation" : "routed to Codex");
  check("no Codex task for the calculations", ![...tasks.values()].some((t) => /七乘八|四十五/.test(t.request)), JSON.stringify([...tasks.values()].map((t) => t.request)));
} finally {
  await evaluate("window.azureLive.skydive('stop')").catch(() => undefined);
  await sleep(3000);
  await evaluate(`window.azureLive.saveSettings(${JSON.stringify({ skydiveRoute: before.skydiveRoute, skydiveRealtimeModel: before.skydiveRealtimeModel, skydiveDirectClick: before.skydiveDirectClick, skydiveMouseTakeover: before.skydiveMouseTakeover })})`).catch(() => undefined);
  check("Skydive stopped, lease released", leaseStatus()?.busy === false, JSON.stringify(leaseStatus()));
  osa('quit app "Azure Live for Codex"');
  await sleep(1500);
  console.log("      test cleanup closed:", desktop.restore().join(", ") || "nothing");
  for (const s of STEPS) for (const ext of ["aiff", "wav"]) rmSync(`/tmp/alc-act-${s.at}.${ext}`, { force: true });
  rmSync(wav, { force: true });
}
console.log(`\n${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
