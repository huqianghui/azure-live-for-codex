// The router: which handler takes a request in Skydive — gpt-live answers (answer), gpt-realtime acts silently in one
// step (realtime), gpt-6.1-terra's planner loop (planner), the same loop with a stronger model for harder app work
// (strong, gpt-6.3-astra by default: where terra took many turns or gave up in the logs — finder-005 took terra
// 160–190 s and Codex, astra 20 s, 2026-12-29), or Codex (codex). Owner, 2026-12-29: "this is the core of the design". Rules first (instant commands are handled before this; obvious heavy work goes to Codex), then the
// decision model's choice question (TypeSafe jev-latest, ~0.3 s). Measured, model only (scripts/router-eval):
// rules + decision model 94.6 % on 148 labelled requests, 94.1 % on 34 held out (median 0.29 s); rules alone 74.3 %;
// rules + terra 82.3 % on the first 141, 1.4 s. A wider realtime description ("a few actions in one go") scored
// 92.6 % / 94.1 %, so this one stays.

export type Handler = "answer" | "realtime" | "planner" | "strong" | "codex";

/** Heavy work for Codex at once: code across a project, commands, tests, scripts, the web, batch work. */
import { deciderAnswers, deciderRequest, type DeciderCfg } from "./decider";

export const HEAVY = /项目|仓库|代码库|单元测试|跑.*测试|脚本|git\b|依赖|dev server|重构|refactor|批量|全部转|所有的?\s*\S*(都)?(转|改)|\brepo\b|run (the )?tests|\bscript\b|\binstall\b|codebase|\bnpm\b|\bpython\b.*run/i;

/** The web in general goes to Codex (it searches), unless the request names the app to use: "用 Copilot 网上查一下…"
 *  is work in Copilot, and went to Codex by this rule (daily-copilot-001, 2027-01-02). */
export const WEB_HEAVY = /上网|网上|天气|最新的?.*文档/i;
export const NAMES_APP = /(用|在|通过|打开|去)\s*[A-Za-z][\w .-]*|浏览器|\b(in|with|using) [A-Z][\w]+/;
export const isHeavy = (text: string) => HEAVY.test(text) || (WEB_HEAVY.test(text) && !NAMES_APP.test(text));

export const ROUTER_QUESTION = "Which handler should take this request from the user of a Mac? Choose by what has to be done, not by the words alone.";

/** The four handlers as the decision model reads them (tuned on dataset/router/cases.json). */
export const ROUTER_OPTIONS: Record<Handler, string> = {
  answer: "Only talk: chat, general knowledge, or a question about what is visible on the screen right now (a page, an error, a chart, a document shown). Nothing is changed and no app data has to be looked up.",
  realtime: "Exactly one action on something already visible in the app in front: press one button or link, type into one field, press one key or shortcut, toggle one switch. If the request names a second action (then, and, name it, go to) or something that is not on screen yet, it is not this.",
  planner: "One or two simple steps in an app with a known target: create, rename, move or delete one event, note or email; reply to, forward, flag, mark, file or delete one email; change one setting; open a page, folder or file; duplicate or rename one file; fill a few cells or a short form; wait for something, then do one step; a question answered from one app (an event, a note, a file count); a question asked in an assistant app the request names (Copilot, ChatGPT), its answer read back. Also anything that sends, deletes, pays or logs in when it is otherwise simple.",
  strong: "App work that needs thought across steps (also when the app the request names takes minutes for it: a deck made in Claude desktop): searching the mail for an email by what it is about and using what it says (answer from it, or act on it elsewhere); work across two apps (read in one, act or type in another); several files at once (move or sort a group of files: every photo, all the PDFs); editing the contents of a file in a project (change, add or remove lines, find and replace, create a small file). Replying to, forwarding or filing one named email is not this.",
  codex: "A coding agent's work: understanding or changing a whole project or codebase, running commands, scripts or tests, searching the web for current facts when no app is named to do it in, batch work on many files, or long work. Editing one known file is not this, and neither is work in an app the request names (make a deck in Claude, ask Copilot): that app does it.",
};

export type Choose = (text: string, app: string) => Promise<{ choice: Handler; confidence: number } | null>;

export interface RouteChoice { handler: Handler; by: "rules" | "decider" | "default"; confidence: number | null; ms: number }

/** Rules, then the decision model; with neither, the planner (as before the router). */
export async function chooseHandler(text: string, app: string, choose?: Choose): Promise<RouteChoice> {
  const t0 = Date.now();
  if (isHeavy(text)) return { handler: "codex", by: "rules", confidence: null, ms: 0 };
  const c = choose ? await choose(text, app).catch(() => null) : null;
  if (c) return { handler: c.choice, by: "decider", confidence: c.confidence, ms: Date.now() - t0 };
  return { handler: "planner", by: "default", confidence: null, ms: Date.now() - t0 };
}

/** The choice question through the configured decision model (decider.ts). null on any failure (the caller falls back). */
export function decisionChoose(cfg: DeciderCfg, opts: { timeoutMs?: number; fetchImpl?: typeof fetch; retryDelayMs?: number } = {}): Choose {
  const f = opts.fetchImpl ?? fetch;
  return async (text, app) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 3000);
    try {
      const req = deciderRequest(cfg, `Request: ${text}\nApp in front: ${app || "(unknown)"}`, { route: { type: "choice", instructions: ROUTER_QUESTION, criteria: ROUTER_OPTIONS } });
      const ask = () => f(req.url, { method: "POST", headers: req.headers, body: req.body, signal: ctrl.signal });
      let r = await ask();
      // TypeSafe refused (451) or failed (429, 5xx) now and then: 10 of 40 requests fell back to the default on
      // 2026-12-31, the same words answered a minute later. Asked once more, within the same time limit.
      if (r.status === 451 || r.status === 429 || r.status >= 500) {
        await new Promise((res) => setTimeout(res, opts.retryDelayMs ?? 150));
        r = await ask();
      }
      if (!r.ok) return null;
      const a = deciderAnswers(cfg, await r.json()).route;
      const choice = typeof a?.choice === "string" && a.choice in ROUTER_OPTIONS ? (a.choice as Handler) : null;
      return choice ? { choice, confidence: typeof a?.confidence === "number" ? a.confidence : 0 } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}

/** TypeSafe's Jev (the default decider), as before. */
export function jevChoose(apiKey: string, opts: { model?: string; baseUrl?: string; timeoutMs?: number; fetchImpl?: typeof fetch; retryDelayMs?: number } = {}): Choose {
  return decisionChoose({ provider: "typesafe", apiKey, model: opts.model || "jev-latest", baseUrl: opts.baseUrl || "https://api.typesafe.ai/v1" }, opts);
}
