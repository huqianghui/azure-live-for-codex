// The done check: a second, independent look before the planner's `done` is believed (freefall's step_done on the
// model's claim, src/freefall/brain/loop.py `_verify_done`, MIT). freefall asks a fast decision model about the
// screenshot only; ours also sees the actions that ran and their results, so a claim with no action behind it is
// caught — "Added Call mum for tomorrow at 5 pm" after only a to-do list entry (calendar-010, 2026-12-27), or a
// six-cell Excel request with one row left out.
import type { Stream, Usage } from "./model";

import { deciderAnswers, deciderRequest, deciderSeesImages, type DeciderCfg } from "../skydive/decider";

export interface CheckInput {
  task: string;
  /** The planner's done text. */
  claim: string;
  /** Every line that ran, with its result ("script {…} → ok: …"). */
  actions: string[];
  app: string;
  window: string;
  /** Texts visible in the app (accessibility), for what the screenshot shows too small. */
  texts: string[];
  image: string | null;
}

export type Verdict = { done: boolean; missing: string; unsure: boolean };

export const CHECK_SYSTEM = `You check whether a computer agent on a Mac really finished the user's task. You get the task, the actions the agent ran with their results, what the agent claims, the app in front with texts visible in it, and a screenshot of that app.

Answer with one line of JSON and nothing else:
{"done": true}
{"done": false, "missing": "what is not done yet, in a few words"}
{"done": true, "unsure": true}

- done is true only when the screenshot, the visible texts or an action's own result show that everything the task asks for has happened. The agent's claim is not evidence.
- Check every part of the task: each item, each cell, each event, each file. One part missing means done is false; name it in missing.
- An action's result is evidence for exactly what it says ("ok: made …", "moved …"). "task add … → added #3" only puts an item on the user's to-do list: it does not create a calendar event, a note, a file or a message.
- For a question, done is true when the claim answers it and the evidence supports the answer.
- When the place where the change would show is in view (the same day or week in a calendar, the same list or folder, the same cells) and the change is not in it, done is false.
- When the evidence shows neither way (the part that changed is not on screen and no result proves it), answer {"done": true, "unsure": true}.
- Write missing in the language of the task.`;

export function checkText(c: CheckInput): string {
  const texts = c.texts.map((t) => t.trim()).filter(Boolean).join(" | ").slice(0, 1500);
  return [
    `Task: ${c.task}`,
    `Actions run:\n${c.actions.length ? c.actions.map((a) => `- ${a.slice(0, 240)}`).join("\n") : "(none)"}`,
    `Agent's claim: ${c.claim}`,
    `App in front: ${c.app} — window "${c.window}"`,
    texts ? `Visible texts: ${texts}` : "",
    c.image ? "The screenshot of that app is attached." : "No screenshot.",
  ].filter(Boolean).join("\n\n");
}

/** The verdict from the model's reply; null when it is not one. */
export function parseVerdict(reply: string): Verdict | null {
  const m = /\{[^{}]*\}/.exec(reply);
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]) as { done?: unknown; missing?: unknown; unsure?: unknown };
    if (typeof o.done !== "boolean") return null;
    return { done: o.done, missing: typeof o.missing === "string" ? o.missing.slice(0, 200) : "", unsure: o.unsure === true };
  } catch {
    return null;
  }
}

