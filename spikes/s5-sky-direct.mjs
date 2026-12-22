// Spike S5: drive @oai/sky directly (no Codex agent in the loop) through the node_repl MCP server
// that ships with the ChatGPT desktop app, configured exactly like ~/.codex/config.toml
// [mcp_servers.node_repl]. Measures per-step latency on Calculator (harmless).
// Usage: node spikes/s5-sky-direct.mjs
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { parse } from "../node_modules/smol-toml/dist/index.js";

const cfg = parse(readFileSync(path.join(os.homedir(), ".codex/config.toml"), "utf8"));
const srv = cfg.mcp_servers?.node_repl;
if (!srv) throw new Error("no [mcp_servers.node_repl] in codex config");
const env = { ...process.env, ...(srv.env ?? {}) };
const t0 = Date.now();
const ms = () => `${String(Date.now() - t0).padStart(6)}ms`;
const child = spawn(srv.command, srv.args ?? [], { stdio: ["pipe", "pipe", "pipe"], env, cwd: os.homedir() });
child.stderr.on("data", (d) => process.stderr.write(`[stderr] ${String(d).slice(0, 300)}`));
child.on("exit", (c, s) => console.log(ms(), "node_repl exit", c, s));
let id = 1;
const pending = new Map();
const rpc = (method, params) => new Promise((resolve, reject) => { const i = id++; pending.set(i, { resolve, reject }); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: i, method, params }) + "\n"); });
readline.createInterface({ input: child.stdout }).on("line", (line) => {
  let m; try { m = JSON.parse(line); } catch { console.log("non-json:", line.slice(0, 200)); return; }
  if (m.id !== undefined && pending.has(m.id) && !m.method) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
  if (m.method) console.log(ms(), "server->client", m.method, JSON.stringify(m.params ?? {}).slice(0, 200));
  if (m.id !== undefined && m.method) child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "not supported" } }) + "\n");
});
const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "azure-live-for-codex-spike", version: "0.0.1" } });
console.log(ms(), "initialize ->", JSON.stringify(init).slice(0, 300));
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const tools = await rpc("tools/list", {});
console.log(ms(), "tools:", tools.tools.map((t) => t.name).join(", "));
const jsTool = tools.tools.find((t) => t.name === "js") ?? tools.tools[0];
const text = (r) => (r?.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
async function js(code, title) {
  const t = Date.now();
  const r = await rpc("tools/call", { name: jsTool.name, arguments: { code, title } });
  const out = text(r);
  console.log(`${ms()} [${Date.now() - t} ms] ${title}${r.isError ? " ERROR" : ""}: ${out.replace(/\s+/g, " ").slice(0, 260)}`);
  return out;
}
await js(`globalThis.sky = (await import("@oai/sky")).sky; nodeRepl.write(sky.target)`, "load sky");
await js(`const apps = await sky.list_apps(); nodeRepl.write(apps.filter(a => a.isRunning).slice(0, 5).map(a => a.id).join(", "))`, "list_apps");
const state = await js(`globalThis.app = "com.apple.calculator"; const s = await sky.get_app_state({ app }); nodeRepl.write(s.text.slice(0, 1500))`, "get_app_state Calculator");
// Find element indices for keys from the accessibility text, then press 7 × 8 =
const idx = (label) => { const m = new RegExp(`(\\d+)[^\\n]*?\\b${label}\\b`).exec(state); return m ? Number(m[1]) : null; };
console.log("indices guess:", { clear: idx("All Clear") ?? idx("Clear"), seven: idx("7"), times: idx("Multiply"), eight: idx("8"), eq: idx("Equals") });
await js(`for (const k of ["Escape"]) await sky.press_key({ app, key: k }); nodeRepl.write("ok")`, "press_key Escape (clear)");
await js(`await sky.type_text({ app, text: "7*8=" }); nodeRepl.write("typed")`, "type_text 7*8=");
await js(`const s = await sky.get_app_state({ app }); nodeRepl.write((s.text.match(/[^\\n]*(56)[^\\n]*/) || ["(56 not found)"])[0])`, "read result");
child.kill("SIGTERM");
setTimeout(() => process.exit(0), 300);
