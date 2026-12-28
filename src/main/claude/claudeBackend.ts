// Claude as a second backend next to Codex (owner, 2026-12-25: "让它成为你的后端，和 codex 一样"). Claude Code runs
// headless (`claude -p --input-format stream-json --output-format stream-json`), one process per task; its stream is
// turned into the same notifications Codex sends (item/started, item/completed, turn/completed), so the task panel,
// steering, cancelling and the spoken result work unchanged in the delegation bridge.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import readline from "node:readline";
import { tr } from "../../shared/i18n";

export type Notify = (method: string, params: any) => void;

export interface ClaudeTurn {
  threadId: string;
  turnId: string;
}

export interface ClaudeOptions {
  bin: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  /** Files may be created and changed in the working folder (Codex's workspace-write); else read-only. */
  canWrite: boolean;
  model?: string | null;
  log?: (event: string, detail: unknown) => void;
}

/** One Claude stream-json event → Codex-shaped notifications (pure, exported for tests). */
export function translate(ev: any, ids: ClaudeTurn): { method: string; params: any }[] {
  const base = { threadId: ids.threadId, turnId: ids.turnId };
  const out: { method: string; params: any }[] = [];
  if (ev?.type === "assistant" && Array.isArray(ev.message?.content)) {
    for (const c of ev.message.content) {
      if (c.type === "text" && c.text?.trim()) out.push({ method: "item/completed", params: { ...base, item: { type: "agentMessage", phase: "commentary", text: c.text } } });
      if (c.type === "tool_use") {
        const name = String(c.name ?? "tool");
        const item =
          name === "Bash" ? { type: "commandExecution", command: String(c.input?.command ?? "") }
          : /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(name) ? { type: "fileChange", changes: [{ path: String(c.input?.file_path ?? c.input?.notebook_path ?? "") }] }
          : name === "WebSearch" ? { type: "webSearch", query: String(c.input?.query ?? "") }
          : { type: "mcpToolCall", server: "claude", tool: name };
        out.push({ method: "item/started", params: { ...base, item } });
      }
    }
  }
  if (ev?.type === "user" && Array.isArray(ev.message?.content) && ev.message.content.some((c: any) => c.type === "tool_result")) {
    out.push({ method: "item/completed", params: { ...base, item: { type: "commandExecution" } } });
  }
  if (ev?.type === "result") {
    const text = typeof ev.result === "string" ? ev.result : "";
    if (text.trim()) out.push({ method: "item/completed", params: { ...base, item: { type: "agentMessage", phase: "final", text } } });
    out.push({ method: "turn/completed", params: { ...base, turn: { id: ids.turnId, status: ev.is_error ? "failed" : "completed", error: ev.is_error ? { message: text || ev.subtype || "Claude 出错" } : undefined } } });
  }
  return out;
}

export class ClaudeBackend {
  private child: ChildProcessWithoutNullStreams | null = null;
  private ids: ClaudeTurn | null = null;
  private seq = 0;
  private done = false;

  constructor(private readonly opts: ClaudeOptions, private readonly notify: Notify) {}

  get running(): boolean {
    return Boolean(this.child && !this.done);
  }

  /** Start one task. The prompt is the same text a Codex turn would get. */
  start(prompt: string, threadId = `claude:${Date.now()}`): ClaudeTurn {
    this.stop();
    const ids = { threadId, turnId: `claude-turn-${++this.seq}` };
    this.ids = ids;
    this.done = false;
    const args = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
      "--permission-mode", this.opts.canWrite ? "acceptEdits" : "default"];
    // Writing documents (pptx / xlsx / docx) needs a shell for python; read-only keeps Claude to reading.
    if (this.opts.canWrite) args.push("--allowedTools", "Bash", "Read", "Write", "Edit", "Glob", "Grep");
    if (this.opts.model) args.push("--model", this.opts.model);
    // A working folder that no longer exists (/tmp is cleaned) makes spawn fail with ENOENT and, unhandled, the task
    // hung with its timer running (2026-12-25): use the home folder then, and report any start failure as a failed turn.
    const cwd = existsSync(this.opts.cwd) ? this.opts.cwd : os.homedir();
    const child = spawn(this.opts.bin, args, { cwd, env: this.opts.env, stdio: ["pipe", "pipe", "pipe"] });
    this.child = child;
    child.on("error", (e) => {
      if (this.done || this.ids !== ids) return;
      this.done = true;
      this.notify("turn/completed", { threadId: ids.threadId, turnId: ids.turnId, turn: { id: ids.turnId, status: "failed", error: { message: `${tr("Claude 没能启动：", "Claude could not start: ")}${e.message}` } } });
    });
    readline.createInterface({ input: child.stdout }).on("line", (l) => {
      let ev: any;
      try { ev = JSON.parse(l); } catch { return; }
      if (ev?.type === "system" && ev.subtype === "init") this.opts.log?.("claude.init", { model: ev.model, cwd: ev.cwd });
      for (const n of translate(ev, ids)) {
        if (n.method === "turn/completed") { this.done = true; child.stdin.end(); }
        this.notify(n.method, n.params);
      }
    });
    let err = "";
    child.stderr.on("data", (d) => { err = (err + String(d)).slice(-600); });
    child.on("exit", (code, signal) => {
      if (!this.done && this.ids === ids) {
        this.done = true;
        const interrupted = signal === "SIGTERM" || signal === "SIGINT";
        this.notify("turn/completed", { threadId: ids.threadId, turnId: ids.turnId, turn: { id: ids.turnId, status: interrupted ? "interrupted" : "failed", error: interrupted ? undefined : { message: err.trim() || `claude exited (${code})` } } });
      }
      this.opts.log?.("claude.exit", { code, signal });
    });
    this.send(prompt);
    return ids;
  }

  /** A follow-up while it works ("等一下，先查 API 版本"). */
  steer(text: string): void {
    this.send(text);
  }

  private send(text: string): void {
    if (!this.child || this.done) return;
    this.child.stdin.write(JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text }] } }) + "\n");
  }

  stop(): void {
    if (this.child && !this.done) this.child.kill("SIGTERM");
    this.child = null;
  }
}

/** Which backend a request goes to. Explicit words win; then the setting; "auto" sends documents to Claude. */
export type BackendSetting = "auto" | "codex" | "claude";
export function chooseBackend(request: string, setting: BackendSetting): "codex" | "claude" {
  if (/(让|用|交给|请)\s*claude|claude\s*(来|做|帮)|\b(use|ask|with)\s+claude\b/i.test(request)) return "claude";
  if (/(让|用|交给|请)\s*codex|codex\s*(来|做|帮)|\b(use|ask|with)\s+codex\b/i.test(request)) return "codex";
  if (setting !== "auto") return setting;
  return /ppt|幻灯片|演示文稿|汇报页|slides?|excel|表格|工作簿|透视表|xlsx|word|文档|报告|纪要|docx|pdf|图表|spreadsheet|workbook|pivot|document|report|minutes|chart|presentation|deck/i.test(request) ? "claude" : "codex";
}
