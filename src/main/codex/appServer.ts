// Owns one `codex app-server` child process: spawn, initialize handshake, automatic restart,
// clean shutdown. Only the process this class spawned is ever signalled.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";
import { JsonRpcConnection, type ServerRequest } from "./jsonRpc";
import type { CodexStatus, ModelOption } from "../../shared/types";

export interface AppServerOptions {
  codexPath: string;
  env: NodeJS.ProcessEnv;
  clientVersion: string;
  /** Delays between restart attempts; the last one repeats. */
  restartBackoffMs?: number[];
  maxRestarts?: number;
  spawnFn?: typeof spawn;
}

export interface AppServerEvents {
  status: [CodexStatus, string | null];
  notification: [string, any];
  request: [ServerRequest];
  stderr: [string];
}

export class CodexAppServer extends EventEmitter<AppServerEvents> {
  private child: ChildProcessWithoutNullStreams | null = null;
  private rpc: JsonRpcConnection | null = null;
  private status: CodexStatus = "stopped";
  private stopping = false;
  private restarts = 0;
  private readyPromise: Promise<void> | null = null;

  constructor(private readonly opts: AppServerOptions) {
    super();
  }

  get currentStatus(): CodexStatus {
    return this.status;
  }

  get pid(): number | null {
    return this.child?.pid ?? null;
  }

  start(): Promise<void> {
    this.stopping = false;
    if (!this.readyPromise) this.readyPromise = this.launch();
    return this.readyPromise;
  }

  async request<T = any>(method: string, params?: unknown, timeoutMs?: number): Promise<T> {
    if (!this.rpc || this.status !== "ready") await this.start();
    if (!this.rpc) throw new Error("codex app-server is not running");
    return this.rpc.request<T>(method, params, timeoutMs);
  }

  respond(id: string | number, result: unknown): void {
    this.rpc?.respond(id, result);
  }

  respondError(id: string | number, message: string): void {
    this.rpc?.respondError(id, { code: -32000, message });
  }

  async listModels(): Promise<ModelOption[]> {
    const res = await this.request<any>("model/list", {});
    const list: any[] = res?.data ?? res?.models ?? [];
    return list
      .filter((m) => !m.hidden)
      .map((m) => ({
        id: String(m.id ?? m.model),
        model: String(m.model ?? m.id),
        displayName: String(m.displayName ?? m.model),
        isDefault: Boolean(m.isDefault),
        defaultEffort: String(m.defaultReasoningEffort ?? ""),
        efforts: (m.supportedReasoningEfforts ?? []).map((e: any) => String(e.reasoningEffort)),
      }));
  }

  async stop(): Promise<void> {
    this.stopping = true;
    const child = this.child;
    this.rpc?.close(new Error("stopping"));
    if (!child || child.exitCode !== null) return this.setStatus("stopped", null);
    await new Promise<void>((resolve) => {
      const kill = setTimeout(() => child.kill("SIGKILL"), 3000);
      child.once("exit", () => {
        clearTimeout(kill);
        resolve();
      });
      child.kill("SIGTERM");
    });
    this.setStatus("stopped", null);
  }

  async restart(): Promise<void> {
    await this.stop();
    this.readyPromise = null;
    this.restarts = 0;
    return this.start();
  }

  private setStatus(s: CodexStatus, err: string | null): void {
    this.status = s;
    this.emit("status", s, err);
  }

  private async launch(): Promise<void> {
    this.setStatus(this.restarts > 0 ? "restarting" : "starting", null);
    const spawnFn = this.opts.spawnFn ?? spawn;
    const child = spawnFn(this.opts.codexPath, ["app-server"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: this.opts.env,
    }) as ChildProcessWithoutNullStreams;
    this.child = child;
    const rpc = new JsonRpcConnection(child.stdout, child.stdin);
    this.rpc = rpc;
    rpc.on("notification", (method: string, params: unknown) => this.emit("notification", method, params));
    rpc.on("request", (req: ServerRequest) => this.emit("request", req));
    child.stderr.on("data", (d: Buffer) => this.emit("stderr", d.toString()));

    const exited = new Promise<never>((_, reject) => {
      child.once("error", (e) => reject(e));
      child.once("exit", (code, sig) => reject(new Error(`codex app-server exited (code ${code}, signal ${sig})`)));
    });
    child.once("exit", (code, sig) => this.onExit(child, code, sig));
    child.once("error", (e) => this.onExit(child, null, null, e));

    try {
      await Promise.race([
        rpc.request("initialize", {
          clientInfo: { name: "azure_live_for_codex", title: "Azure Live for Codex", version: this.opts.clientVersion },
        }, 30_000),
        exited,
      ]);
      rpc.notify("initialized");
      this.restarts = 0;
      this.setStatus("ready", null);
    } catch (e) {
      this.readyPromise = null;
      this.setStatus("error", (e as Error).message);
      if (child.exitCode === null) child.kill("SIGTERM");
      throw e;
    }
  }

  private onExit(child: ChildProcessWithoutNullStreams, code: number | null, sig: NodeJS.Signals | null, err?: Error): void {
    if (child !== this.child) return;
    this.rpc?.close(err ?? new Error(`exited (${code ?? sig})`));
    this.rpc = null;
    this.child = null;
    this.readyPromise = null;
    if (this.stopping) return;
    const max = this.opts.maxRestarts ?? 5;
    if (this.restarts >= max) {
      this.setStatus("error", err?.message ?? `codex app-server exited (code ${code}, signal ${sig}); gave up after ${max} restarts`);
      return;
    }
    const backoff = this.opts.restartBackoffMs ?? [500, 2000, 5000];
    const delay = backoff[Math.min(this.restarts, backoff.length - 1)] ?? 5000;
    this.restarts++;
    this.setStatus("restarting", `codex app-server exited (code ${code}, signal ${sig}); restarting in ${delay} ms`);
    setTimeout(() => {
      if (!this.stopping && !this.readyPromise) this.start().catch(() => undefined);
    }, delay);
  }
}
