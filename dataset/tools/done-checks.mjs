// "Is it done?" — every decider's answer at each of the app's done checks, set beside the truth at that moment
// (scripts/macos-suite/run.mjs: check_truth = the case's own checks on the Mac's state, check_lines = the
// planner.check.* log lines). Compares strategies: Microsoft-Decision with the screenshot alone; Jev (text) then
// gpt-6-luna (screenshot) when Jev is not sure; Jev alone.
//   node dataset/tools/done-checks.mjs ~/E2E/results/<run> [<run> …]
import { readFileSync } from "node:fs";
import path from "node:path";

const DONE = 0.65, NOT = 0.35;
const verdict = (p) => (p == null ? null : p >= DONE ? true : p <= NOT ? false : null);
const parse = (l) => { const m = /(?:^| )(planner\.check\.[a-z.]+) (\{.*\})$/.exec(l); try { return m ? { ev: m[1], ...JSON.parse(m[2]) } : null; } catch { return null; } };

const checks = [];
for (const dir of process.argv.slice(2)) {
  const { results } = JSON.parse(readFileSync(path.join(dir, "results.json"), "utf8"));
  for (const r of results) {
    const lines = (r.check_lines ?? []).map(parse).filter(Boolean);
    let i = -1;
    const groups = [];
    for (const l of lines) {
      if (l.ev === "planner.check.decider") groups.push({ primary: l, shadows: [] }), i++;
      else if (i >= 0 && l.ev === "planner.check.shadow") groups[i].shadows.push(l);
    }
    groups.forEach((g, k) => checks.push({ id: r.id, truth: r.check_truth?.[k]?.done ?? null, ...g }));
  }
}
const by = (g, provider) => (g.primary.provider === provider ? g.primary : g.shadows.find((s) => s.provider === provider));
const strategies = {
  "A  Microsoft-Decision (text + screenshot)": (g) => { const d = by(g, "azure-decision"); return d && { v: verdict(d.p), ms: d.ms }; },
  "B  Jev (text), then gpt-6-luna (screenshot) when unsure": (g) => {
    const j = by(g, "typesafe"), l = by(g, "azure-openai");
    if (!j) return null;
    const vj = verdict(j.p);
    if (vj !== null || !l) return { v: vj, ms: j.ms };
    return { v: verdict(l.p), ms: j.ms + l.ms };
  },
  "C  Jev alone (text)": (g) => { const j = by(g, "typesafe"); return j && { v: verdict(j.p), ms: j.ms }; },
  "D  gpt-6-luna alone (text + screenshot)": (g) => { const l = by(g, "azure-openai"); return l && { v: verdict(l.p), ms: l.ms }; },
};
const known = checks.filter((c) => c.truth !== null);
console.log(`${checks.length} done checks, ${known.length} with a known truth (${known.filter((c) => c.truth).length} done, ${known.filter((c) => !c.truth).length} not done)\n`);
console.log("| strategy | right | wrong | of which said done when not | not sure (→ the planner model) | median ms |\n|---|---|---|---|---|---|");
for (const [name, f] of Object.entries(strategies)) {
  const rows = known.map((c) => ({ c, r: f(c) })).filter((x) => x.r);
  if (!rows.length) { console.log(`| ${name} | – | – | – | – | – |`); continue; }
  const right = rows.filter((x) => x.r.v === x.c.truth).length, unsure = rows.filter((x) => x.r.v === null).length;
  const wrong = rows.length - right - unsure, falseDone = rows.filter((x) => x.r.v === true && x.c.truth === false).length;
  const ms = rows.map((x) => x.r.ms).sort((a, b) => a - b);
  console.log(`| ${name} | ${right}/${rows.length} | ${wrong} | ${falseDone} | ${unsure} | ${ms[Math.floor(ms.length / 2)]} |`);
}
console.log("\nEach check:");
for (const c of checks) console.log(`  ${c.id.padEnd(34)} truth=${c.truth}  ${[c.primary, ...c.shadows].map((x) => `${x.provider}:${x.p == null ? "–" : x.p.toFixed(2)}(${x.ms}ms${x.image ? ",img" : ""})`).join("  ")}`);
