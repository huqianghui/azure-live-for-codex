// What the person has set up in an app, read from the app's own settings, so SkyLive works in THEIR app and not in a
// default one (owner, 2026-12-31: "learning my settings and plugins is what lets you do things my way"). Each line
// goes to the planner and to Codex beside the app's usage (appSkills). Settings only — never a note's content.
//
// Obsidian: the vault in the window title ("note - vault - Obsidian 1.16.2"), its .obsidian/ settings: where daily
// notes go and how they are named (today's and yesterday's names worked out), the template, where new notes go,
// whether deleting asks, the plugins, custom hotkeys.
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A date in a moment.js format (Obsidian's daily notes), for the tokens daily notes use; [text] is kept as is. */
export function momentFormat(d: Date, fmt: string): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const tokens: Record<string, () => string> = {
    YYYY: () => String(d.getFullYear()), YY: () => pad(d.getFullYear() % 100),
    MMMM: () => MONTH_LONG[d.getMonth()]!, MMM: () => MONTH[d.getMonth()]!, MM: () => pad(d.getMonth() + 1), M: () => String(d.getMonth() + 1),
    DD: () => pad(d.getDate()), D: () => String(d.getDate()),
    dddd: () => WEEK_LONG[d.getDay()]!, ddd: () => WEEK[d.getDay()]!,
  };
  return fmt.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd/g, (m, lit: string | undefined) => (lit !== undefined ? lit : tokens[m]!()));
}

const readJson = (f: string): any => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

/** Plugin ids as a person knows them. */
const PLUGIN_NAMES: Record<string, string> = {
  "obsidian-tasks-plugin": "Tasks（任务）", calendar: "Calendar（日历）", "obsidian-day-planner": "Day Planner（日程）", dataview: "Dataview",
  "obsidian-kanban": "Kanban（看板）", "obsidian-excalidraw-plugin": "Excalidraw（画图）", "table-editor-obsidian": "表格编辑", "obsidian-pandoc": "Pandoc（导出）",
  "obsidian-clipper": "Web Clipper（网页剪藏）", "obsidian-icon-folder": "文件夹图标", templater: "Templater", "obsidian-git": "Git",
};

export interface ObsidianProfile { vault: string; vaultPath: string; line: string }

/** The vault a window title names, by Obsidian's own list of vaults (obsidian.json). */
export function obsidianVault(windowTitle: string, home = os.homedir()): { name: string; path: string } | null {
  const vaults = readJson(path.join(home, "Library/Application Support/obsidian/obsidian.json"))?.vaults as Record<string, { path: string; open?: boolean }> | undefined;
  if (!vaults) return null;
  const list = Object.values(vaults).filter((v) => typeof v?.path === "string");
  // "2026-12-30 - my-vault - Obsidian 1.16.2": the vault is the part before " - Obsidian".
  // Vault names have hyphens ("my-vault") and note titles may hold " - ": the last " - <vault> - Obsidian".
  const t = windowTitle.trim();
  const m = /^.* - (.+?) - Obsidian( [\d.]+)?$/.exec(t) ?? /^(.+?) - Obsidian( [\d.]+)?$/.exec(t);
  const named = m ? list.find((v) => path.basename(v.path) === m[1]!.trim()) : undefined;
  const v = named ?? (list.filter((x) => x.open).length === 1 ? list.find((x) => x.open) : undefined);
  return v ? { name: path.basename(v.path), path: v.path } : null;
}

export function obsidianProfile(windowTitle: string, now = new Date(), home = os.homedir()): ObsidianProfile | null {
  const vault = obsidianVault(windowTitle, home);
  if (!vault) return null;
  const c = path.join(vault.path, ".obsidian");
  if (!existsSync(c)) return null;
  const parts: string[] = [];
  const core = readJson(path.join(c, "core-plugins.json"));
  const dailyOn = core == null || core["daily-notes"] !== false;
  const daily = readJson(path.join(c, "daily-notes.json")) ?? {};
  if (dailyOn) {
    const fmt = typeof daily.format === "string" && daily.format ? daily.format : "YYYY-MM-DD";
    const folder = typeof daily.folder === "string" && daily.folder ? daily.folder.replace(/\/+$/, "") : "";
    const at = (offset: number) => { const d = new Date(now); d.setDate(d.getDate() + offset); return (folder ? `${folder}/` : "") + momentFormat(d, fmt); };
    parts.push(`日记在${folder ? `「${folder}」文件夹` : "库的最上层"}，文件名格式 ${fmt}：今天是「${at(0)}」，昨天「${at(-1)}」，前天「${at(-2)}」，明天「${at(1)}」` +
      (typeof daily.template === "string" && daily.template ? `；新日记套用模板「${daily.template}」` : ""));
  }
  const app = readJson(path.join(c, "app.json")) ?? {};
  const loc = app.newFileLocation === "current" ? "当前笔记所在的文件夹" : app.newFileLocation === "folder" && app.newFileFolderPath ? `「${app.newFileFolderPath}」文件夹` : "库的最上层";
  parts.push(`新笔记（cmd+n）默认建在${loc}`);
  if (app.promptDelete === false) parts.push("在这个库里删除笔记不会弹确认，删除前必须先问用户");
  const plugins = readJson(path.join(c, "community-plugins.json"));
  if (Array.isArray(plugins) && plugins.length) parts.push(`装了第三方插件：${plugins.slice(0, 16).map((p: string) => PLUGIN_NAMES[p] ?? p).join("、")}`);
  const hot = readJson(path.join(c, "hotkeys.json"));
  const custom = hot && typeof hot === "object" ? Object.entries(hot as Record<string, { modifiers?: string[]; key?: string }[]>).filter(([, v]) => Array.isArray(v) && v.length) : [];
  parts.push(custom.length ? `自定义快捷键：${custom.slice(0, 12).map(([cmd, v]) => `${cmd} = ${(v[0]!.modifiers ?? []).join("+")}${v[0]!.modifiers?.length ? "+" : ""}${v[0]!.key ?? ""}`).join("；")}` : "快捷键都是默认的");
  const where = vault.path.startsWith(home) ? `~${vault.path.slice(home.length)}` : vault.path;
  return { vault: vault.name, vaultPath: vault.path, line: `用户的 Obsidian：当前库「${vault.name}」（${where}）。${parts.join("；")}。` };
}

/** The person's own setup of the app in front, as one line for the planner and Codex; "" when there is none. */
export function profileFor(app: string | null | undefined, windowTitle: string | null | undefined): string {
  if (!app || !/obsidian/i.test(app)) return "";
  try { return obsidianProfile(windowTitle ?? "")?.line ?? ""; } catch { return ""; }
}
