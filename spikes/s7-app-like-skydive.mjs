// Spike S7: reproduce the app's Skydive path exactly (app takes the lease via the coordinator, thread
// gets SKYDIVE_INSTRUCTIONS, the warm-up turn, then one spoken step) and print every tool call's raw
// result/error, to see why the first step reported "tool not initialised".
import { execFileSync, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

const script = path.join(os.homedir(), ".codex/jev-runtime/control.py");
const begin = JSON.parse(execFileSync("python3", [script, "native-begin", "--owner", "alc-s7"]).toString());
const lease = begin.lease;
console.log("lease", JSON.stringify(begin).slice(0, 200));
const INSTR = [
  "你是 Azure Live 的桌面操作执行器（Skydive 模式）。",
  `桌面租约已由应用为本会话登记（lease ${lease}），不要再执行 native-begin / native-end。`,
  "一律用 node_repl 的 js 工具调用 globalThis.sky（@oai/sky 的 mac 窗口 API）。sky 已在第一轮加载，不要重复加载，也不要读文档或技能说明。",
  "每轮只做用户这句话要求的事，做完用一句中文回报。",
].join("\n");
const child = spawn("/opt/homebrew/bin/codex", ["app-server"], { stdio: ["pipe", "pipe", "ignore"] });
let id = 1; const pending = new Map(); let onDone = null;
const req = (m, p) => new Promise((res, rej) => { const i = id++; pending.set(i, { res, rej }); child.stdin.write(JSON.stringify({ id: i, method: m, params: p }) + "\n"); });
readline.createInterface({ input: child.stdout }).on("line", (l) => {
  const m = JSON.parse(l);
  if (m.id !== undefined && !m.method && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
  if (m.id !== undefined && m.method) { console.log("  SERVER REQUEST", m.method, String(m.params?._meta?.tool_name ?? m.params?.command ?? "").slice(0, 120)); child.stdin.write(JSON.stringify({ id: m.id, result: m.method === "mcpServer/elicitation/request" ? { action: "accept", content: {}, _meta: { persist: "session" } } : { decision: "acceptForSession" } }) + "\n"); return; }
  if (m.method === "item/completed" && m.params.item.type === "mcpToolCall") { const it = m.params.item; console.log(`  TOOL ${it.server}/${it.tool} ${it.status}\n    code: ${String(it.arguments?.code ?? "").slice(0, 200)}\n    result: ${JSON.stringify(it.result ?? it.error).slice(0, 500)}`); }
  if (m.method === "item/completed" && m.params.item.type === "commandExecution") console.log("  CMD", String(m.params.item.command).slice(0, 160));
  if (m.method === "item/completed" && m.params.item.type === "agentMessage") console.log("  SAY", m.params.item.text.slice(0, 200));
  if (m.method === "turn/completed") onDone?.();
});
await req("initialize", { clientInfo: { name: "alc_s7", version: "0.0.1" } });
child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
const th = await req("thread/start", { cwd: "/tmp", approvalPolicy: "on-request", sandbox: "read-only", ephemeral: true, model: "gpt-6.1-terra", developerInstructions: INSTR });
const turn = async (label, text) => { const t = Date.now(); const d = new Promise((r) => (onDone = r)); await req("turn/start", { threadId: th.thread.id, effort: "low", model: "gpt-6.1-terra", input: [{ type: "text", text }] }); await d; console.log(`== ${label}: ${Date.now() - t} ms`); };
await turn("warm-up", "初始化：执行 globalThis.sky = (await import('@oai/sky')).sky; 然后调用 sky.list_apps() 确认可用。只回报“就绪”。");
await turn("step", "用户刚说：帮我在计算器里先按 AC 清零");
child.kill();
execFileSync("python3", [script, "native-end", "--lease", lease]);
console.log("released", execFileSync("python3", [script, "status"]).toString().replace(/\s+/g, " "));
setTimeout(() => process.exit(0), 200);
