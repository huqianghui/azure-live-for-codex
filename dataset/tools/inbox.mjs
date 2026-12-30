// The daily operations inbox (dataset/inbox.md) → draft cases in dataset/cases/own. Each unticked line
// "- [ ] app | words | note" becomes daily-<app>-<NNN>-inbox.json (a draft: words, app, voice, the note), and the line
// is ticked and moved under 已整理 with the case id. Lines already ticked are left alone.
//   node dataset/tools/inbox.mjs [--dry-run]
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INBOX = path.join(DS, "inbox.md"), OWN = path.join(DS, "cases/own");
const DRY = process.argv.includes("--dry-run");
const SLUG = { "microsoft teams": "teams", teams: "teams", obsidian: "obsidian", claude: "claude", terminal: "claudecode", "claude code": "claudecode",
  finder: "finder", onedrive: "onedrive", "microsoft excel": "excel", excel: "excel", "microsoft word": "word", word: "word", "microsoft powerpoint": "powerpoint",
  powerpoint: "powerpoint", "microsoft outlook": "outlook", outlook: "outlook", safari: "safari", "google chrome": "chrome", chrome: "chrome", "microsoft edge": "edge",
  edge: "edge", mail: "mail", notes: "notes", calendar: "calendar", 微信: "wechat", wechat: "wechat" };
const APP = { teams: "Microsoft Teams", claudecode: "Terminal", onedrive: "Finder", excel: "Microsoft Excel", word: "Microsoft Word", powerpoint: "Microsoft PowerPoint",
  chrome: "Google Chrome", edge: "Microsoft Edge" };

const text = readFileSync(INBOX, "utf8");
const lines = text.split("\n");
const used = new Set(existsSync(OWN) ? readdirSync(OWN).map((f) => f.replace(/\.json$/, "")) : []);
const nextId = (slug) => {
  for (let n = 1; ; n++) {
    const prefix = `daily-${slug}-${String(n).padStart(3, "0")}`;
    if (![...used].some((u) => u.startsWith(prefix))) { const id = `${prefix}-inbox`; used.add(id); return id; }
  }
};
const done = [], keep = [];
for (const l of lines) {
  const m = /^- \[ \]\s*(.+)$/.exec(l.trim());
  if (!m) { keep.push(l); continue; }
  const [appRaw = "", goal = "", note = ""] = m[1].split("|").map((x) => x.trim());
  if (!goal) { keep.push(l); console.log(`skipped (no words after the app): ${l}`); continue; }
  const slug = SLUG[appRaw.toLowerCase()] ?? (appRaw.toLowerCase().replace(/[^a-z0-9]+/g, "") || "app");
  const id = nextId(slug);
  const c = { id, goal, app: APP[slug] ?? appRaw ?? "Any", tags: [slug, "daily"], lang: /[\u4e00-\u9fff]/.test(goal) ? "zh" : "en", input: "voice",
    source: `inbox ${new Date().toISOString().slice(0, 10)}`, draft: true,
    draft_note: { from_inbox: note || null, environment_needed: null, check_plan: null, missing: "测试环境、自动检查（从收件箱来，还没整理）" },
    start: { snapshot: "base", steps: [] }, followups: [], check: null, oracle: [], timeout_s: 180, confirm: null };
  if (!DRY) writeFileSync(path.join(OWN, `${id}.json`), JSON.stringify(c, null, 2) + "\n");
  done.push(`- [x] ${appRaw} | ${goal}${note ? ` | ${note}` : " |"} → ${id}`);
  console.log(`${DRY ? "would add" : "added"} ${id}: ${goal}`);
}
if (!done.length) { console.log("nothing new in dataset/inbox.md"); process.exit(0); }
const out = keep.join("\n").replace(/(## 已整理\n\n?)/, `$1${done.join("\n")}\n`);
if (!DRY) writeFileSync(INBOX, out);
console.log(`${done.length} new draft case(s)${DRY ? " (dry run)" : ""}; next: node dataset/tools/catalog.mjs`);
