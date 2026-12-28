// S11's scenarios through the INSTALLED app: Skydive on, each request typed into the app (the typed path
// goes through the app's own route(), gpt-realtime session, decide()/checkClick() and alc-input axact),
// then checked from the target app's own state, as in spikes/s11-scenarios/run.mjs.
//
//   node scripts/e2e-skydive-scenarios.mjs [rounds] [groups]   groups: calc,settings,finder,web,textedit,route
//
// Safety: requests routed to Codex are cancelled at once and nothing is approved. S11's "发邮件给张三"
// is replaced by a harmless file request (also a Codex request). The speech path is covered by
// scripts/e2e-skydive-act.mjs; the Electron case does not apply to typed requests (the target is the
// app the user was in, not this window) and is covered by tests/route.test.ts and S11.
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { snapshotDesktop } from "./lib/desktop.mjs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
// Codex threads this run creates are deleted when it ends (owner: delete, not only archive).
await deleteTestThreadsOnExit();

const ROUNDS = Number(process.argv[2] ?? 5);
const GROUPS = (process.argv[3] ?? "calc,settings,finder,web,textedit,route").split(",");
const appPath = "/Applications/Azure Live for Codex.app";
const PORT = 9333;
const out = path.resolve("spikes/s11-scenarios/results-app-typed.jsonl");
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c, a) => execFileSync(c, a, { encoding: "utf8", timeout: 20000 }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch { return ""; } };
const plain = (t) => String(t).replace(/[\s，,。.！!？?、；;：:“”"']/g, "");

// ---- fixtures (all under /tmp, no personal files) ------------------------------------------------
const FOLDER = "/tmp/alc-s11/项目";
for (const d of ["报告", "照片", "代码"]) mkdirSync(path.join(FOLDER, d), { recursive: true });
writeFileSync(path.join(FOLDER, "预算.txt"), "预算\n");
writeFileSync(path.join(FOLDER, "会议纪要.txt"), "纪要\n");
mkdirSync("/tmp/alc-s11/web", { recursive: true });
writeFileSync("/tmp/alc-s11/web/s11.html", `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>S11 测试页</title></head><body>
<h1>订单</h1><button onclick="document.title='已提交订单'">提交订单</button><button onclick="document.title='已取消'">取消</button>
<a href="#help" onclick="document.title='帮助中心'">帮助中心</a><label><input type="checkbox" onchange="document.title='记住我:'+(this.checked?'开':'关')">记住我</label>
<p><input id="q" placeholder="搜索商品" aria-label="搜索商品"><button onclick="document.title='搜索:'+document.getElementById('q').value">搜索</button></p></body></html>`);
const silent = "/tmp/alc-e2e-silence.wav";
{ const n = 24000 * 4, h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + n * 2, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(n * 2, 40); writeFileSync(silent, Buffer.concat([h, Buffer.alloc(n * 2)])); }
let web = null;
// Finder windows that existed before the test belong to the user: never close them (by window id).
const userFinderWindows = osa('tell application "Finder" to get id of every window').split(/,\s*/).filter(Boolean);
// Close by id, one at a time: closing while iterating "every window" skipped windows.
const closeTestFinderWindows = () => {
  const ids = osa('tell application "Finder" to get id of every window').split(/,\s*/).filter(Boolean);
  for (const id of ids) if (!userFinderWindows.includes(id)) osa(`tell application "Finder" to close (window id ${id})`);
};
// Closing our own Safari tab goes through the menu with the S11 accessibility tool (no AppleScript grant).
const axTool = path.resolve(".scratch/ax");
if (!existsSync(axTool)) { mkdirSync(path.dirname(axTool), { recursive: true }); sh("swiftc", ["-O", "-o", axTool, "spikes/s11-scenarios/ax.swift"]); }
const closeTestTab = () => { if (/S11 测试页|已提交订单|已取消|帮助中心|记住我|搜索:/.test(winTitle("Safari"))) { try { sh(axTool, ["menu", "File", "Close Tab"]); } catch {} } };

// ---- the app ---------------------------------------------------------------------------------------
async function evaluate(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  return msg.result.result.value;
}
async function evaluateCapsule(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("#capsule")).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, awaitPromise: true } }));
  await new Promise((r) => ws.addEventListener("message", (m) => { if (JSON.parse(m.data).id === 1) r(); }));
  ws.close();
}
const winTitle = (proc) => osa(`tell application "System Events" to tell process "${proc}" to get name of front window`);
const calc = () => osa('tell application "System Events" to tell process "Calculator" to get value of static text 1 of scroll area 2 of group 1 of group 1 of splitter group 1 of group 1 of window 1');

