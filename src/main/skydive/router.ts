// The router: which handler takes a request in Skydive — gpt-live answers (answer), gpt-realtime acts silently in one
// step (realtime), gpt-6.1-terra's planner loop (planner), or Codex (codex). Owner, 2026-12-29: "this is the core of
// the design". Rules first (instant commands are handled before this; obvious heavy work goes to Codex), then the
// decision model's choice question (TypeSafe jev-latest, ~0.3 s). Measured, model only (scripts/router-eval):
// rules + decision model 95.4 % on 141 labelled requests, 93.3 % on 30 held out; rules + terra 82.3 % / 60 %, 1.4 s.

export type Handler = "answer" | "realtime" | "planner" | "codex";

/** Heavy work for Codex at once: code across a project, commands, tests, scripts, the web, batch work. */
export const HEAVY = /项目|仓库|代码库|单元测试|跑.*测试|脚本|git\b|依赖|dev server|重构|refactor|批量|全部转|所有的?\s*\S*(都)?(转|改)|上网|网上|天气|最新的?.*文档|\brepo\b|run (the )?tests|\bscript\b|\binstall\b|codebase|\bnpm\b|\bpython\b.*run/i;

export const ROUTER_QUESTION = "Which handler should take this request from the user of a Mac? Choose by what has to be done, not by the words alone.";

/** The four handlers as the decision model reads them (tuned on scripts/router-eval/cases.json). */
export const ROUTER_OPTIONS: Record<Handler, string> = {
  answer: "Only talk: chat, general knowledge, or a question about what is visible on the screen right now (a page, an error, a chart, a document shown). Nothing is changed and no app data has to be looked up.",
  realtime: "Exactly one action on something already visible in the app in front: press one button or link, type into one field, press one key or shortcut, toggle one switch. If the request names a second action (then, and, name it, go to) or something that is not on screen yet, it is not this.",
  planner: "Several steps in apps on this Mac; looking up an app's own data (calendar events, emails, notes, files, settings panes); opening a page, folder or file and then doing something; editing one file (change, add or remove a line, create a small file); work across two apps; anything that sends, deletes, pays or logs in.",
  codex: "A coding agent's work: understanding or changing a whole project or codebase, running commands, scripts or tests, searching the web for current facts, batch work on many files, or long work. Editing one known file is not this.",
};

export type Choose = (text: string, app: string) => Promise<{ choice: Handler; confidence: number } | null>;

export interface RouteChoice { handler: Handler; by: "rules" | "decider" | "default"; confidence: number | null; ms: number }

/** Rules, then the decision model; with neither, the planner (as before the router). */
export async function chooseHandler(text: string, app: string, choose?: Choose): Promise<RouteChoice> {
  const t0 = Date.now();
  if (HEAVY.test(text)) return { handler: "codex", by: "rules", confidence: null, ms: 0 };
  const c = choose ? await choose(text, app).catch(() => null) : null;
  if (c) return { handler: c.choice, by: "decider", confidence: c.confidence, ms: Date.now() - t0 };
  return { handler: "planner", by: "default", confidence: null, ms: Date.now() - t0 };
}

/** The choice question through TypeSafe's System One API. null on any failure (the caller falls back). */
export function jevChoose(apiKey: string, opts: { model?: string; baseUrl?: string; timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Choose {
  const f = opts.fetchImpl ?? fetch;
  return async (text, app) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 3000);
    try {
      const r = await f(`${(opts.baseUrl || "https://api.typesafe.ai/v1").replace(/\/$/, "")}/systemone`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: opts.model || "jev-latest", state: { text: `Request: ${text}\nApp in front: ${app || "(unknown)"}`, context: {} }, questions: { route: { type: "choice", instructions: ROUTER_QUESTION, criteria: ROUTER_OPTIONS } } }),
        signal: ctrl.signal,
      });
      if (!r.ok) return null;
      const a = (await r.json() as { answers?: { route?: { choice?: unknown; confidence?: unknown } } })?.answers?.route;
      const choice = typeof a?.choice === "string" && a.choice in ROUTER_OPTIONS ? (a.choice as Handler) : null;
      return choice ? { choice, confidence: typeof a?.confidence === "number" ? a.confidence : 0 } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}
