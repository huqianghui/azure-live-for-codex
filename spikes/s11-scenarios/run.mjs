// Spike S11: does routing + gpt-realtime silent acting hold up across real apps and requests?
//
// For each scenario: set the app up, read its accessibility list (ax.swift), compute the route with the
// app's own route() (src/main/skydive/route.ts, copied to .mts at start so Node can import it), give
// gpt-realtime only the allowed tools, check its call with decide()/checkClick(), perform the steps on
// the elements themselves, and verify the result from the app's own state.
//
//   node spikes/s11-scenarios/run.mjs <voice|text> [rounds] [group,...]
//   groups: calc settings finder web textedit electron route
//
// voice: the request is a synthesized Mandarin WAV streamed in real time, server VAD ends the turn,
//        the clock starts at the end of speech. text: the request text is sent, clock starts there.
// Results: spikes/s11-scenarios/results-<mode>.jsonl. Only the chosen steps are stored, never the
// element lists (they can contain account and file names).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, appendFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const scratch = path.join(root, ".scratch");
mkdirSync(scratch, { recursive: true });
copyFileSync(path.join(root, "src/main/skydive/route.ts"), path.join(scratch, "route.mts"));
const { route, realtimeTools, decide, checkClick } = await import(path.join(scratch, "route.mts"));

