// The week's requests, for picking test cases (dataset/README.md §5, step 2). Reads the app's requests.jsonl, joins
// each task's end and each "不对" mark to its request, and writes a summary to ~/E2E/daily/ — never into the repo
// (the requests are the person's own words).
//   node dataset/tools/daily.mjs [--days 7] [--file path/to/requests.jsonl]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FILE = arg("--file", path.join(os.homedir(), "Library/Application Support/Azure Live for Codex/requests.jsonl"));
const DAYS = Number(arg("--days", "7"));
const OUT = path.join(os.homedir(), "E2E/daily");
// A next request this soon after one is often a correction ("不对，是后天").
const QUICK_MS = 20_000;

if (!existsSync(FILE)) { console.error(`no requests yet: ${FILE}`); process.exit(1); }
const since = Date.now() - DAYS * 86_400_000;
const reqs = new Map(), tasks = new Map(), marks = new Map();
for (const l of readFileSync(FILE, "utf8").split("\n")) {
  if (!l.trim()) continue;
  let j; try { j = JSON.parse(l); } catch { continue; }
  if (j.type === "request" && Date.parse(j.at) >= since) reqs.set(j.id, j);
  else if (j.type === "task" && j.request) tasks.set(j.request, j);
  else if (j.type === "mark") marks.set(j.request, j);
}
const rows = [...reqs.values()].map((r, i, all) => {
  const task = tasks.get(r.id) ?? null;
  const next = all[i + 1];
  const quick = r.closedBy === "next" && r.nextGapMs != null && r.nextGapMs < QUICK_MS && next?.kind === "new";
  const failed = task && task.status !== "completed";
  const refused = r.events.some((e) => /act\.refused|confirm\.(ask|timeout)/.test(e.e));
  return { ...r, task, wrong: marks.has(r.id), quick, failed, refused, doneMs: task?.ms ?? r.activeMs };
});

const med = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const sec = (ms) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)} s`);
const group = (key) => {
  const g = new Map();
  for (const r of rows) { const k = key(r) ?? "（不知道）"; (g.get(k) ?? g.set(k, []).get(k)).push(r); }
  return [...g.entries()].sort((a, b) => b[1].length - a[1].length);
};
const table = (title, key) => `### ${title}\n\n| | 次数 | 不对 | 失败 | 马上又说了一句 | 首次回应中位 | 做完中位 |\n|---|---|---|---|---|---|---|\n` +
  group(key).map(([k, rs]) => `| ${k} | ${rs.length} | ${rs.filter((r) => r.wrong).length} | ${rs.filter((r) => r.failed).length} | ${rs.filter((r) => r.quick).length} | ${sec(med(rs.map((r) => r.firstReplyMs)))} | ${sec(med(rs.map((r) => r.doneMs)))} |`).join("\n") + "\n";
const line = (r) => `- ${r.at.slice(0, 16).replace("T", " ")} · ${r.app ?? "?"} · ${r.input} · ${r.handler ?? "?"} · ${sec(r.doneMs)}${r.wrong ? " · **不对**" : ""}${r.failed ? ` · 任务${r.task.status}` : ""}${r.quick ? " · 马上又说了一句" : ""}\n  > ${r.text.replace(/\n/g, " ")}`;

const flagged = rows.filter((r) => r.wrong || r.failed || r.quick);
const md = `# 最近 ${DAYS} 天的请求（${rows.length} 个）

生成：${new Date().toISOString().slice(0, 16)} · 来源：\`${FILE}\`
只在本机。挑中的请求改成假数据后才进 \`dataset/\`（dataset/README.md 第五节）。

${table("按应用", (r) => r.app)}
${table("按谁来做", (r) => r.handler?.split(":")[0])}
${table("按说还是打字", (r) => r.input)}
## 值得做成题的（点过不对、任务失败、或马上又说了一句）：${flagged.length} 个

${flagged.map(line).join("\n") || "（没有）"}

## 全部

${rows.map(line).join("\n")}
`;
mkdirSync(OUT, { recursive: true });
const out = path.join(OUT, `requests-${new Date().toISOString().slice(0, 10)}.md`);
writeFileSync(out, md);
console.log(`${rows.length} requests in the last ${DAYS} days, ${flagged.length} worth a look → ${out}`);