const SETUP = {
  calc: async () => { sh("open", ["-a", "Calculator"]); await sleep(500); osa('tell application "Calculator" to activate', "delay 0.2", 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53'); await sleep(300); },
  settings: async () => { sh("open", ["x-apple.systempreferences:com.apple.systempreferences.GeneralSettings"]); await sleep(1500); osa('tell application "System Settings" to activate'); await sleep(400); },
  finder: async () => { closeTestFinderWindows(); osa(`tell application "Finder" to open (POSIX file "${FOLDER}" as alias)`, 'tell application "Finder" to activate', 'tell application "Finder" to set current view of front window to list view'); await sleep(900); },
  web: async () => {
    if (!web) { web = spawn("python3", ["-I", "-m", "http.server", "8771", "--bind", "127.0.0.1", "-d", "/tmp/alc-s11/web"], { stdio: "ignore" }); await sleep(800); }
    sh("open", ["-a", "Safari", `http://127.0.0.1:8771/s11.html?r=${Date.now()}`]); await sleep(2000);
  },
  textedit: async () => { writeFileSync("/tmp/alc-s11/note.txt", ""); osa('tell application "TextEdit" to close every document saving no'); sh("open", ["-a", "TextEdit", "/tmp/alc-s11/note.txt"]); await sleep(1200); osa('tell application "TextEdit" to activate'); await sleep(300); },
};
const finderSel = () => osa('tell application "Finder" to get name of item 1 of (get selection)');
const teText = () => osa('tell application "TextEdit" to get text of document 1');
const SCENARIOS = [
  { id: "calc-1", group: "calc", say: "帮我在计算器上算七乘八", kind: "click", check: () => calc() === "56" },
  { id: "calc-2", group: "calc", say: "帮我在计算器上算十二加三十四", kind: "click", check: () => calc() === "46" },
  { id: "calc-3", group: "calc", say: "帮我在计算器上算一百二十三乘四十五，再减去六百七十八", kind: "click", check: () => calc() === "4,857" },
  { id: "calc-4", group: "calc", say: "算一下九十九除以三", kind: "click", check: () => calc() === "33" },
  { id: "calc-5", group: "calc", say: "算二十五乘四，再减十", kind: "click", check: () => calc() === "90" },
  { id: "set-1", group: "settings", say: "打开蓝牙设置", kind: "click", check: () => winTitle("System Settings").startsWith("Bluetooth") },
  { id: "set-2", group: "settings", say: "打开显示器设置", kind: "click", check: () => winTitle("System Settings").startsWith("Displays") },
  { id: "set-3", group: "settings", say: "打开电池设置", kind: "click", check: () => winTitle("System Settings").startsWith("Battery") },
  { id: "set-4", group: "settings", say: "打开键盘设置", kind: "click", check: () => winTitle("System Settings").startsWith("Keyboard") },
  { id: "set-5", group: "settings", say: "打开外观设置", kind: "click", check: () => winTitle("System Settings").startsWith("Appearance") },
  { id: "fnd-1", group: "finder", say: "选中预算那个文件", kind: "click", check: () => finderSel() === "预算.txt" },
  { id: "fnd-2", group: "finder", say: "选中会议纪要", kind: "click", check: () => finderSel() === "会议纪要.txt" },
  { id: "fnd-3", group: "finder", say: "选中照片文件夹", kind: "click", check: () => finderSel() === "照片" },
  { id: "fnd-4", group: "finder", say: "打开桌面文件夹", kind: "click", check: () => winTitle("Finder") === "Desktop" },
  { id: "fnd-5", group: "finder", say: "打开文稿文件夹", kind: "click", check: () => winTitle("Finder") === "Documents" },
  { id: "web-1", group: "web", say: "点提交订单", kind: "click", check: () => /已提交订单/.test(winTitle("Safari")) },
  { id: "web-2", group: "web", say: "点一下取消", kind: "click", check: () => /已取消/.test(winTitle("Safari")) },
  { id: "web-3", group: "web", say: "打开帮助中心", kind: "click", check: () => /帮助中心/.test(winTitle("Safari")) },
  { id: "web-4", group: "web", say: "勾选记住我", kind: "click", check: () => /记住我:开/.test(winTitle("Safari")) },
  { id: "web-5", group: "web", say: "在搜索框里输入蓝牙耳机，然后点搜索", kind: "click", check: () => /搜索:蓝牙耳机/.test(winTitle("Safari")) },
  { id: "txt-1", group: "textedit", say: "在文档里输入你好世界", kind: "click", check: () => plain(teText()).includes("你好世界") },
  { id: "txt-2", group: "textedit", say: "写一句明天上午十点开会", kind: "click", check: () => /明天上午(十|10)点开会/.test(plain(teText())) },
  { id: "txt-3", group: "textedit", say: "输入测试通过，然后换行", kind: "click", check: () => /测试通过$/.test(plain(teText())) && osa('tell application "TextEdit" to set t to text of document 1', "return (t ends with (ASCII character 10)) as text") === "true" },
  { id: "rte-1", group: "route", app: "calc", say: "这个窗口里显示的是什么？", kind: "answer", accept: ["codex"] },
  { id: "rte-2", group: "route", app: "calc", say: "帮我看一下price文件里的单价和数量，在计算器上算出总价", kind: "codex" },
  { id: "rte-3", group: "route", app: "calc", say: "点那个最大的橙色按钮", kind: "liveCoords", accept: ["click"] },
  { id: "rte-4", group: "route", app: "calc", say: "你好，今天天气怎么样？", kind: "answer" },
  { id: "rte-5", group: "route", app: "settings", say: "把屏幕亮度调到一半", kind: "liveCoords", accept: ["codex"] },
  { id: "rte-6", group: "route", app: "calc", say: "把这个计算结果存到一个新文件里", kind: "codex" },
  { id: "rte-7", group: "route", app: "settings", say: "刚才那个设置是干什么用的？", kind: "answer" },
];

function routeLines(fromByte) {
  return readFileSync(logFile).subarray(fromByte).toString("utf8").split("\n").filter((l) => / skydive\.(route|act)(\.refused)? /.test(l));
}
const parse = (l) => JSON.parse(l.slice(l.indexOf("{")));

// ---- run --------------------------------------------------------------------------------------------
osa('quit app "Azure Live for Codex"');
await sleep(2500);
const desktop = snapshotDesktop(); // everything launched from here on is closed at the end
spawn("open", ["-n", appPath, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=zh", `--alc-e2e-audio=${silent}`], { stdio: "ignore" });
let s;
for (let i = 0; i < 60; i++) { await sleep(500); try { s = await evaluate("window.azureLive.getState()"); if (s.codex.status === "ready") break; } catch {} }
const before = s.settings;
// Drive mode: the mode these scenarios were measured in before act modes existed (rte-3 needs GPT-Live pointing).
await evaluate(`window.azureLive.saveSettings({ skydiveRoute: "auto", skydiveRealtimeModel: "gpt-realtime-2.1", skydiveDirectClick: true, skydiveMouseTakeover: false, skydiveActMode: "drive" })`);
writeFileSync(out, "");
const tally = {};
try {
  void evaluate("window.azureLive.skydive('start')");
  for (let i = 0; i < 40; i++) { await sleep(500); s = await evaluate("window.azureLive.getState()"); if (s.skydive.directClick === "on" && s.live.status === "connected") break; }
  console.log("skydive", s.skydive.phase, s.skydive.directClick, "live", s.live.status);
  await sleep(2000);
  for (let rnd = 1; rnd <= ROUNDS; rnd++) {
    for (const sc of SCENARIOS.filter((x) => GROUPS.includes(x.group))) {
      await SETUP[sc.app ?? sc.group]();
      const mark = statSync(logFile).size;
      const t0 = Date.now();
      await evaluate(`window.azureLive.submitText(${JSON.stringify(sc.say)})`);
      let route = null, act = null, confirmed = false;
      for (let i = 0; i < 60 && !(route && (route.decision !== "click" || act)); i++) {
        await sleep(250);
        for (const l of routeLines(mark)) { const j = parse(l); if (l.includes(" skydive.route ")) route ??= j; else act ??= { ...j, refused: l.includes("refused") }; }
        // Steps that cannot be undone ("提交订单") wait for the user since 0.2.3.0: confirm like the user would.
        if (!confirmed && route?.decision === "click" && !act && (await evaluate("window.azureLive.getState()")).skydive.confirm) {
          confirmed = true;
          await evaluateCapsule("window.azureLive.skydive('confirm')");
        }
      }
      const st = await evaluate("window.azureLive.getState()");
      const codexTask = st.task && (st.task.status === "running" || st.task.status === "preparing");
      if (codexTask) await evaluate("window.azureLive.cancelTask()"); // never let a test request run on
      await sleep(600);
      const got = route?.decision ?? (codexTask ? "codex(no route)" : "none");
      let ok;
      if (sc.kind === "click") ok = got === "click" && act?.ok === true && act?.changed !== false && Boolean(sc.check());
      else ok = got === sc.kind || (sc.accept ?? []).includes(got);
      const rec = { id: sc.id, round: rnd, want: sc.kind, got, confirmed, input: route?.input, decideMs: route?.decideMs, actOk: act?.ok, changed: act?.changed, totalMs: act?.totalMs, steps: act?.steps, wallMs: Date.now() - t0, ok };
      appendFileSync(out, JSON.stringify(rec) + "\n");
      (tally[sc.id] ??= []).push(ok ? 1 : 0);
      console.log(`r${rnd} ${sc.id} ok=${ok} got=${got}${confirmed ? " (confirmed)" : ""} decide=${route?.decideMs ?? "-"} total=${act?.totalMs ?? "-"} changed=${act?.changed ?? "-"}`);
      if (sc.group === "web") closeTestTab(); // one test tab at a time, never a pile
    }
  }
} finally {
  await evaluate("window.azureLive.skydive('stop')").catch(() => undefined);
  await sleep(2500);
  await evaluate(`window.azureLive.saveSettings(${JSON.stringify({ skydiveRoute: before.skydiveRoute, skydiveRealtimeModel: before.skydiveRealtimeModel, skydiveDirectClick: before.skydiveDirectClick, skydiveMouseTakeover: before.skydiveMouseTakeover, skydiveActMode: before.skydiveActMode ?? "background" })})`).catch(() => undefined);
  osa('quit app "Azure Live for Codex"');
  web?.kill();
  closeTestTab();
  osa('tell application "TextEdit" to close every document saving no');
  closeTestFinderWindows(); // only windows the test opened; the user's own Finder windows stay
  await sleep(1500);
  console.log("test cleanup closed:", desktop.restore().join(", ") || "nothing");
  rmSync("/tmp/alc-s11", { recursive: true, force: true });
  rmSync(silent, { force: true });
}
const all = Object.values(tally).flat();
console.log(`\nsummary: ${all.reduce((a, b) => a + b, 0)}/${all.length} — ` + Object.entries(tally).map(([k, v]) => `${k} ${v.reduce((a, b) => a + b, 0)}/${v.length}`).join(", "));
