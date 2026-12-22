// Line-delimited JSON-RPC as spoken by `codex app-server` over stdio.
// Messages carry `id`/`method`/`params` (requests), `id`/`result|error` (responses)
// or `method`/`params` (notifications). Verified against codex-cli 0.179.0.
import { EventEmitter } from "node:events";
import type { Readable, Writable } from "node:stream";
import readline from "node:readline";

export interface RpcError {
  code: number;
  message: string;
  data?: unknown;
}

export class RpcRequestError extends Error {
  constructor(
    readonly method: string,
    readonly rpc: RpcError,
  ) {
    super(`${method}: ${rpc.message}`);
  }
}

export interface ServerRequest {
  id: string | number;
  method: string;
  params: unknown;
}

type Pending = { method: string; resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout | null };

export class JsonRpcConnection extends EventEmitter {
  private nextId = 1;
  private pending = new Map<string | number, Pending>();
  private closed = false;

  constructor(
    input: Readable,
    private readonly output: Writable,
    private readonly defaultTimeoutMs = 60_000,
  ) {
    super();
    readline.createInterface({ input }).on("line", (line) => this.onLine(line));
    input.on("close", () => this.close(new Error("connection closed")));
  }

  request<T = unknown>(method: string, params?: unknown, timeoutMs = this.defaultTimeoutMs): Promise<T> {
    if (this.closed) return Promise.reject(new Error(`connection closed (${method})`));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              this.pending.delete(id);
              reject(new Error(`${method}: timed out after ${timeoutMs} ms`));
            }, timeoutMs)
          : null;
      this.pending.set(id, { method, resolve: resolve as (v: unknown) => void, reject, timer });
      this.write(params === undefined ? { id, method } : { id, method, params });
    });
  }

  notify(method: string, params?: unknown): void {
    this.write(params === undefined ? { method } : { method, params });
  }

  respond(id: string | number, result: unknown): void {
    this.write({ id, result });
  }

  respondError(id: string | number, error: RpcError): void {
    this.write({ id, error });
  }

  close(reason = new Error("connection closed")): void {
    if (this.closed) return;
    this.closed = true;
    for (const [id, p] of this.pending) {
      if (p.timer) clearTimeout(p.timer);
      p.reject(new Error(`${p.method}: ${reason.message}`));
      this.pending.delete(id);
    }
    this.emit("close", reason);
  }

  private write(msg: unknown): void {
    if (this.closed) return;
    this.output.write(JSON.stringify(msg) + "\n");
  }

  private onLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      this.emit("garbage", trimmed);
      return;
    }
    const id = msg.id as string | number | undefined;
    const method = typeof msg.method === "string" ? msg.method : undefined;
    if (id !== undefined && method === undefined) {
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      if (p.timer) clearTimeout(p.timer);
      if (msg.error) p.reject(new RpcRequestError(p.method, msg.error as RpcError));
      else p.resolve(msg.result);
      return;
    }
    if (id !== undefined && method) {
      this.emit("request", { id, method, params: msg.params } satisfies ServerRequest);
      return;
    }
    if (method) this.emit("notification", method, msg.params);
  }
}
