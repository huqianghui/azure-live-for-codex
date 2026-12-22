// Spike S6: how fast can a WARM Codex thread drive @oai/sky? One ephemeral thread; turn 1 loads sky
// and reads Calculator; later turns are single small actions. Approvals are accepted for the session.
// Usage: node spikes/s6-warm-sky-thread.mjs <model> <effort>
import { spawn } from "node:child_process";
import readline from "node:readline";

const model = process.argv[2] ?? "gpt-6.3-astra";
const effort = process.argv[3] ?? "low";
const child = spawn("/opt/homebrew/bin/codex", ["app-server"], { stdio: ["pipe", "pipe", "pipe"], env: process.env });
child.stderr.on("data", () => {});
let id = 1;
const pending = new Map();
const req = (method, params) => new Promise((resolve, reject) => { const i = id++; pending.set(i, { resolve, reject }); child.stdin.write(JSON.stringify({ id: i, method, params }) + "\n"); });
let onTurnDone = null;
let text = "";
let tools = 0;
let prompts = 0;
readline.createInterface({ input: child.stdout }).on("line", (line) => {
  const m = JSON.parse(line);
  if (m.id !== undefined && !m.method) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error).slice(0, 400))) : p.resolve(m.result); return; }
  if (m.id !== undefined && m.method) {
    prompts++;
    const r = m.method === "mcpServer/elicitation/request" ? { action: "accept", content: {}, _meta: { persist: "session" } } : m.method.includes("permissions") ? { permissions: m.params.permissions ?? {} } : { decision: "acceptForSession" };
    child.stdin.write(JSON.stringify({ id: m.id, result: r }) + "\n");
    return;
  }
  if (m.method === "item/agentMessage/delta") text += m.params.delta;
  if (m.method === "item/started" && m.params.item.type === "mcpToolCall") tools++;
  if (m.method === "turn/completed") onTurnDone?.(m.params.turn);
});
await req("initialize", { clientInfo: { name: "alc_s6", version: "0.0.1" } });
child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
const th = await req("thread/start", {
  cwd: "/tmp", approvalPolicy: "on-request", sandbox: "read-only", ephemeral: true, model,
  developerInstructions: "你是桌面操作执行器。桌面租约（用户规则里的 native-begin / native-end）在本会话开始时登记一次、结束时释放一次，中间各轮不要重复登记。操作一律用 node_repl 的 js 工具调用已加载的 globalThis.sky（@oai/sky 的 mac 窗口 API）。每轮只执行用户要求的那一两个动作，不读文档、不解释、不多做；完成后用一句话回报结果。",
}).catch((e) => ({ error: e.message }));
if (th.error) { console.log("thread/start failed:", th.error); process.exit(1); }
const threadId = th.thread.id;
console.log(`model=${th.model} provider=${th.modelProvider} effort=${effort}`);
async function turn(label, prompt) {
  text = ""; tools = 0; prompts = 0;
  const t = Date.now();
  const done = new Promise((r) => (onTurnDone = r));
  await req("turn/start", { threadId, effort, model, input: [{ type: "text", text: prompt }] });
  const res = await Promise.race([done, new Promise((r) => setTimeout(() => r({ status: "timeout" }), 180000))]);
  console.log(`${String(Date.now() - t).padStart(6)} ms  ${label}  [${res.status}, tools=${tools}, prompts=${prompts}]  ${text.replace(/\s+/g, " ").slice(-120)}`);
}
await turn("warm-up: lease + load sky + read Calculator", "按规则登记一次桌面租约（native-begin，本会话一直持有）；然后执行 globalThis.sky=(await import('@oai/sky')).sky; 再 get_app_state 读取 com.apple.calculator，记住各按键的 element_index。回报已就绪。");
await turn("action: AC", "点计算器的 AC（全部清除）键。");
await turn("action: 9 × 9 =", "依次点 9、×、9、=。");
await turn("read display", "读出计算器当前显示的数字。");
await turn("release lease", "释放本会话的桌面租约（native-end）。");
child.kill("SIGTERM");
setTimeout(() => process.exit(0), 300);
