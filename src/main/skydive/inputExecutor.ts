// Wrapper around the native alc-input helper (native/alc-input.swift). One JSON command per line.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import readline from "node:readline";

export class InputExecutor {
  private child: ChildProcessWithoutNullStreams | null = null;
  private queue: ((r: any) => void)[] = [];

  constructor(private readonly binary: string) {}

  get available(): boolean {
    return existsSync(this.binary);
  }

  private ensure(): ChildProcessWithoutNullStreams {
    if (this.child && this.child.exitCode === null) return this.child;
    const child = spawn(this.binary, [], { stdio: ["pipe", "pipe", "pipe"] });
    readline.createInterface({ input: child.stdout }).on("line", (l) => {
      const cb = this.queue.shift();
      try {
        cb?.(JSON.parse(l));
      } catch {
        cb?.({ ok: false, error: "bad reply" });
      }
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

  async trusted(prompt = false): Promise<boolean> {
    return Boolean((await this.send({ op: "trusted", prompt })).trusted);
  }

  stop(): void {
    this.child?.kill();
    this.child = null;
  }
}
