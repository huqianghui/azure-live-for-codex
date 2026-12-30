/** A call is billed by the minute while it is open, even in silence (owner, 2026-12-30: hang up after 3 minutes). */
export const IDLE_HANGUP_MS = 180_000;

/** Hang up now? Only a connected call, with nothing running or waiting for the user, quiet for the whole time. */
export function shouldHangUp(o: { connected: boolean; busy: boolean; quietMs: number }, limitMs = IDLE_HANGUP_MS): boolean {
  return o.connected && !o.busy && o.quietMs >= limitMs;
}
