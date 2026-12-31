import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { momentFormat, obsidianProfile, obsidianVault, profileFor } from "../src/main/skydive/appProfile";

let home = "";
function vault(name: string, files: Record<string, unknown>, open = false, others: string[] = []) {
  home = mkdtempSync(path.join(os.tmpdir(), "alc-profile-"));
  const v = path.join(home, "Documents", name);
  mkdirSync(path.join(v, ".obsidian"), { recursive: true });
  for (const [f, j] of Object.entries(files)) writeFileSync(path.join(v, ".obsidian", f), JSON.stringify(j));
  const vaults: Record<string, unknown> = { a1: { path: v, ts: 1, ...(open ? { open: true } : {}) } };
  others.forEach((o, i) => (vaults[`o${i}`] = { path: path.join(home, o), ts: 1 }));
  mkdirSync(path.join(home, "Library/Application Support/obsidian"), { recursive: true });
  writeFileSync(path.join(home, "Library/Application Support/obsidian/obsidian.json"), JSON.stringify({ vaults }));
  return v;
}
afterEach(() => { if (home) rmSync(home, { recursive: true, force: true }); home = ""; });
const NOW = new Date(2026, 11, 31, 9, 0); // Thursday 31 December 2026

describe("Obsidian profile (the person's own setup, 2026-12-31)", () => {
  it("formats daily-note names the way moment.js does", () => {
    expect(momentFormat(NOW, "YYYY-MM-DD-ddd")).toBe("2026-12-31-Thu");
    expect(momentFormat(NOW, "YYYY/MMMM/YYYY-MMM-DD")).toBe("2026/December/2026-Dec-31");
    expect(momentFormat(NOW, "[日记] YYYY年M月D日 dddd")).toBe("日记 2026年12月31日 Thursday");
  });

  it("finds the vault from the window title, else the one open vault", () => {
    vault("my-vault", {}, false, ["Documents/side-notes"]);
    expect(obsidianVault("Weekly review - my-vault - Obsidian 1.16.2", home)?.name).toBe("my-vault");
    expect(obsidianVault("Untitled - side-notes - Obsidian 1.16.2", home)?.name).toBe("side-notes");
    expect(obsidianVault("", home)).toBeNull(); // two vaults, none open, no title: not a guess
  });

  it("says where diaries go and their names today / yesterday, the template, deletes without asking, plugins, hotkeys", () => {
    vault("my-vault", {
      "daily-notes.json": { format: "YYYY-MM-DD-ddd", folder: "journal", template: "templates/daily" },
      "app.json": { promptDelete: false },
      "community-plugins.json": ["obsidian-tasks-plugin", "calendar", "some-new-plugin"],
    });
    const p = obsidianProfile("x - my-vault - Obsidian 1.16.2", NOW, home)!;
    expect(p.line).toContain("当前库「my-vault」（~/Documents/my-vault）");
    expect(p.line).toContain("日记在「journal」文件夹，文件名格式 YYYY-MM-DD-ddd：今天是「journal/2026-12-31-Thu」，昨天「journal/2026-12-30-Wed」");
    expect(p.line).toContain("新日记套用模板「templates/daily」");
    expect(p.line).toContain("新笔记（cmd+n）默认建在库的最上层");
    expect(p.line).toContain("删除笔记不会弹确认，删除前必须先问用户");
    expect(p.line).toContain("Tasks（任务）、Calendar（日历）、some-new-plugin");
    expect(p.line).toContain("快捷键都是默认的");
  });

  it("defaults when the settings say little; custom hotkeys listed; nothing for other apps", () => {
    vault("notes", { "hotkeys.json": { "daily-notes": [{ modifiers: ["Mod", "Shift"], key: "D" }], "editor:toggle-bold": [] } }, true);
    const p = obsidianProfile("", NOW, home)!;
    expect(p.line).toContain("日记在库的最上层，文件名格式 YYYY-MM-DD：今天是「2026-12-31」");
    expect(p.line).toContain("自定义快捷键：daily-notes = Mod+Shift+D");
    expect(p.line).not.toContain("toggle-bold");
    expect(p.line).not.toContain("删除");
    expect(profileFor("Safari", "x - notes - Obsidian")).toBe("");
  });
});
