// Router evaluation, model only (no screen): which handler takes a request — instant / answer / realtime / planner /
// codex — measured on dataset/router/cases.json. Three routers: rules only; rules then the decision model
// (TypeSafe jev-latest, a choice question, ~0.3 s); rules then gpt-6.1-terra (for comparison).
//   npx tsx scripts/router-eval/eval.mts [jev|terra|rules] [repeats]
// Keys from the environment (TYPESAFE_API_KEY, AZURE_OPENAI_API_KEY); nothing is printed of them.
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseInstant } from "../../src/main/skydive/instant";
import { azureStream } from "../../src/main/planner/model";
import { decisionChoose, HEAVY as ROUTER_HEAVY, ROUTER_OPTIONS, ROUTER_QUESTION } from "../../src/main/skydive/router";
import type { DeciderProvider } from "../../src/main/skydive/decider";

type Label = "instant" | "answer" | "realtime" | "planner" | "strong" | "codex";
const data = JSON.parse(readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "../../dataset/router", process.env.CASES ?? "cases.json"), "utf8")) as { cases: { id: string; app: string; text: string; label: Label }[] };
const mode = process.argv[2] ?? "jev";
const repeats = Number(process.argv[3] ?? 1);

const HEAVY = ROUTER_HEAVY;
function rules(text: string, app: string): Label | null {
  if (parseInstant(text, null, Date.now(), app)) return "instant";
  if (HEAVY.test(text)) return "codex";
  return null;
}
const OPTIONS = ROUTER_OPTIONS;
const INSTR = ROUTER_QUESTION;

async function jev(text: string, app: string): Promise<{ label: Label | null; p: number; ms: number }> {
  const t0 = Date.now();
  const r = await fetch("https://api.typesafe.ai/v1/systemone", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.TYPESAFE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "jev-latest", state: { text: `Request: ${text}\nApp in front: ${app}`, context: {} }, questions: { route: { type: "choice", instructions: INSTR, criteria: OPTIONS } } }),
  });
  const j = (await r.json().catch(() => null)) as { answers?: { route?: { choice?: string; confidence?: number } } } | null;
  const c = j?.answers?.route?.choice as Label | undefined;
  return { label: c ?? null, p: j?.answers?.route?.confidence ?? 0, ms: Date.now() - t0 };
}

const cfg = readFileSync(path.join(os.homedir(), ".codex/config.toml"), "utf8");
const stream = azureStream(/base_url\s*=\s*"([^"]+)"/.exec(cfg)![1]!, process.env.AZURE_OPENAI_API_KEY!, () => "gpt-6.1-terra", 20);
async function terra(text: string, app: string): Promise<{ label: Label | null; p: number; ms: number }> {
  const t0 = Date.now();
  let out = "";
  const system = `${INSTR}\nAnswer with one word: answer, realtime, planner, strong or codex.\n` + Object.entries(OPTIONS).map(([k, v]) => `- ${k}: ${v}`).join("\n");
  await stream({ system, text: `Request: ${text}\nApp in front: ${app}`, image: null }, (d) => { out += d; }, new AbortController().signal);
  const m = /\b(answer|realtime|planner|strong|codex)\b/i.exec(out);
  return { label: (m?.[1]?.toLowerCase() as Label) ?? null, p: 1, ms: Date.now() - t0 };
}

// The Azure decision models (decider.ts), from the environment: DECIDER_BASE_URL, DECIDER_KEY, DECIDER_MODEL.
//   azure-decision: https://<res>.services.ai.azure.com/providers/microsoft/v1 + the Foundry key, deployment Decision-1.1
//   azure-openai:   https://<res>.openai.azure.com/openai/v1 (default: ~/.codex's base_url) + AZURE_OPENAI_API_KEY, gpt-6-luna
const azureChoose = mode === "azure-decision" || mode === "azure-openai"
  ? decisionChoose({ provider: mode as DeciderProvider, baseUrl: process.env.DECIDER_BASE_URL || (mode === "azure-openai" ? /base_url\s*=\s*"([^"]+)"/.exec(cfg)![1]! : ""), model: process.env.DECIDER_MODEL || (mode === "azure-openai" ? "gpt-6-luna" : "Decision-1.1"), apiKey: process.env.DECIDER_KEY || (mode === "azure-openai" ? process.env.AZURE_OPENAI_API_KEY! : "") }, { timeoutMs: 8000 })
  : null;
let errors = 0;
async function azure(text: string, app: string): Promise<{ label: Label | null; p: number; ms: number }> {
  const t0 = Date.now();
  const r = await azureChoose!(text, app);
  if (!r) errors++;
  return { label: r?.choice ?? null, p: r?.confidence ?? 0, ms: Date.now() - t0 };
}

const labels: Label[] = ["instant", "answer", "realtime", "planner", "strong", "codex"];
const per: Record<string, { right: number; all: number }> = Object.fromEntries(labels.map((l) => [l, { right: 0, all: 0 }]));
const confusion: Record<string, number> = {};
const misses: string[] = [];
const ms: number[] = [];
for (let k = 0; k < repeats; k++) {
  for (const c of data.cases) {
    let got = rules(c.text, c.app);
    if (!got && mode !== "rules") {
      const r = mode === "terra" ? await terra(c.text, c.app) : azureChoose ? await azure(c.text, c.app) : await jev(c.text, c.app);
      if (mode === "jev" && !r.label) errors++;
      ms.push(r.ms);
      got = r.label;
    }
    got ??= "planner"; // rules only: everything else goes to the planner, as now
    per[c.label]!.all++;
    if (got === c.label) per[c.label]!.right++;
    else { misses.push(`${c.id} [${c.label} → ${got}] ${c.text.slice(0, 70)}`); confusion[`${c.label}→${got}`] = (confusion[`${c.label}→${got}`] ?? 0) + 1; }
  }
}
const right = Object.values(per).reduce((a, b) => a + b.right, 0), all = Object.values(per).reduce((a, b) => a + b.all, 0);
ms.sort((a, b) => a - b);
console.log(`router: rules${mode === "rules" ? " only" : ` + ${mode}`} — ${right}/${all} (${((100 * right) / all).toFixed(1)} %)${ms.length ? `, model median ${ms[Math.floor(ms.length / 2)]} ms, p90 ${ms[Math.floor(ms.length * 0.9)]} ms, max ${ms.at(-1)} ms, no answer ${errors}` : ""}`);
for (const l of labels) console.log(`  ${l.padEnd(8)} ${per[l]!.right}/${per[l]!.all}`);
console.log("  confusions:", JSON.stringify(confusion));
console.log(misses.slice(0, 40).map((m) => "  - " + m).join("\n"));