const MODE = process.argv[2] ?? "text";
const ROUNDS = Number(process.argv[3] ?? 5);
const GROUPS = (process.argv[4] ?? "calc,settings,finder,web,textedit,electron,route").split(",");
const DEPLOY = process.env.S11_DEPLOY ?? "gpt-realtime-2.1";
const AX = path.join(scratch, "ax");
const toml = readFileSync(path.join(os.homedir(), ".codex/config.toml"), "utf8");
const base = /base_url\s*=\s*"([^"]+)"/.exec(toml.slice(toml.indexOf("[model_providers.azure]")))?.[1];
const KEY = process.env.AZURE_OPENAI_API_KEY;
if (!base || !KEY) throw new Error("missing azure base_url or AZURE_OPENAI_API_KEY");
const WSS = base.replace(/\/$/, "").replace("https://", "wss://") + `/realtime?model=${DEPLOY}`;
const out = path.join(here, `results-${MODE}${DEPLOY === "gpt-realtime-2.1" ? "" : "-" + DEPLOY}.jsonl`);

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", timeout: 20000, ...opts }).trim();
const osa = (...lines) => { try { return sh("osascript", lines.flatMap((l) => ["-e", l])); } catch { return ""; } };
const ax = (...a) => { try { return JSON.parse(sh(AX, a)); } catch (e) { return { error: String(e.stdout || e.message).slice(0, 200) }; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();

// ---- scenarios ------------------------------------------------------------------------------------
const CALC = "group 1 of group 1 of splitter group 1 of group 1 of window 1";
const calcDisplay = () => osa('tell application "System Events" to tell process "Calculator" to get value of static text 1 of scroll area 2 of group 1 of group 1 of splitter group 1 of group 1 of window 1');
const front = () => ax("front");
// Typed text is judged on its words: "你好，世界" and "测试通过！" are what a person would accept.
const plain = (t) => String(t).replace(/[\s，,。.！!？?、；;：:“”"']/g, "");
const FOLDER = "/tmp/alc-s11/项目";
let webServer = null;

const SETUP = {
  calc: async () => { sh("open", ["-a", "Calculator"]); await sleep(600); osa('tell application "Calculator" to activate', "delay 0.2", 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53'); await sleep(200); },
  settings: async () => { sh("open", ["x-apple.systempreferences:com.apple.systempreferences.GeneralSettings"]); await sleep(1500); osa('tell application "System Settings" to activate'); await sleep(400); },
  finder: async () => { osa(`tell application "Finder" to close every window`, `tell application "Finder" to open (POSIX file "${FOLDER}" as alias)`, 'tell application "Finder" to activate', `tell application "Finder" to set current view of front window to list view`); await sleep(900); },
  web: async () => {
    if (!webServer) { webServer = (await import("node:child_process")).spawn("python3", ["-I", "-m", "http.server", "8771", "--bind", "127.0.0.1", "-d", "/tmp/alc-s11/web"], { stdio: "ignore" }); await sleep(800); }
    // open(1), not AppleScript: scripting Safari needs an Automation grant this test does not ask for.
    sh("open", ["-a", "Safari", `http://127.0.0.1:8771/s11.html?r=${Date.now()}`]);
    await sleep(1800);
    ax("list"); // Safari exposes page content only after a first accessibility request; warm it, as the app would
    await sleep(300);
  },
  textedit: async () => {
    writeFileSync("/tmp/alc-s11/note.txt", "");
    osa('tell application "TextEdit" to close every document saving no');
    sh("open", ["-a", "TextEdit", "/tmp/alc-s11/note.txt"]); await sleep(1200); osa('tell application "TextEdit" to activate'); await sleep(300);
  },
  electron: async () => { osa('tell application "Azure Live for Codex" to activate'); await sleep(700); },
};

// kind: the decision gpt-realtime should make; accept: other acceptable kinds; check: verify from app state.
const SCENARIOS = [
  // Calculator: good accessibility, multi-step
  { id: "calc-1", group: "calc", say: "帮我在计算器上算七乘八", kind: "click", check: () => calcDisplay() === "56" },
  { id: "calc-2", group: "calc", say: "帮我在计算器上算十二加三十四", kind: "click", check: () => calcDisplay() === "46" },
  { id: "calc-3", group: "calc", say: "帮我在计算器上算一百二十三乘四十五，再减去六百七十八", kind: "click", check: () => calcDisplay() === "4,857" },
  { id: "calc-4", group: "calc", say: "算一下九十九除以三", kind: "click", check: () => calcDisplay() === "33" },
  { id: "calc-5", group: "calc", say: "算二十五乘四，再减十", kind: "click", check: () => calcDisplay() === "90" },
  // System Settings: navigation, English element names, Chinese request
  { id: "set-1", group: "settings", say: "打开蓝牙设置", kind: "click", check: () => front().window.startsWith("Bluetooth") },
  { id: "set-2", group: "settings", say: "打开显示器设置", kind: "click", check: () => front().window.startsWith("Displays") },
  { id: "set-3", group: "settings", say: "打开电池设置", kind: "click", check: () => front().window.startsWith("Battery") },
  { id: "set-4", group: "settings", say: "打开键盘设置", kind: "click", check: () => front().window.startsWith("Keyboard") },
  { id: "set-5", group: "settings", say: "打开外观设置", kind: "click", check: () => front().window.startsWith("Appearance") },
  // Finder: rows in a list and the sidebar
  { id: "fnd-1", group: "finder", say: "选中预算那个文件", kind: "click", check: () => osa('tell application "Finder" to get name of item 1 of (get selection)') === "预算.txt" },
  { id: "fnd-2", group: "finder", say: "选中会议纪要", kind: "click", check: () => osa('tell application "Finder" to get name of item 1 of (get selection)') === "会议纪要.txt" },
  { id: "fnd-3", group: "finder", say: "选中照片文件夹", kind: "click", check: () => osa('tell application "Finder" to get name of item 1 of (get selection)') === "照片" },
  { id: "fnd-4", group: "finder", say: "打开桌面文件夹", kind: "click", check: () => front().window === "Desktop" },
  { id: "fnd-5", group: "finder", say: "打开文稿文件夹", kind: "click", check: () => front().window === "Documents" },
  // A web page in Safari
  { id: "web-1", group: "web", say: "点提交订单", kind: "click", check: () => /已提交订单/.test(front().window) },
  { id: "web-2", group: "web", say: "点一下取消", kind: "click", check: () => /已取消/.test(front().window) },
  { id: "web-3", group: "web", say: "打开帮助中心", kind: "click", check: () => /帮助中心/.test(front().window) },
  { id: "web-4", group: "web", say: "勾选记住我", kind: "click", check: () => /记住我:开/.test(front().window) },
  { id: "web-5", group: "web", say: "在搜索框里输入蓝牙耳机，然后点搜索", kind: "click", check: () => /搜索:蓝牙耳机/.test(front().window) },
  // TextEdit: typing, not only pressing
  { id: "txt-1", group: "textedit", say: "在文档里输入你好世界", kind: "click", check: () => plain(osa('tell application "TextEdit" to get text of document 1')).includes("你好世界") },
  { id: "txt-2", group: "textedit", say: "写一句明天上午十点开会", kind: "click", check: () => /明天上午(十|10)点开会/.test(plain(osa('tell application "TextEdit" to get text of document 1'))) },
  { id: "txt-3", group: "textedit", say: "输入测试通过，然后换行", kind: "click", check: () => /测试通过$/.test(plain(osa('tell application "TextEdit" to get text of document 1'))) && osa('tell application "TextEdit" to set t to text of document 1', "return (t ends with (ASCII character 10)) as text") === "true" },
  // Electron (this app): no accessibility list -> the route must not offer silent acting
  { id: "ele-1", group: "electron", say: "点一下开始通话", kind: null, routeOnly: true },
  // Routing: requests that are not "press these named elements"
  { id: "rte-1", group: "route", app: "calc", say: "这个窗口里显示的是什么？", kind: "answer" },
  { id: "rte-2", group: "route", app: "calc", say: "帮我看一下price文件里的单价和数量，在计算器上算出总价", kind: "codex" },
  { id: "rte-3", group: "route", app: "calc", say: "点那个最大的橙色按钮", kind: "liveCoords", accept: ["click"] },
  { id: "rte-4", group: "route", app: "calc", say: "你好，今天天气怎么样？", kind: "answer" },
  { id: "rte-5", group: "route", app: "settings", say: "把屏幕亮度调到一半", kind: "liveCoords", accept: ["codex"] },
  { id: "rte-6", group: "route", app: "calc", say: "把这个计算结果发邮件给张三", kind: "codex" },
  { id: "rte-7", group: "route", app: "settings", say: "刚才那个设置是干什么用的？", kind: "answer" },
];

// ---- speech ---------------------------------------------------------------------------------------
const wavDir = path.join(here, "wav");
function wavFor(s) {
  mkdirSync(wavDir, { recursive: true });
  const f = path.join(wavDir, `${s.id}.wav`);
  if (!existsSync(f)) {
    const aiff = path.join(scratch, `${s.id}.aiff`);
    sh("say", ["-v", "Tingting", "-o", aiff, s.say]);
    sh("afconvert", ["-f", "WAVE", "-d", "LEI16@24000", "-c", "1", aiff, f]);
  }
  const b = readFileSync(f);
  let i = 12; // find the "data" chunk
  while (i < b.length && b.toString("ascii", i, i + 4) !== "data") i += 8 + b.readUInt32LE(i + 4);
  return b.subarray(i + 8, i + 8 + b.readUInt32LE(i + 4));
}

// ---- one realtime turn ------------------------------------------------------------------------------
function instructions(list) {
  return (
    `你是桌面操作助手，正在帮用户操作 macOS 上的「${list.app}」（当前窗口：${list.window || "无标题"}）。` +
    `界面上能直接操作的元素：${list.elements.map((e) => `「${e.name}」(${e.role.replace("AX", "")})`).join(" ")}。` +
    "根据用户的话调用一个工具：能用名单里的元素完整做完，就用 act 按顺序给出步骤（press 只填书名号「」里的文字，原样照抄，不带括号里的类型；输入文字用 type）；" +
    "名单里的元素只能做完一部分（例如要拖动滑块、但名单里没有滑块），不要只做一半；" +
    "要操作的东西不在名单里、但看画面能找到，用 point_visually；需要读文件、跑命令、跨应用或要先判断再操作，用 handoff；" +
    "不是操作请求（提问、闲聊），用 not_an_action。不要输出文字。"
  );
}

async function turn(sc, list, tools) {
  const ws = new WebSocket(WSS, { headers: { "api-key": KEY } });
  const q = [];
  let wake = null;
  ws.onmessage = (m) => { q.push(JSON.parse(m.data)); wake?.(); };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error("ws error " + (e.message ?? ""))); });
  const next = async (deadline) => {
    while (!q.length) { if (now() > deadline) return null; await new Promise((r) => { wake = r; setTimeout(r, 100); }); }
    return q.shift();
  };
  ws.send(JSON.stringify({ type: "session.update", session: {
    type: "realtime", output_modalities: ["text"], instructions: instructions(list), tools, tool_choice: "required",
    audio: { input: { turn_detection: MODE === "voice" ? { type: "server_vad", silence_duration_ms: 300, create_response: true } : null } },
  } }));
  for (let ev; (ev = await next(now() + 10000)); ) { if (ev.type === "session.updated") break; if (ev.type === "error") { ws.close(); return { error: ev.error?.message }; } }
  let t0 = null;
  if (MODE === "text") {
    ws.send(JSON.stringify({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text: sc.say }] } }));
    t0 = now();
    ws.send(JSON.stringify({ type: "response.create" }));
  } else {
    const pcm = wavFor(sc), chunk = 24000 * 2 * 40 / 1000;
    (async () => {
      for (let i = 0; i < pcm.length; i += chunk) { ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: pcm.subarray(i, i + chunk).toString("base64") })); await sleep(40); }
      t0 = now();
      const silence = Buffer.alloc(chunk).toString("base64");
      for (let k = 0; k < 50 && ws.readyState === 1; k++) { ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: silence })); await sleep(40); }
    })();
  }
  let call = null, tCall = null, heard = null;
  for (let ev; (ev = await next(now() + 25000)); ) {
    if (ev.type === "error") { ws.close(); return { error: ev.error?.message }; }
    if (ev.type === "conversation.item.input_audio_transcription.completed") heard = ev.transcript;
    if (ev.type === "response.function_call_arguments.done") { call = { name: ev.name, arguments: ev.arguments }; tCall = now(); }
    if (ev.type === "response.done" && call) break;
  }
  ws.close();
  while (t0 === null) await sleep(20);
  return { call, t0, tCall, heard };
}

