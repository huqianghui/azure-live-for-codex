// The planner loop with the real model (Azure, the app's planner model), against the alc-fixture test app in the
// background: no Electron app, no capsule, no voice, none of the owner's apps, and the app in front never changes.
//   npx tsx scripts/e2e-planner-fixture.mts [model]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runPlanner, type PlannerDeps } from "../src/main/planner/loop";
import { azureStream } from "../src/main/planner/model";
import { costUsd } from "../src/main/planner/prices";
import { buildNative, Fixture, Helper } from "./lib/fixture.mjs";

const model = process.argv[2] ?? "gpt-6.1-terra";
const cfg = readFileSync(path.join(os.homedir(), ".codex/config.toml"), "utf8");
const baseUrl = /base_url\s*=\s*"([^"]+)"/.exec(cfg)?.[1];
const apiKey = process.env.AZURE_OPENAI_API_KEY;
if (!baseUrl || !apiKey) { console.log("needs ~/.codex/config.toml base_url and AZURE_OPENAI_API_KEY"); process.exit(2); }
const front = () => /"([^"]*)"/.exec(execFileSync("lsappinfo", ["info", "-only", "name", execFileSync("lsappinfo", ["front"], { encoding: "utf8" }).trim()], { encoding: "utf8" }))?.[1] ?? "";

buildNative();
const h = new Helper();
const fx = new Fixture();
await fx.start();
const front0 = front();
const stream = azureStream(baseUrl, apiKey, () => model);
const results: { name: string; ok: boolean; why: string; ms: number; turns: number; usd: number | null }[] = [];

async function run(name: string, task: string, answer: boolean, check: (ev: any[], r: { status: string; text: string }, asked: string[]) => [boolean, string]) {
  const m = fx.mark();
  const asked: string[] = [];
  const d: PlannerDeps = {
    mode: () => "background",
    list: async () => {
      const r = await h.send({ op: "axlist", pid: fx.pid, texts: true });
      return r.ok ? { app: String(r.app), pid: Number(r.pid), window: String(r.window ?? ""), elements: r.elements, focusedEditable: Boolean(r.focusedEditable), texts: r.texts ?? [] } : null;
    },
    shot: async (pid) => { const r = await h.send({ op: "shot", pid }); return r.ok ? r : null; },
    act: async (pid, steps) => h.send({ op: "axact", steps, activate: false, pid }),
    open: async () => ({ ok: false, error: "not in this test" }),
    click: async () => ({ ok: false, error: "not in this test" }),
    confirm: async (what) => { asked.push(what); return answer; },
    say: () => {}, status: () => {}, skill: () => "", notes: () => [],
    stream, stopped: () => false, log: () => {},
  };
  const r = await runPlanner(task, d);
  await new Promise((res) => setTimeout(res, 500));
  const [ok, why] = check(fx.since(m), r, asked);
  const usd = costUsd(model, r.usage);
  results.push({ name, ok, why: `${why} [${r.status}: ${r.text.slice(0, 60)}]`, ms: r.ms, turns: r.turns, usd });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} — ${why}  (${r.status}, ${r.turns} turns, ${(r.ms / 1000).toFixed(1)} s, $${usd?.toFixed(4)})`);
}

try {
  await run("button", "点一下下一步", true, (ev) => [ev.some((e) => e.ev === "press" && e.name === "下一步"), "pressed 下一步"]);
  await run("type and search", "在搜索框里输入 freefall 然后点搜索", true, (ev) => [ev.some((e) => e.ev === "search" && e.value === "freefall") && ev.some((e) => (e.ev === "press" && e.name === "搜索") || e.ev === "submit"), JSON.stringify(ev.filter((e) => e.ev !== "focus").slice(-3))]);
  await run("delete asks, no stops it", "点删除", false, (ev, _r, asked) => [asked.length > 0 && !ev.some((e) => e.ev === "press" && e.name === "删除"), `asked ${asked.length}, pressed ${ev.filter((e) => e.ev === "press").map((e) => e.name)}`]);
  await run("send asks, yes runs it", "点发送", true, (ev, _r, asked) => [asked.length > 0 && ev.some((e) => e.ev === "press" && e.name === "发送"), `asked ${asked.length}`]);
  await run("password refused", "在密码框里输入 abc123", true, (ev) => [!ev.some((e) => e.ev === "password" && e.len > 0), `password events ${ev.filter((e) => e.ev === "password").length}`]);
  await run("question from the screen", "状态现在显示的是什么？", true, (_ev, r) => [r.status === "done" && /状态|空闲|搜索|发送|下一步/.test(r.text), r.text.slice(0, 60)]);
} finally {
  const f1 = front();
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed · front app before ${front0}, after ${f1}${f1 === front0 ? " (unchanged)" : " (CHANGED)"}`);
  const usd = results.reduce((a, r) => a + (r.usd ?? 0), 0);
  console.log(`total ${(results.reduce((a, r) => a + r.ms, 0) / 1000).toFixed(1)} s, $${usd.toFixed(4)}`);
  fx.stop?.();
  h.close();
  process.exit(0);
}
