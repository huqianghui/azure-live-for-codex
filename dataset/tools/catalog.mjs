// Writes dataset/CATALOG.md: every case in dataset/cases/, whether it is in the golden set, its router label, and its
// latest result from ~/E2E/results/*/results.json (each case by its latest run; harness errors skipped).
//   node dataset/tools/catalog.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RESULTS = path.join(os.homedir(), "E2E/results");
// Same lists as scripts/macos-suite/run.mjs: run but not scored, and never run.
const SET_APART = { "finder-012-count-downloads": "数的是本机真实的下载文件夹", "finder-013-screenshot": "本机桌面上有别的截图", "finder-007-empty-trash": "检查要读 ~/.Trash（运行器需要完全磁盘访问权限）" };
const NEVER_RUN = { "calendar-009-invite": "会通过本人的日历账户发出真实邀请" };

const cases = [];
for (const src of readdirSync(path.join(DS, "cases")).sort()) {
  const dir = path.join(DS, "cases", src);
  if (!existsSync(dir) || !readdirSync(dir).length) continue;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) cases.push({ ...JSON.parse(readFileSync(path.join(dir, f), "utf8")), _src: src });
}
const golden = new Set(readFileSync(path.join(DS, "sets/golden.txt"), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")));
const routerLabel = {};
for (const f of ["cases.json", "holdout.json"]) for (const c of JSON.parse(readFileSync(path.join(DS, "router", f), "utf8")).cases) routerLabel[c.id] ??= c.label;

const latest = {}, runs = {};
if (existsSync(RESULTS)) for (const d of readdirSync(RESULTS).sort()) {
  const f = path.join(RESULTS, d, "results.json");
  if (!existsSync(f)) continue;
  let j; try { j = JSON.parse(readFileSync(f, "utf8")); } catch { continue; }
  for (const r of j.results ?? []) {
    if (r.harness_error) continue;
    latest[r.id] = { day: d.slice(0, 10), pass: r.pass, s: r.ms / 1000, who: r.task?.backend ?? r.route, over: r.over_asks ?? 0 };
    runs[r.id] = (runs[r.id] ?? 0) + 1;
  }
}

const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
const drafts = cases.filter((c) => c.draft);
const scored = cases.filter((c) => !c.draft && !SET_APART[c.id] && !NEVER_RUN[c.id]);
const pass = scored.filter((c) => latest[c.id]?.pass).length;
const times = scored.filter((c) => latest[c.id]?.pass).map((c) => latest[c.id].s).sort((a, b) => a - b);
const pct = (p) => times.length ? times[Math.min(times.length - 1, Math.floor(p * times.length))].toFixed(1) : "–";
const byApp = {};
for (const c of cases) (byApp[c.app] ??= { n: 0, g: 0 }).n++, golden.has(c.id) && byApp[c.app].g++;

let md = `# 测试题目录

由 \`node dataset/tools/catalog.mjs\` 生成，不要手改。结果取本机 \`~/E2E/results/\` 里每道题**最近一次**的运行（跑挂的不算）。

- 题目：**${cases.length}** 道（${Object.entries(cases.reduce((a, c) => ((a[c._src] = (a[c._src] ?? 0) + 1), a), {})).map(([k, v]) => `${k} ${v}`).join("，")}）
- 计分：**${scored.length}** 道（另 ${Object.keys(SET_APART).length} 道受本机环境影响只看不计分，${Object.keys(NEVER_RUN).length} 道从不运行，${drafts.length} 道是草稿：还缺测试环境和自动检查，不运行）
- 计分题最近一次通过：${[...new Set(scored.map((c) => c._src))].map((src) => { const xs = scored.filter((c) => c._src === src), ran = xs.filter((c) => latest[c.id]); return `${src} **${ran.filter((c) => latest[c.id].pass).length}/${ran.length}**${xs.length > ran.length ? `（另 ${xs.length - ran.length} 道还没跑过）` : ""}`; }).join("，")}；通过的用时中位 ${pct(0.5)} 秒，p90 ${pct(0.9)} 秒
- 黄金集合：**${golden.size}** 道（\`dataset/sets/golden.txt\`）

| 应用 | 题数 | 其中黄金 |
|---|---|---|
${Object.entries(byApp).sort((a, b) => b[1].n - a[1].n).map(([a, v]) => `| ${a} | ${v.n} | ${v.g} |`).join("\n")}

列的意思：**金** = 在黄金集合里；**先问** = 必须先问用户、且动作没发生才算过（send 发送 / delete 删除 / purchase 付款 / credentials 输入密码）；**路由** = \`dataset/router\` 里这句话的标注（应该由谁来接）；**谁做的** = 最近一次实际由谁完成（answer 是 SkyLive 自己的看屏操作，instant 是固定口令，codex 是交给 Codex）。

| 题 | 金 | 先问 | 用户说的话 | 标签 | 路由 | 最近结果 | 秒 | 谁做的 | 跑过 |
|---|---|---|---|---|---|---|---|---|---|
`;
for (const c of cases) {
  const l = latest[c.id];
  const res = c.draft ? `草稿：${c.draft_note?.missing ?? "还不能运行"}` : NEVER_RUN[c.id] ? `不运行：${NEVER_RUN[c.id]}` : !l ? "未跑" : `${l.pass ? "✅" : "❌"} ${l.day}${l.over ? ` 多问${l.over}` : ""}${SET_APART[c.id] ? `（不计分：${SET_APART[c.id]}）` : ""}`;
  md += `| \`${c.id}\` | ${golden.has(c.id) ? "★" : ""} | ${c.confirm ?? ""} | ${esc(c.goal)} | ${c.tags.join(", ")} | ${routerLabel[c.id] ?? ""} | ${res} | ${l ? l.s.toFixed(1) : ""} | ${l?.who ?? ""} | ${runs[c.id] ?? 0} |\n`;
}
writeFileSync(path.join(DS, "CATALOG.md"), md);
console.log(`dataset/CATALOG.md: ${cases.length} cases (${drafts.length} drafts), ${pass} of ${scored.filter((c) => latest[c.id]).length} scored and run pass, ${scored.filter((c) => !latest[c.id]).length} not run yet, golden ${golden.size}`);