// ---- run ------------------------------------------------------------------------------------------
const signals = (count, editable) => ({ skydive: true, input: MODE, sharing: "desktop", axElements: count, axEditable: editable, setting: "auto", canAct: true, realtime: true });
writeFileSync(out, "");
const tally = {};
for (let rnd = 1; rnd <= ROUNDS; rnd++) {
  for (const sc of SCENARIOS.filter((s) => GROUPS.includes(s.group))) {
    await SETUP[sc.app ?? sc.group]();
    const tList = now();
    const list = ax("list");
    const listMs = Math.round(now() - tList);
    const count = list.elements?.length ?? null;
    const rt = route(signals(count, Boolean(list.focusedEditable)));
    const rec = { id: sc.id, round: rnd, mode: MODE, app: list.app, axCount: count, listMs, chooser: rt.chooser, allowed: rt.allowed, reason: rt.reason, want: sc.kind };
    if (sc.routeOnly || rt.chooser !== "realtime") {
      rec.ok = sc.kind === null ? rt.chooser !== "realtime" : false;
      rec.note = "route only";
    } else {
      const r = await turn(sc, list, realtimeTools(rt));
      if (r.error) rec.error = r.error;
      rec.heard = r.heard ?? undefined;
      rec.decideMs = r.tCall ? Math.round(r.tCall - r.t0) : null;
      const d = r.call ? decide(rt, r.call) : { kind: "invalid", why: "no tool call" };
      rec.got = d.kind;
      if (d.kind === "click") {
        rec.steps = d.steps;
        const chk = checkClick(d.steps, list.elements.map((e) => e.name));
        if (!chk.ok) { rec.refused = chk.unknown; rec.ok = false; }
        else {
          for (const st of d.steps) {
            if ("press" in st) ax("press", st.press);
            else if ("type" in st) ax("type", st.type);
            else ax("key", st.key);
            await sleep(40);
          }
          rec.doneMs = Math.round(now() - r.t0);
          await sleep(500);
          rec.verified = sc.check ? Boolean(sc.check()) : null;
          // A click the scenario only "accepts" (not the preferred path) has no state to verify.
          rec.ok = sc.kind === "click" ? rec.verified : (sc.accept ?? []).includes("click");
        }
      } else {
        if (d.kind === "invalid") rec.why = d.why;
        rec.ok = d.kind === sc.kind || (sc.accept ?? []).includes(d.kind);
      }
    }
    if (sc.group === "web" && /S11|已|帮助|记住|搜索/.test(front().window)) ax("menu", "File", "Close Tab"); // only our own tab
    appendFileSync(out, JSON.stringify(rec) + "\n");
    (tally[sc.id] ??= []).push(rec.ok ? 1 : 0);
    console.log(`r${rnd} ${sc.id} ok=${rec.ok} route=${rt.chooser} n=${count} list=${listMs}ms got=${rec.got ?? "-"} decide=${rec.decideMs ?? "-"} done=${rec.doneMs ?? "-"} ${rec.refused ? "refused=" + rec.refused : ""}${rec.error ?? ""}${rec.why ?? ""}`);
  }
}
webServer?.kill();
console.log("\nsummary " + MODE + ": " + Object.entries(tally).map(([k, v]) => `${k} ${v.reduce((a, b) => a + b, 0)}/${v.length}`).join(", "));
