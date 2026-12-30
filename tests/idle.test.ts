import { describe, expect, it } from "vitest";
import { IDLE_HANGUP_MS, shouldHangUp } from "../src/shared/idle";

describe("hang up an idle call (it is billed by the minute)", () => {
  it("after 3 quiet minutes on a connected call with nothing running", () => {
    expect(IDLE_HANGUP_MS).toBe(180_000);
    expect(shouldHangUp({ connected: true, busy: false, quietMs: 180_000 })).toBe(true);
    expect(shouldHangUp({ connected: true, busy: false, quietMs: 179_000 })).toBe(false);
  });
  it("never while a task runs or a confirmation waits, and never without a call", () => {
    expect(shouldHangUp({ connected: true, busy: true, quietMs: 600_000 })).toBe(false);
    expect(shouldHangUp({ connected: false, busy: false, quietMs: 600_000 })).toBe(false);
  });
});
