import { describe, expect, it } from "vitest";
import { withWebApps } from "../src/main/skydive/webApps";

describe("withWebApps", () => {
  const apps = { OneDrive: "https://example-my.sharepoint.com/personal/someone/_layouts/15/onedrive.aspx" };
  it("tells a request that names a web app where it is", () => {
    const t = withWebApps("在 OneDrive 里找一下上个月的季度销售报告，打开它", apps);
    expect(t).toContain('open "https://example-my.sharepoint.com/');
    expect(t.startsWith("在 OneDrive 里找一下")).toBe(true);
  });
  it("leaves other requests alone, and ignores a non-https address", () => {
    expect(withWebApps("打开 Obsidian", apps)).toBe("打开 Obsidian");
    expect(withWebApps("open onedrive", { OneDrive: "javascript:alert(1)" })).toBe("open onedrive");
    expect(withWebApps("open onedrive", undefined)).toBe("open onedrive");
  });
});
