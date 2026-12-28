import { afterEach, describe, expect, it } from "vitest";
import { EN, ZH, getLang, resolveLang, setLang, t, tr } from "../src/shared/i18n";
import { sessionEndText } from "../src/main/bridge/text";

afterEach(() => setLang("zh"));

describe("i18n", () => {
  it("system follows macOS's first preferred language: Chinese first → zh, anything else → en", () => {
    expect(resolveLang("system", ["zh-Hans-CN", "en-US"])).toBe("zh");
    expect(resolveLang("system", ["zh-Hant-TW"])).toBe("zh");
    expect(resolveLang("system", ["en-US", "zh-Hans-CN"])).toBe("en");
    expect(resolveLang("system", ["ja-JP"])).toBe("en");
    expect(resolveLang("system", [])).toBe("en");
    expect(resolveLang(undefined, ["zh-CN"])).toBe("zh");
  });

  it("an explicit setting wins over the system", () => {
    expect(resolveLang("en", ["zh-Hans-CN"])).toBe("en");
    expect(resolveLang("zh", ["en-US"])).toBe("zh");
  });

  it("every message has both languages, with the same placeholders", () => {
    for (const k of Object.keys(ZH) as (keyof typeof ZH)[]) {
      expect(EN[k], k).toBeTruthy();
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
      expect(ph(EN[k]), k).toBe(ph(ZH[k]));
    }
  });

  it("t() and tr() follow the current language", () => {
    expect(getLang()).toBe("zh");
    expect(tr("取消", "Cancel")).toBe("取消");
    expect(t("end.other", { reason: "x" })).toBe("通话已结束（原因：x）");
    setLang("en");
    expect(tr("取消", "Cancel")).toBe("Cancel");
    expect(t("end.other", { reason: "x" })).toBe("Call ended (reason: x)");
    expect(sessionEndText("content")).toContain("moderation");
  });
});
