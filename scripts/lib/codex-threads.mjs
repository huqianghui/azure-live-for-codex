// Codex threads made by tests are DELETED after every run (owner, 2026-12-24: "每次测试完，也删除不仅仅归档"):
// they show up in the Codex history and in the ChatGPT desktop app. Uses its own `codex app-server` over stdio
// and only the stable methods thread/list and thread/delete.
//
//   const before = await snapshotThreads();   // at the start of a test
//   ...
//   await deleteTestThreads(before);           // in `finally`: new threads that the test made
//
// A thread counts as the test's only when it is NEW since the snapshot AND either carries the app's own name
// prefix ("Azure Live：") or runs in a test directory under /tmp — threads the owner starts meanwhile in another
// Codex client are never touched.
import { spawn } from "node:child_process";
import readline from "node:readline";

export const TEST_CWD = /^\/(private\/)?tmp\//;
export const APP_PREFIX = "Azure Live：";
/** The English app names its threads "Azure Live: …". */
export const APP_PREFIX_EN = "Azure Live: ";

/** The Skydive warm-up turn's text (src/main/skydive/controller.ts WARMUP): older versions kept these threads. */
export const WARMUP_PREFIX = "初始化：用 node_repl 的 js 工具";

export function isTestThread(t) {
  const name = String(t.name ?? "");
  return Boolean(name.startsWith(APP_PREFIX) || name.startsWith(APP_PREFIX_EN) || name.startsWith(WARMUP_PREFIX) || (t.cwd && TEST_CWD.test(String(t.cwd))));
}

export class CodexRpc {
  constructor(bin = process.env.CODEX_BIN || "codex") {
    this.child = spawn(bin, ["app-server"], { stdio: ["pipe", "pipe", "ignore"] });
    this.seq = 0;
    this.waiting = new Map();
    readline.createInterface({ input: this.child.stdout }).on("line", (l) => {
      let j;
      try { j = JSON.parse(l); } catch { return; }
      if (j.id !== undefined && this.waiting.has(j.id)) { this.waiting.get(j.id)(j); this.waiting.delete(j.id); }
    });
  }
  request(method, params = {}, timeoutMs = 20000) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.waiting.delete(id); reject(new Error(`${method} timed out`)); }, timeoutMs);
      this.waiting.set(id, (j) => { clearTimeout(t); j.error ? reject(new Error(j.error.message ?? JSON.stringify(j.error))) : resolve(j.result); });
      this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }
  async init() {
    await this.request("initialize", { clientInfo: { name: "alc-test-cleanup", title: "test cleanup", version: "0" } });
    this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "initialized" }) + "\n");
    return this;
  }
  close() { try { this.child.kill(); } catch { /* gone */ } }
}

/** Every thread, archived ones included: [{ id, name, cwd, archived }]. */
export async function listThreads(rpc) {
  const out = [];
  for (const archived of [false, true]) {
    let cursor = null;
    for (let page = 0; page < 50; page++) {
      const r = await rpc.request("thread/list", { archived, cursor, limit: 100 });
      for (const t of r.data ?? r.threads ?? []) out.push({ id: t.id, name: t.name ?? t.title ?? t.preview ?? "", cwd: t.cwd ?? t.path ?? "", archived });
      cursor = r.nextCursor ?? null;
      if (!cursor) break;
    }
  }
  return out;
}

export async function snapshotThreads() {
  const rpc = await new CodexRpc().init();
  try { return new Set((await listThreads(rpc)).map((t) => t.id)); } finally { rpc.close(); }
}

/** Delete threads created since `before` that the test made; returns their names. */
export async function deleteTestThreads(before) {
  const rpc = await new CodexRpc().init();
  try {
    const gone = [];
    for (const t of await listThreads(rpc)) {
      if (before.has(t.id) || !isTestThread(t)) continue;
      await rpc.request("thread/delete", { threadId: t.id });
      gone.push(t.name || t.id);
    }
    return gone;
  } finally {
    rpc.close();
  }
}

/**
 * One line at the top of a test: snapshot now, delete the test's new threads when the script ends — through
 * process.exit (most scripts) or a natural end (beforeExit), including early exits after a failure.
 */
export async function deleteTestThreadsOnExit() {
  const before = await snapshotThreads().catch((e) => (console.log("thread snapshot failed:", e.message), null));
  if (!before) return;
  const exit = process.exit.bind(process);
  let done = false;
  const run = async (code) => {
    if (done) return exit(code);
    done = true;
    try {
      const gone = await deleteTestThreads(before);
      console.log("test cleanup deleted Codex threads:", gone.length ? gone.join(" · ") : "none");
    } catch (e) {
      console.log("thread cleanup failed:", e.message);
    }
    exit(code);
  };
  process.exit = (code) => void run(code ?? process.exitCode ?? 0);
  process.on("beforeExit", () => { if (!done) void run(process.exitCode ?? 0); });
}
