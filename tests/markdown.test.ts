import { describe, expect, it } from "vitest";
import { renderInline } from "../src/renderer/components/InlineMarkdown";

describe("renderInline", () => {
  it("turns code spans, bold and links into elements and keeps plain text", () => {
    const parts = renderInline("用 `client.js` 的 **旧版本**，见 [文档](https://learn.microsoft.com/x) 或 https://example.com/a。");
    const kinds = parts.map((p) => (typeof p === "string" ? "text" : (p as any).type));
    expect(kinds).toEqual(["text", "code", "text", "strong", "text", "a", "text", "a", "text"]);
    expect((parts[5] as any).props.href).toBe("https://learn.microsoft.com/x");
    expect((parts[7] as any).props.href).toBe("https://example.com/a");
  });
  it("does not treat non-http links as links", () => {
    expect(renderInline("[x](javascript:alert(1))").every((p) => typeof p === "string")).toBe(true);
  });
});
