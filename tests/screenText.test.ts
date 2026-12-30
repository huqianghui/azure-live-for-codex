import { describe, expect, it } from "vitest";
import { ScreenTextFeed, screenTextPayload } from "../src/main/skydive/screenText";

const t = (...xs: string[]) => xs.map((text, i) => ({ text, x: 0, y: i * 20 }));

describe("screenTextPayload", () => {
  it("names the app and window and keeps every text, repeated values too", () => {
    const r = screenTextPayload({ ok: true, app: "Safari", window: "Invoice INV-2026-118", texts: t("On-site installation", "1", "$200", "$200", "Total", "$3,845") });
    expect(r).toEqual({ payload: "「Safari」窗口「Invoice INV-2026-118」：On-site installation | 1 | $200 | $200 | Total | $3,845" });
  });
  it("sends nothing from a password app or a password field", () => {
    expect(screenTextPayload({ ok: true, app: "1Password", texts: t("vault") })).toEqual({ skip: "password" });
    expect(screenTextPayload({ ok: true, app: "Safari", focusedSecure: true, texts: t("Sign in") })).toEqual({ skip: "password" });
  });
  it("tells an empty window from an unreadable one", () => {
    expect(screenTextPayload({ ok: true, app: "Preview", texts: t("  ", "") })).toEqual({ skip: "no-text" });
    expect(screenTextPayload({ ok: false })).toEqual({ skip: "unreadable" });
  });
  it("folds line breaks and runs of spaces", () => {
    expect(screenTextPayload({ ok: true, app: "Mail", texts: t("Lunch\n on   Friday") })).toEqual({ payload: "「Mail」：Lunch on Friday" });
  });
});

describe("ScreenTextFeed", () => {
  it("passes a payload once per change, and again after a reset", () => {
    const f = new ScreenTextFeed();
    expect(f.take("a")).toBe(true);
    expect(f.take("a")).toBe(false);
    expect(f.take("b")).toBe(true);
    expect(f.take("a")).toBe(true);
    f.reset();
    expect(f.take("a")).toBe(true);
  });
});

import { isTextless, ZOOM_PRESSES } from "../src/main/skydive/screenText";
describe("isTextless", () => {
  it("an image in Preview: only its file name is text", () => {
    expect(isTextless({ ok: true, app: "Preview", window: "invoice.png", texts: t("invoice.png") })).toBe(true);
  });
  it("a page with an invoice has text", () => {
    expect(isTextless({ ok: true, app: "Safari", window: "Invoice", texts: t("Invoice", "Monitor", "2", "$1,299", "$2,598") })).toBe(false);
  });
  it("an unreadable window is not taken for an empty one", () => {
    expect(isTextless({ ok: false })).toBe(false);
  });
});
describe("ZOOM_PRESSES", () => {
  it("knows the measured apps and nothing else", () => {
    expect(ZOOM_PRESSES.Safari).toBe(5);
    expect(ZOOM_PRESSES.Preview).toBe(1);
    expect(ZOOM_PRESSES.Finder).toBeUndefined();
  });
});
