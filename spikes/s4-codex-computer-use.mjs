// Spike S4: can a Codex thread started by OUR app-server use Codex's own computer-use tooling
// (node_repl + sky service / computer-use plugin) on this Mac? Read-only task; every approval and
// MCP elicitation is logged and answered according to --approve (default: decline).
// Usage: node spikes/s4-codex-computer-use.mjs <cwd> [--approve] [prompt...]
import { spawn } from "node:child_process";
import readline from "node:readline";

const args = process.argv.slice(2);
const cwd = args[0];
const approve = args.includes("--approve");
const prompt =
  args.slice(1).filter((a) => a !== "--approve").join(" ") ||
  "用电脑操作（computer use）工具看一下：现在屏幕最前面的是哪个应用、窗口标题是什么？只读查看，不要点击、不要输入。用两行中文回答，并说明你用了哪个工具。";
const t0 = Date.now();
const ms = () => `${String(Date.now() - t0).padStart(6)}ms`;
const child = spawn(process.env.CODEX_BIN || "/opt/homebrew/bin/codex", ["app-server"], { stdio: ["pipe", "pipe", "pipe"], env: process.env });
child.stderr.on("data", (d) => process.stderr.write(`[stderr] ${String(d).slice(0, 200)}`));
let id = 1;
const pending = new Map();
const req = (method, params) => new Promise((resolve, reject) => { const i = id++; pending.set(i, { resolve, reject }); child.stdin.write(JSON.stringify({ id: i, method, params }) + "\n"); });
let done;
const finished = new Promise((r) => (done = r));
let text = "";
readline.createInterface({ input: child.stdout }).on("line", (line) => {
  const m = JSON.parse(line);
  if (m.id !== undefined && !m.method) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
  if (m.id !== undefined && m.method) {
    console.log(ms(), "SERVER REQUEST", m.method, m.params?._meta?.tool_name ?? "", JSON.stringify(m.params).slice(0, 300));
    const persist = process.env.PERSIST; // e.g. "session": answer with _meta.persist to stop repeat prompts
    const result = m.method === "mcpServer/elicitation/request" ? { action: approve ? "accept" : "decline", content: {}, ...(approve && persist ? { _meta: { persist } } : {}) } : m.method.endsWith("requestApproval") ? (m.method.includes("permissions") ? { permissions: approve ? (m.params.permissions ?? {}) : {} } : { decision: approve ? "accept" : "decline" }) : null;
    child.stdin.write(JSON.stringify(result ? { id: m.id, result } : { id: m.id, error: { code: -32000, message: "unsupported" } }) + "\n");
    return;
  }
  if (m.method === "item/agentMessage/delta") { text += m.params.delta; return; }
  if (m.method === "mcpServer/startupStatus/updated") { console.log(ms(), "mcp", m.params.name, m.params.status, m.params.error ? String(m.params.error).slice(0, 160) : ""); return; }
  if (m.method === "item/started" || m.method === "item/completed") {
    const it = m.params.item;
    const desc = it.type === "mcpToolCall" ? `${it.server}/${it.tool} ${JSON.stringify(it.arguments ?? {}).slice(0, 160)} ${it.status ?? ""} ${it.error ? "ERR " + JSON.stringify(it.error).slice(0, 200) : ""}` : it.type === "commandExecution" ? String(it.command).slice(0, 160) : it.type === "agentMessage" ? String(it.text ?? "").slice(0, 160) : "";
    if (it.type !== "userMessage" && it.type !== "reasoning") console.log(ms(), m.method, it.type, desc);
    return;
  }
  if (m.method === "turn/completed") { console.log(ms(), "turn/completed", m.params.turn.status); done(); }
});
await req("initialize", { clientInfo: { name: "azure_live_for_codex_spike", version: "0.0.1" } });
child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
const th = await req("thread/start", { cwd, approvalPolicy: "on-request", sandbox: "read-only", ephemeral: true });
const threadId = th.thread.id;
console.log(ms(), "thread", threadId, "ephemeral");
await req("turn/start", { threadId, effort: "low", input: [{ type: "text", text: prompt }] });
const timer = setTimeout(() => { console.log(ms(), "TIMEOUT"); done(); }, 240000);
await finished;
clearTimeout(timer);
console.log("\n=== answer ===\n" + text.slice(-1200));
child.kill("SIGTERM");
setTimeout(() => process.exit(0), 300);
