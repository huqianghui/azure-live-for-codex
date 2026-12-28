// Optional desktop lease. Some machines run a local coordinator that lets only one agent operate the
// UI at a time (here: ~/.codex/jev-runtime/control.py with status / native-begin / native-end). When
// it exists, Skydive takes ONE lease for its whole session instead of one per step, and reports who
// holds the desktop when it is busy. Without it, everything is a no-op.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { tr } from "../../shared/i18n";

export interface LeaseStatus {
  available: boolean; // the coordinator exists on this machine
  busy: boolean;
  owner: string | null;
  lease: string | null;
}

export interface LeaseRunner {
  run(args: string[]): Promise<string>;
}

export function defaultLeaseScript(): string {
  return path.join(os.homedir(), ".codex", "jev-runtime", "control.py");
}

export function scriptRunner(script = defaultLeaseScript(), env: NodeJS.ProcessEnv = process.env): LeaseRunner | null {
  if (!existsSync(script)) return null;
  return {
    run: (args) =>
      new Promise((resolve, reject) => {
        execFile("python3", [script, ...args], { env, timeout: 15_000 }, (err, stdout, stderr) => {
          if (err) reject(new Error((stderr || stdout || err.message).trim().slice(0, 400)));
          else resolve(stdout);
        });
      }),
  };
}

/** Parse the coordinator's JSON (or loose "lease: <id>" text). Pure, exported for tests. */
export function parseLeaseOutput(out: string): { busy?: boolean; owner?: string | null; lease?: string | null } {
  try {
    const j = JSON.parse(out);
    return { busy: Boolean(j.busy), owner: j.owner ?? null, lease: j.lease ?? null };
  } catch {
    const lease = /lease[^a-f0-9]*([a-f0-9]{16,})/i.exec(out)?.[1] ?? null;
    return { lease };
  }
}

/** The process is alive (kill 0 succeeds, or it exists but is not ours). */
export function pidAlive(pid: number, kill: (pid: number, sig: 0) => void = (p, sg) => process.kill(p, sg)): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; }
}

export class DesktopLease {
  private held: string | null = null;

  constructor(
    private readonly runner: LeaseRunner | null,
    private readonly owner: string,
  ) {}

  get heldLease(): string | null {
    return this.held;
  }

  async status(): Promise<LeaseStatus> {
    if (!this.runner) return { available: false, busy: false, owner: null, lease: null };
    const p = parseLeaseOutput(await this.runner.run(["status"]));
    return { available: true, busy: Boolean(p.busy), owner: p.owner ?? null, lease: p.lease ?? null };
  }

  /** Our own lease left by an app process that is gone (quit or replaced while Skydive was on) is released: every
   *  request went to Codex as "desktop busy (azure-live-skydive-4899)" after a reinstall (2026-12-27). Another
   *  agent's lease is never touched. Returns the status after. */
  async reclaimStale(alive: (pid: number) => boolean = pidAlive): Promise<LeaseStatus> {
    const st = await this.status();
    if (!this.runner) return st;
    const ours = /^azure-live-skydive-(\d+)$/.exec(st.owner ?? "");
    if (st.busy && ours && st.lease && Number(ours[1]) !== process.pid && !alive(Number(ours[1]))) {
      await this.runner.run(["native-end", "--lease", st.lease]).catch(() => undefined);
      return this.status();
    }
    return st;
  }

  /** Take the desktop for the session. Throws with the holder's name when someone else has it. */
  async acquire(): Promise<string | null> {
    if (!this.runner) return null;
    if (this.held) return this.held;
    const st = await this.reclaimStale();
    if (st.busy && st.lease !== this.held) throw new Error(tr(`桌面正被其他任务占用（${st.owner ?? "未知"}），等它结束后再开始 Skydive。`, `The desktop is in use by another task (${st.owner ?? "unknown"}); start Skydive after it ends.`));
    const out = await this.runner.run(["native-begin", "--owner", this.owner]);
    const p = parseLeaseOutput(out);
    this.held = p.lease ?? (await this.status()).lease;
    return this.held;
  }

  async release(): Promise<void> {
    if (!this.runner || !this.held) return;
    const lease = this.held;
    this.held = null;
    await this.runner.run(["native-end", "--lease", lease]).catch(() => undefined);
  }
}
