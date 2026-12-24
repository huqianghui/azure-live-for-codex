import { describe, expect, it } from "vitest";
import { shortcutSymbols } from "../src/shared/shortcut";

describe("the Skydive shortcut as macOS writes it", () => {
  it("every option in Settings", () => {
    expect(shortcutSymbols("Control+Space")).toBe("⌃Space");
    expect(shortcutSymbols("Control+Option+Command+Space")).toBe("⌃⌥⌘Space");
    expect(shortcutSymbols("Command+Option+Space")).toBe("⌥⌘Space");
    expect(shortcutSymbols("Control+Option+Space")).toBe("⌃⌥Space");
    expect(shortcutSymbols("Command+Shift+Space")).toBe("⇧⌘Space");
  });
  it("empty falls back to the default", () => expect(shortcutSymbols("")).toBe("⌃Space"));
});
