// The done check: a second, independent look before the planner's `done` is believed (freefall's step_done on the
// model's claim, src/freefall/brain/loop.py `_verify_done`, MIT). freefall asks a fast decision model about the
// screenshot only; ours also sees the actions that ran and their results, so a claim with no action behind it is
// caught — "Added Call mum for tomorrow at 5 pm" after only a to-do list entry (calendar-010, 2026-12-27), or a
// six-cell Excel request with one row left out.
import type { Stream, Usage } from "./model";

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
