// Spike S11, control group: the same scenarios through the app's Codex path (codex app-server +
// @oai/sky, Skydive-style thread: one warm-up, then one turn per request). Same setup and the same
// checks as run.mjs. The clock runs from turn/start to turn/completed (no speech: the request is text).
//
//   node spikes/s11-scenarios/codex.mjs <leaseId> [rounds] [model] [effort]
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const AX = path.resolve(here, "../../.scratch/ax");
const [lease, roundsArg, modelArg, effortArg] = process.argv.slice(2);
if (!lease) throw new Error("usage: codex.mjs <leaseId> [rounds] [model] [effort]");
const ROUNDS = Number(roundsArg ?? 5), MODEL = modelArg ?? "gpt-6.1-terra", EFFORT = effortArg ?? "low";
const out = path.join(here, `results-codex-${MODEL}.jsonl`);

const sh = (c, a) => execFileSync(c, a, { encoding: "utf8", timeout: 20000 }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch { return ""; } };
const ax = (...a) => { try { return JSON.parse(sh(AX, a)); } catch { return {}; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calcDisplay = () => osa('tell application "System Events" to tell process "Calculator" to get value of static text 1 of scroll area 2 of group 1 of group 1 of splitter group 1 of group 1 of window 1');
let web = null;

const CASES = [
  { id: "calc-1", say: "帮我在计算器上算七乘八", setup: async () => { sh("open", ["-a", "Calculator"]); await sleep(600); osa('tell application "Calculator" to activate', "delay 0.2", 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53'); }, check: () => calcDisplay() === "56" },
  { id: "calc-3", say: "帮我在计算器上算一百二十三乘四十五，再减去六百七十八", setup: async () => { sh("open", ["-a", "Calculator"]); await sleep(600); osa('tell application "Calculator" to activate', "delay 0.2", 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53'); }, check: () => calcDisplay() === "4,857" },
  { id: "set-1", say: "打开蓝牙设置", setup: async () => { sh("open", ["x-apple.systempreferences:com.apple.systempreferences.GeneralSettings"]); await sleep(1500); osa('tell application "System Settings" to activate'); }, check: () => (ax("front").window ?? "").startsWith("Bluetooth") },
  { id: "fnd-1", say: "选中预算那个文件", setup: async () => { osa('tell application "Finder" to close every window', 'tell application "Finder" to open (POSIX file "/tmp/alc-s11/项目" as alias)', 'tell application "Finder" to activate', 'tell application "Finder" to set current view of front window to list view'); await sleep(900); }, check: () => osa('tell application "Finder" to get name of item 1 of (get selection)') === "预算.txt" },
  { id: "web-1", say: "点提交订单", setup: async () => {
      if (!web) { web = spawn("python3", ["-I", "-m", "http.server", "8771", "--bind", "127.0.0.1", "-d", "/tmp/alc-s11/web"], { stdio: "ignore" }); await sleep(800); }
      sh("open", ["-a", "Safari", `http://127.0.0.1:8771/s11.html?c=${Date.now()}`]); await sleep(1800); ax("list"); },
    check: () => /已提交订单/.test(ax("front").window ?? ""), after: () => ax("menu", "File", "Close Tab") },
  { id: "txt-1", say: "在文档里输入你好世界", setup: async () => { writeFileSync("/tmp/alc-s11/note.txt", ""); osa('tell application "TextEdit" to close every document saving no'); sh("open", ["-a", "TextEdit", "/tmp/alc-s11/note.txt"]); await sleep(1200); osa('tell application "TextEdit" to activate'); }, check: () => osa('tell application "TextEdit" to get text of document 1').includes("你好世界") },
];

const INSTR = [
  "你是 Azure Live 的桌面操作执行器（Skydive 模式）。",
  `桌面租约已由应用为本会话登记（lease ${lease}），不要再执行 native-begin / native-end。`,
  "每个代码块开头都写 globalThis.sky ??= (await import('@oai/sky')).sky; 然后用 sky 的 mac 窗口 API 操作当前最前面的应用。",
  "每轮只做用户这句话要求的事，做完用一句中文回报。不要读文档或技能说明。",
].join("\n");

const child = spawn("codex", ["app-server"], { stdio: ["pipe", "pipe", "ignore"] });
let id = 1; const pending = new Map(); let onDone = null; let tools = 0;
const req = (m, p) => new Promise((res, rej) => { const i = id++; pending.set(i, { res, rej }); child.stdin.write(JSON.stringify({ id: i, method: m, params: p }) + "\n"); });
readline.createInterface({ input: child.stdout }).on("line", (l) => {
  let m; try { m = JSON.parse(l); } catch { return; }
  if (m.id !== undefined && !m.method && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
  if (m.id !== undefined && m.method) { child.stdin.write(JSON.stringify({ id: m.id, result: m.method === "mcpServer/elicitation/request" ? { action: "accept", content: {}, _meta: { persist: "session" } } : { decision: "acceptForSession" } }) + "\n"); return; }
  if (m.method === "item/completed" && m.params.item.type === "mcpToolCall") tools++;
  if (m.method === "turn/completed") onDone?.(m.params);
});
const turn = (threadId, text) => new Promise(async (res) => {
  const t0 = performance.now(); tools = 0;
  const timer = setTimeout(() => { onDone = null; res({ ms: null, timeout: true }); }, 120000);
  onDone = () => { clearTimeout(timer); onDone = null; res({ ms: Math.round(performance.now() - t0), tools }); };
  await req("turn/start", { threadId, input: [{ type: "text", text }], model: MODEL, effort: EFFORT, approvalPolicy: "on-request" });
});

await req("initialize", { clientInfo: { name: "alc-s11", version: "0" } });
child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
// Same thread parameters as the app (src/main/main.ts startThread).
const th = await req("thread/start", { cwd: "/tmp/alc-s11", approvalPolicy: "on-request", sandbox: "read-only", ephemeral: true, developerInstructions: INSTR, model: MODEL, modelProvider: "azure" });
const threadId = th.thread.id;
const warm = await turn(threadId, "加载 sky，确认可用后只回答“就绪”。");
console.log("warm-up", warm);
if (ROUNDS > 0) writeFileSync(out, ""); // a warm-up-only run (rounds 0) must not wipe earlier results
for (let r = 1; r <= ROUNDS; r++) {
  for (const c of CASES) {
    await c.setup(); await sleep(300);
    const t = await turn(threadId, c.say);
    await sleep(500);
    const ok = t.ms !== null && Boolean(c.check());
    c.after?.();
    const rec = { id: c.id, round: r, model: MODEL, effort: EFFORT, ms: t.ms, tools: t.tools, ok, timeout: t.timeout ?? undefined };
    appendFileSync(out, JSON.stringify(rec) + "\n");
    console.log(`r${r} ${c.id} ok=${ok} ms=${t.ms} tools=${t.tools}`);
  }
}
web?.kill();
child.kill();
