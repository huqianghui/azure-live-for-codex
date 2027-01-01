// SkyLive works in the app full screen (owner, 2026-12-30): when a request comes, the app it works in fills the
// screen and the capsule floats above it, so the person and GPT-Live see the same picture with nothing beside it.
// Filled in place, not macOS full screen: a full-screen app moves to a Space of its own, where the capsule never
// showed (owner, 2027-01-01: "whenever it acts I need to see SkyLive"). Only windows SkyLive resized are put back.
import { PASSWORD_PROCESS_NAMES } from "../../shared/masks";

/** Never put into full screen: SkyLive itself, the system's own prompts, password apps. */
const NEVER = ["Azure Live for Codex", "Electron", "loginwindow", "Dock", "SystemUIServer", "Control Center", "Notification Center", ...PASSWORD_PROCESS_NAMES];

export function fullScreenTarget(app: string, settingOn: boolean): boolean {
  if (!settingOn || !app) return false;
  const a = app.toLowerCase();
  return !NEVER.some((n) => n.toLowerCase() === a);
}

/** The apps SkyLive put into full screen (pid → name), in order. */
export class FullScreenLedger {
  private mine = new Map<number, string>();
  private frames = new Map<number, number[]>();
  /** After a "winframe" reply: the window's frame before, to put it back; none when nothing moved. */
  recordFill(pid: number, app: string, reply: { ok?: boolean; from?: number[]; to?: number[] }): void {
    if (!reply.ok || !reply.from || this.mine.has(pid)) return;
    if (reply.to && reply.from.every((v, i) => v === reply.to![i])) return;
    this.mine.set(pid, app);
    this.frames.set(pid, reply.from);
  }
  /** After a "fullscreen on" reply: only a window that was not full screen before is SkyLive's to put back. */
  record(pid: number, app: string, reply: { ok?: boolean; was?: boolean }): void {
    if (reply.ok && reply.was === false) this.mine.set(pid, app);
  }
  has(pid: number): boolean {
    return this.mine.has(pid);
  }
  /** Everything to take out of full screen, and forget it. */
  drain(): { pid: number; app: string; from?: number[] }[] {
    const out = [...this.mine].map(([pid, app]) => (this.frames.has(pid) ? { pid, app, from: this.frames.get(pid) } : { pid, app }));
    this.mine.clear();
    this.frames.clear();
    return out;
  }
}
