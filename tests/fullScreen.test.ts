import { describe, expect, it } from "vitest";
import { FullScreenLedger, fullScreenTarget } from "../src/main/skydive/fullScreen";

describe("fullScreenTarget", () => {
  it("takes an ordinary app when the setting is on", () => {
    expect(fullScreenTarget("Safari", true)).toBe(true);
    expect(fullScreenTarget("Microsoft Excel", true)).toBe(true);
  });
  it("never SkyLive itself, the system's prompts or a password app", () => {
    expect(fullScreenTarget("Azure Live for Codex", true)).toBe(false);
    expect(fullScreenTarget("SecurityAgent", true)).toBe(false);
    expect(fullScreenTarget("1Password", true)).toBe(false);
  });
  it("nothing when the setting is off or no app is known", () => {
    expect(fullScreenTarget("Safari", false)).toBe(false);
    expect(fullScreenTarget("", true)).toBe(false);
  });
});

describe("FullScreenLedger", () => {
  it("puts back only what SkyLive put into full screen", () => {
    const l = new FullScreenLedger();
    l.record(1, "Safari", { ok: true, was: false });
    l.record(2, "Keynote", { ok: true, was: true }); // the user had it full screen
    l.record(3, "Preview", { ok: false, was: false }); // it did not go full screen
    expect(l.has(1)).toBe(true);
    expect(l.has(2)).toBe(false);
    expect(l.drain()).toEqual([{ pid: 1, app: "Safari" }]);
    expect(l.drain()).toEqual([]);
  });

  it("puts a filled window back where it was; one that did not move is not its to touch", () => {
    const l = new FullScreenLedger();
    l.recordFill(1, "Microsoft Teams", { ok: true, from: [100, 80, 900, 700], to: [0, 25, 1710, 1050] });
    l.recordFill(2, "Obsidian", { ok: true, from: [0, 25, 1710, 1050], to: [0, 25, 1710, 1050] }); // already filled
    l.recordFill(3, "Preview", { ok: false });
    l.recordFill(1, "Microsoft Teams", { ok: true, from: [0, 25, 1710, 1050], to: [0, 25, 1710, 1050] }); // second request
    expect(l.drain()).toEqual([{ pid: 1, app: "Microsoft Teams", from: [100, 80, 900, 700] }]);
  });
});
