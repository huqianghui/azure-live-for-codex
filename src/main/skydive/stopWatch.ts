import { tr } from "../../shared/i18n";
// E1: Esc twice within a second stops everything Skydive is doing (docs/planning/skydive-safety-and-modes.md).
// The helper's listen-only watcher reports each Esc the user presses (never other keys or text); this decides
// what counts as "twice", so the rule is tested here rather than with real key presses.

export const DOUBLE_ESC_MS = 1000;

export class EscDetector {
  private last = -Infinity;

  constructor(private readonly windowMs = DOUBLE_ESC_MS) {}

  /** One Esc press at `now`; true when it is the second within the window (the pair is then used up). */
  press(now: number): boolean {
    if (now - this.last <= this.windowMs) {
      this.last = -Infinity;
      return true;
    }
    this.last = now;
    return false;
  }
}

/** What an emergency stop has to end, in order; each part is independent (one failing does not keep the rest). */
export interface StopTargets {
  /** The helper drops the remaining steps of a running axact. */
  stopSteps(): void;
  /** A pending "要执行吗？" is cancelled (never run). */
  cancelConfirm(): void;
  /** A running Codex Skydive turn is interrupted. */
  cancelTask(): Promise<void>;
  /** GPT-Live stops speaking. */
  interruptSpeech(): void;
  /** The capsule says what happened. */
  report(message: string): void;
}

export async function emergencyStop(t: StopTargets): Promise<void> {
  const errors: string[] = [];
  const run = async (f: () => unknown) => {
    try {
      await f();
    } catch (e) {
      errors.push(String((e as Error)?.message ?? e));
    }
  };
  await run(() => t.stopSteps());
  await run(() => t.cancelConfirm());
  await run(() => t.interruptSpeech());
  await run(() => t.cancelTask());
  t.report(errors.length ? tr(`已停止（部分没有停下：${errors.join("；").slice(0, 80)}）`, `Stopped (some parts did not stop: ${errors.join("; ").slice(0, 80)})`) : tr("已停止：操作、待确认和后台任务都已停下", "Stopped: actions, pending confirmations and background tasks"));
}
