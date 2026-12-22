// Spike S3: drive `codex app-server` over stdio JSON-RPC.
// initialize -> model/list -> thread/list -> thread/start (read-only) -> turn/start -> turn/steer -> turn/completed.
// Usage: node spikes/s3-codex-app-server.mjs <cwd> [--interrupt]
import { spawn } from "node:child_process";
import readline from "node:readline";

const cwd = process.argv[2];
const doInterrupt = process.argv.includes("--interrupt");
if (!cwd) throw new Error("usage: s3-codex-app-server.mjs <cwd>");
const CODEX = process.env.CODEX_BIN || "/opt/homebrew/bin/codex";
const t0 = Date.now();
const ms = () => `${String(Date.now() - t0).padStart(6)}ms`;

const child = spawn(CODEX, ["app-server"], { stdio: ["pipe", "pipe", "pipe"], env: process.env });
child.stderr.on("data", (d) => process.stderr.write(`[stderr] ${String(d).slice(0, 300)}`));
child.on("exit", (code, sig) => console.log(ms(), "app-server exit", code, sig));

let nextId = 1;
const pending = new Map();
function request(method, params) {
  const id = nextId++;
  child.stdin.write(JSON.stringify({ id, method, params }) + "\n");
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject, method }));
}
function notify(method, params) {
  child.stdin.write(JSON.stringify(params === undefined ? { method } : { method, params }) + "\n");
}

let turnId = null;
let threadId = null;
let agentText = "";
let steered = false;
let done;
const finished = new Promise((r) => (done = r));

readline.createInterface({ input: child.stdout }).on("line", (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { console.log(ms(), "non-json", line.slice(0, 200)); return; }
  if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined) && pending.has(msg.id)) {
    const p = pending.get(msg.id); pending.delete(msg.id);
    msg.error ? p.reject(Object.assign(new Error(`${p.method}: ${JSON.stringify(msg.error)}`), { rpc: msg.error })) : p.resolve(msg.result);
    return;
  }
  if (msg.id !== undefined && msg.method) {
    // server -> client request (approvals etc). Decline everything in this spike.
    console.log(ms(), "SERVER REQUEST", msg.method, JSON.stringify(msg.params).slice(0, 300));
    child.stdin.write(JSON.stringify({ id: msg.id, result: { decision: "decline" } }) + "\n");
    return;
  }
  const m = msg.method;
  if (m === "item/agentMessage/delta") { agentText += msg.params.delta; return; }
  if (m?.includes("Delta") || m?.includes("delta")) return;
  if (m === "item/started" || m === "item/completed") {
    const it = msg.params.item; console.log(ms(), m, it.type, (it.command || it.text || "").toString().slice(0, 120));
    if (m === "item/started" && it.type === "commandExecution" && !steered && turnId) {
      steered = true;
      if (doInterrupt) {
        request("turn/interrupt", { threadId, turnId }).then((r) => console.log(ms(), "interrupt ok", JSON.stringify(r))).catch((e) => console.log(ms(), "interrupt err", e.message));
      } else {
        request("turn/steer", { threadId, expectedTurnId: turnId, input: [{ type: "text", text: "补充：请在结论里单独一行写出 api-version 的具体值。" }] })
          .then((r) => console.log(ms(), "steer ok", JSON.stringify(r).slice(0, 200)))
          .catch((e) => console.log(ms(), "steer err", e.message));
      }
    }
    return;
  }
  if (m === "turn/completed") { console.log(ms(), "turn/completed", msg.params.turn.status, JSON.stringify(msg.params.turn.error ?? null)); done(msg.params.turn); return; }
  console.log(ms(), "notif", m, JSON.stringify(msg.params ?? {}).slice(0, 160));
});

const init = await request("initialize", { clientInfo: { name: "azure-live-for-codex-spike", title: "Azure Live for Codex (spike)", version: "0.0.1" } });
console.log(ms(), "initialize ->", JSON.stringify(init).slice(0, 300));
notify("initialized");

const models = await request("model/list", {});
const list = models.data ?? models.models ?? models;
console.log(ms(), "model/list ->", Array.isArray(list) ? list.map((m) => `${m.model}[${(m.supportedReasoningEfforts || []).map((e) => e.reasoningEffort).join("/")}] default=${m.defaultReasoningEffort}${m.isDefault ? " *" : ""}`).join("; ") : JSON.stringify(models).slice(0, 400));

const threads = await request("thread/list", { limit: 5 });
console.log(ms(), "thread/list ->", JSON.stringify((threads.data ?? threads.threads ?? []).map((t) => ({ id: t.id, cwd: t.cwd, name: t.name ?? t.preview?.slice?.(0, 30), src: t.source ?? t.originator }))).slice(0, 800));

const ts = await request("thread/start", { cwd, approvalPolicy: "on-request", sandbox: "read-only" });
threadId = ts.thread?.id;
console.log(ms(), "thread/start ->", JSON.stringify({ threadId, model: ts.model, provider: ts.modelProvider, sandbox: ts.sandbox, approval: ts.approvalPolicy, effort: ts.reasoningEffort }));

const tr = await request("turn/start", {
  threadId,
  effort: "low",
  sandboxPolicy: { type: "readOnly" },
  input: [{ type: "text", text: "只读检查当前目录的项目，看看 Azure 连接配置有什么问题。不要修改任何文件。先用 shell 命令列出文件再阅读。结论用三行以内中文。" }],
});
turnId = tr.turn.id;
console.log(ms(), "turn/start ->", turnId, tr.turn.status);

const timeout = setTimeout(() => { console.log(ms(), "TIMEOUT"); done(null); }, 240000);
const turn = await finished;
clearTimeout(timeout);
console.log("\n=== agent text ===\n" + agentText.slice(0, 1500));
console.log(ms(), "status:", turn?.status);
child.kill("SIGTERM");
setTimeout(() => process.exit(0), 500);