/** Ask once; null on an error, a timeout or a reply that is no verdict (the claim then stands, as before). */
export async function checkDone(stream: Stream, c: CheckInput, timeoutMs = 15_000): Promise<{ verdict: Verdict | null; ms: number; usage: Usage | null; error?: string }> {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let reply = "";
  try {
    const r = await stream({ system: CHECK_SYSTEM, text: checkText(c), image: c.image }, (d) => { reply += d; }, ctrl.signal);
    return { verdict: parseVerdict(reply), ms: Date.now() - t0, usage: r.usage };
  } catch (e) {
    return { verdict: null, ms: Date.now() - t0, usage: null, error: String((e as Error)?.message ?? e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

// ---- A decision model first (freefall's decider: TypeSafe Jev's System One, src/freefall/decide/jev.py, MIT) ----------
// Jev answers a yes/no question with a probability in ~0.3 s (the model above takes 1–3 s) but names nothing missing.
// So: clearly done → done at once; clearly not → the model above names what is missing for the planner; in between,
// or no answer → the model above decides, as before. Model-only probe, 10 cases × 3 (.scratch/jev-probe2.mts):
// Jev 30/30 right with JEV_RULES (28/30 with a plain question), median 0.3 s; the model above 27/30.

export const JEV_RULES = [
  "Has everything the task asks for really happened? Yes only when the visible texts or an action's own result show it; the agent's claim is not evidence.",
  "Every part counts: each item, cell, event and file. One part missing means no.",
  "An action's result is evidence for exactly what it says. 'task add … → added' only puts an item on the user's to-do list: it does not create a calendar event, a note, a file or a message.",
  "For a question: yes when the claim answers it and the evidence supports it.",
].join(" ");

/** p ≥ DONE_P: done without asking the model; p < NOT_P: not done (the model names what is missing). */
export const DONE_P = 0.65;
export const NOT_P = 0.35;

export type Decide = (c: CheckInput) => Promise<number | null>;

export type DeciderOpts = { model?: string; baseUrl?: string; timeoutMs?: number; fetchImpl?: typeof fetch; images?: boolean };

/** One noul question to the configured decision model; the probability, or why there is none. A decider that reads
 *  images (Microsoft-Decision-1.1, gpt-6-luna) gets the screenshot too: Jev read text only, and a "not sure" from it
 *  sent the check on to the planner model (seconds) — Finder's three moved photos got 0.25 and 0.33 (2026-12-29). */
export async function decisionAsk(cfg: DeciderCfg, c: CheckInput, opts: DeciderOpts = {}): Promise<{ p: number | null; ms: number; error?: string; image?: boolean }> {
  const f = opts.fetchImpl ?? fetch;
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 8000);
  const image = deciderSeesImages(cfg) && opts.images !== false ? c.image : null;
  try {
    const req = deciderRequest(cfg, checkText({ ...c, image: null }), { step_done: { type: "noul", instructions: JEV_RULES } }, image);
    const r = await f(req.url, { method: "POST", headers: req.headers, body: req.body, signal: ctrl.signal });
    if (!r.ok) return { p: null, ms: Date.now() - t0, error: `HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 160)}` };
    const p = deciderAnswers(cfg, await r.json()).step_done?.noul;
    return typeof p === "number" && p >= 0 && p <= 1 ? { p, ms: Date.now() - t0, image: Boolean(image) } : { p: null, ms: Date.now() - t0, error: "no probability in the reply" };
  } catch (e) {
    return { p: null, ms: Date.now() - t0, error: ctrl.signal.aborted ? "timed out" : String((e as Error)?.message ?? e).slice(0, 160) };
  } finally {
    clearTimeout(timer);
  }
}

/** TypeSafe's Jev, as before (text only). */
export async function jevAsk(apiKey: string, c: CheckInput, opts: DeciderOpts = {}): Promise<{ p: number | null; ms: number; error?: string }> {
  return decisionAsk({ provider: "typesafe", apiKey, model: opts.model || "jev-latest", baseUrl: opts.baseUrl || "https://api.typesafe.ai/v1" }, c, opts);
}

export function decisionDecide(cfg: DeciderCfg, opts: DeciderOpts = {}): Decide {
  return async (c) => (await decisionAsk(cfg, c, opts)).p;
}

/** Jev through TypeSafe's System One API (text only: images were not tried with it yet). null on any failure. */
export function jevDecide(apiKey: string, opts: DeciderOpts = {}): Decide {
  return async (c) => (await jevAsk(apiKey, c, opts)).p;
}

/** The done check's deciders in turn (owner, 2026-12-31: Jev with the text first, gpt-6-luna with the screenshot when
 *  it is not sure): the first sure answer (p ≥ DONE_P or ≤ NOT_P) wins; none sure, the last answer there was (the
 *  planner model then decides, checkTiered); none at all, null. Each step is told whether it ran. */
export async function chainDecide(c: CheckInput, steps: { name: string; ask: (c: CheckInput) => Promise<{ p: number | null; ms: number; error?: string }>; onlyIfNoAnswer?: boolean }[],
  onStep?: (name: string, r: { p: number | null; ms: number; error?: string }) => void): Promise<number | null> {
  let last: number | null = null;
  for (const st of steps) {
    // A stand-in (Jev for Microsoft-Decision) is asked only when nothing before it answered, never when it was unsure.
    if (st.onlyIfNoAnswer && last !== null) continue;
    const r = await st.ask(c);
    onStep?.(st.name, r);
    if (r.p === null) continue;
    last = r.p;
    if (r.p >= DONE_P || r.p <= NOT_P) return r.p;
  }
  return last;
}

export type CheckResult = { verdict: Verdict | null; ms: number; usage: Usage | null; by: "decider" | "model" | "both"; p: number | null; error?: string };

/** The decider first, the model when the decider is not clear (or to name what is missing). */
export async function checkTiered(c: CheckInput, model: Stream, decide?: Decide): Promise<CheckResult> {
  const t0 = Date.now();
  const p = decide ? await decide(c) : null;
  if (p !== null && p >= DONE_P) return { verdict: { done: true, missing: "", unsure: false }, ms: Date.now() - t0, usage: null, by: "decider", p };
  const m = await checkDone(model, c);
  if (p !== null && p < NOT_P) {
    // The decision model reads text only; the planner model also sees the screenshot. When it confirms done, done
    // stands (owner, 2026-12-29: finder-005 had moved all three photos and listed them, the decision model gave
    // 0.25 and 0.33 and sent it back twice).
    if (m.verdict?.done) return { ...m, ms: Date.now() - t0, by: "both", p };
    const missing = m.verdict && !m.verdict.done && m.verdict.missing ? m.verdict.missing : "the check found nothing that shows it";
    return { verdict: { done: false, missing, unsure: false }, ms: Date.now() - t0, usage: m.usage, by: "both", p, error: m.error };
  }
  return { ...m, ms: Date.now() - t0, by: p === null ? "model" : "both", p };
}
