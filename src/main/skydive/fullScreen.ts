// SkyLive works in the app full screen (owner, 2026-12-30): when a request comes, the app it works in goes macOS full
// screen and the capsule floats above it, so the person and GPT-Live see the same picture with nothing beside it.
// Only windows SkyLive put into full screen are taken out again when it stops; one the user had full screen stays.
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
  /** After a "fullscreen on" reply: only a window that was not full screen before is SkyLive's to put back. */
  record(pid: number, app: string, reply: { ok?: boolean; was?: boolean }): void {
    if (reply.ok && reply.was === false) this.mine.set(pid, app);
  }
  has(pid: number): boolean {
    return this.mine.has(pid);
  }
  /** Everything to take out of full screen, and forget it. */
  drain(): { pid: number; app: string }[] {
    const out = [...this.mine].map(([pid, app]) => ({ pid, app }));
    this.mine.clear();
    return out;
  }
}
