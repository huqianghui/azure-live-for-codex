// Wrapper around the native alc-input helper (native/alc-input.swift). One JSON command per line.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import readline from "node:readline";

export class InputExecutor {
  private child: ChildProcessWithoutNullStreams | null = null;
  private queue: ((r: any) => void)[] = [];
  private listeners: ((ev: { event: string }) => void)[] = [];
  /** Bumped each time the helper is (re)started: a restarted helper has no watcher running. */
  spawns = 0;

  constructor(private readonly binary: string) {}

  get available(): boolean {
    return existsSync(this.binary);
  }

  private ensure(): ChildProcessWithoutNullStreams {
    if (this.child && this.child.exitCode === null) return this.child;
    const child = spawn(this.binary, [], { stdio: ["pipe", "pipe", "pipe"] });
    this.spawns++;
    readline.createInterface({ input: child.stdout }).on("line", (l) => {
      let j: any;
      try {
        j = JSON.parse(l);
      } catch {
        return void this.queue.shift()?.({ ok: false, error: "bad reply" });
      }
      // Unsolicited watcher events ({"event":"esc"|"user"}) are not replies.
      if (j && typeof j.event === "string") return void this.listeners.forEach((f) => f(j));
      this.queue.shift()?.(j);
    });
    child.on("exit", () => {
      for (const cb of this.queue.splice(0)) cb({ ok: false, error: "executor exited" });
      this.child = null;
    });
    this.child = child;
    return child;
  }

  send(cmd: Record<string, unknown>, timeoutMs = 5000): Promise<any> {
    if (!this.available) return Promise.resolve({ ok: false, error: "executor missing" });
    const child = this.ensure();
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve({ ok: false, error: "timeout" }), timeoutMs);
      this.queue.push((r) => {
        clearTimeout(t);
        resolve(r);
      });
      child.stdin.write(JSON.stringify(cmd) + "\n");
    });
  }

  /** A command with no reply ("stopnow"): the helper handles it at once, even during a running axact. */
  post(cmd: Record<string, unknown>): void {
    if (!this.available || !this.child || this.child.exitCode !== null) return;
    this.child.stdin.write(JSON.stringify(cmd) + "\n");
  }

  onEvent(f: (ev: { event: string }) => void): void {
    this.listeners.push(f);
  }

  async trusted(prompt = false): Promise<boolean> {
    return Boolean((await this.send({ op: "trusted", prompt })).trusted);
  }

  stop(): void {
    this.child?.kill();
    this.child = null;
  }
}
