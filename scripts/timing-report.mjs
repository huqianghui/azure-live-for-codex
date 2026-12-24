// C1: where Skydive's time goes, from the app's own log (skydive.timing lines; no network, nothing sent).
//   node scripts/timing-report.mjs [log] [--since 2026-12-24]
// Columns are medians and p95 in ms: speech→request (transcription + turn end; spoken requests only — for a
// typed one it is ~0, for a confirmed one it is the time the user took to confirm), route (model decision or
// instant parse), act (the helper's steps), verify (the post-action change check), total (request → done).
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const since = args.includes("--since") ? args[args.indexOf("--since") + 1] : "";
const file = args.find((a) => !a.startsWith("--") && a !== since) ?? path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");

export function pct(xs, p) {
  const v = xs.filter((x) => typeof x === "number" && x >= 0).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.min(v.length - 1, Math.ceil((p / 100) * v.length) - 1)];
}

const rows = readFileSync(file, "utf8").split("\n").filter((l) => l.includes(" skydive.timing ") && l >= since).map((l) => JSON.parse(l.slice(l.indexOf("{"))));
const groups = {};
for (const r of rows) (groups[`${r.path} (${r.mode})`] ??= []).push({ ...r, speechMs: r.sinceLastWordMs - r.totalMs });
const cols = [["speech→request", "speechMs"], ["route", "routeMs"], ["act", "actMs"], ["verify", "verifyMs"], ["total", "totalMs"]];
const cell = (xs) => { const a = pct(xs, 50), b = pct(xs, 95); return a === null ? "-" : `${a} / ${b}`; };
console.log(["path", "n", ...cols.map((c) => `${c[0]} p50/p95`)].join(" | "));
for (const [k, v] of Object.entries(groups)) console.log([k, v.length, ...cols.map(([, f]) => cell(v.map((x) => x[f])))].join(" | "));
if (!rows.length) console.log("(no skydive.timing lines yet: they are written by 0.2.3.0 and later)");
