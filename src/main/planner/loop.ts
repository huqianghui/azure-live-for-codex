// The planner loop (freefall's design, src/freefall/brain/loop.py, MIT): every turn the model gets the target app's
// screenshot and its numbered accessibility elements, writes a few command lines, and each line runs the moment it
// is complete — through the gate first. After the turn the screen settles and the next turn sees the result, until
// the model writes done, hands off to Codex, needs the user, or the limits are reached.
import { parseAction, scriptFor, type AppleAction } from "./appleActions";
import { checkTiered, type Decide } from "./checker";
import { judge, taskIsRisky, taskQuits } from "./gate";
import { parseLine, type Command, type Parsed } from "./lines";
import type { Stream, Usage } from "./model";
import { elementTable, systemPrompt, turnText, type ActMode, type AxElement, type Shot } from "./prompt";
import { tr } from "../../shared/i18n";

/** One step for the helper (the app's Step type). */
export type HelperStep = { press: string } | { type: string; replace?: boolean } | { key: string; mods?: string[] } | { scroll: "up" | "down" | "left" | "right"; amount?: number } | { menu: string };

export interface PlannerList { app: string; pid: number; window: string; document?: string; elements: AxElement[]; focused?: AxElement; focusedEditable?: boolean; texts?: { text: string; x: number; y: number }[]; menus?: { path: string; shortcut?: string }[] }
export interface PlannerDeps {
  mode: () => ActMode;
  list: () => Promise<PlannerList | null>;
  shot: (pid: number) => Promise<Shot | null>;
  act: (pid: number, steps: HelperStep[]) => Promise<{ ok: boolean; error?: string; refused?: string }>;
  open: (target: string, front: boolean) => Promise<{ ok: boolean; error?: string; app?: string }>;
  click: (x: number, y: number, count: number, button: string) => Promise<{ ok: boolean; error?: string }>;
  confirm: (what: string, why: string) => Promise<boolean>;
  say: (text: string) => void;
  status: (text: string) => void;
  skill: (app: string) => string;
  notes: (app: string) => string[];
  /** The user's own task list (the planner's `task add / done`), kept by the app. */
  tasks?: { list: () => { id: number; title: string; done: boolean }[]; add: (title: string) => number; done: (id: number) => boolean };
  stream: Stream;
  stopped: () => boolean;
  log: (event: string, data: Record<string, unknown>) => void;
  sleep?: (ms: number) => Promise<void>;
  /** Run one of the vetted AppleScript actions (appleActions.ts); its result text goes to the model. */
  script?: (lines: string[]) => Promise<{ ok: boolean; out?: string; error?: string }>;
  /** The user's home folder, for ~/ paths in script actions. */
  home?: string;
  /** The model for the done check (checker.ts); without it the planner's done stands as before. */
  check?: Stream;
  /** A fast decision model asked first (Jev); the check model only when it is not clear. */
  decide?: Decide;
  /** A larger budget for work across apps (the strong model): acting turns and acting time. */
  budget?: { turns: number; ms: number };
}
export type PlannerResult = { status: "done" | "handoff" | "asked" | "stopped" | "failed" | "limit"; text: string; turns: number; ms: number; usage: Usage; lines: number };

const MAX_TURNS = 12;
/** Script actions that only read: they change nothing on screen or on disk, so they are not "acting". */
const READ_ONLY_ACTIONS = new Set(["calendar.find", "notes.find", "notes.read", "file.tail", "finder.list", "mail.find"]);
/** The done check may send the planner back this many times; a third done stands, marked as not confirmed. */
const MAX_CHECK_REJECTS = 2;
const MAX_MS = 110_000; // under the suite's 120 s and the person's patience
/** Waiting for another app's work (Copilot answering, Claude making a deck) counts toward neither MAX_MS nor
 *  MAX_TURNS: the owner's daily "Copilot gathers, Claude makes the deck" ran out at 12 turns / 110 s with the material
 *  pasted and the deck not asked for yet (2027-01-02: "make sure they can finish"). Everything together stops here. */
export const LONG_MAX_MS = 300_000;
/** Work across two apps (the strong model: Copilot gathers, Claude makes the deck) needs more acting than 12 turns /
 *  110 s — the daily flow stopped at 12 acting turns with the deck not asked for yet (2027-01-02). */
export const STRONG_BUDGET = { turns: 24, ms: 220_000 };
/** At most this many turns that only waited are not counted. */
const MAX_WAIT_TURNS = 18;
/** Time kept for the last look at the time limit: a Finder list alone takes up to 7 s, and the app's 125 s cap cut the
 *  check off when it started at 121 s (finder-005, 2026-12-29). */
const LIMIT_CHECK_MS = 12_000;
// Act or wait (freefall's settle.py, local judge): after acting, poll the window until it is still — the same
// list for QUIET_MS, no busy / progress indicator — at most REACT_MS for a first reaction plus EXTRA_MS.
const QUIET_MS = 300;
const REACT_MS = 1500;
const EXTRA_MS = 1000;
const POLL_MS = 150;
const BUSY = /^(AXBusyIndicator|AXProgressIndicator)$/;
const signature = (l: PlannerList) => `${l.app}|${l.window}|${l.elements.length}|${l.elements.slice(0, 60).map((e) => e.name).join("\u0001")}`;

/** Wait until the screen settled after acting (or the bound); returns why it stopped waiting. */
export async function settle(d: Pick<PlannerDeps, "list" | "stopped">, before: string | null, sleep: (ms: number) => Promise<void>, now = () => Date.now()): Promise<"still" | "bound" | "stopped" | "gone"> {
  const t0 = now();
  let last: string | null = null, stableSince = t0, reacted = false;
  while (now() - t0 < REACT_MS + EXTRA_MS) {
    if (d.stopped()) return "stopped";
    let timer: NodeJS.Timeout | undefined;
    const cap = new Promise<undefined>((res) => { timer = setTimeout(() => res(undefined), Math.max(0, REACT_MS + EXTRA_MS - (now() - t0))); });
    const l = await Promise.race([d.list(), cap]).finally(() => clearTimeout(timer));
    if (l === undefined) return "bound"; // a slow list (Finder, 150 rows) must not stretch the wait past its bound
    if (!l) return "gone";
    const sig = signature(l);
    const busy = l.elements.some((e) => BUSY.test(e.role));
    if (before !== null && sig !== before) reacted = true;
    if (sig !== last) { last = sig; stableSince = now(); }
    // Still: unchanged for QUIET_MS and nothing loading — once the app reacted, or the reaction window is over.
    else if (!busy && now() - stableSince >= QUIET_MS && (reacted || before === null || now() - t0 >= REACT_MS)) return "still";
    await sleep(POLL_MS);
  }
  return "bound";
}

export async function runPlanner(task: string, d: PlannerDeps): Promise<PlannerResult> {
  const sleep = d.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const t0 = Date.now();
  const usage: Usage = { input: 0, output: 0, cached: 0 };
  const history: string[] = [];
  const risky = taskIsRisky(task);
  const quits = taskQuits(task);
  let lines = 0;
  let verifyDone = false;
  let ran = 0; // lines that ran other than done / say: a pure answer from the screen is not checked
  let checkRejects = 0, lastMissing = "";
  // Progress per turn, for choosing the turn limit from data (owner, 2026-12-29): did the window change since the
  // last turn, and did the planner write the same lines again?
  let prevSig: string | null = null, prevLines = "";
  const end = (status: PlannerResult["status"], text: string, turns: number): PlannerResult => {
    const r = { status, text, turns, ms: Date.now() - t0, usage, lines };
    d.log("planner.end", { status, turns, ms: r.ms, lines, input: usage.input, output: usage.output, cached: usage.cached });
    return r;
  };
  // At the limit, look once more before giving up: the work is often done but "done" was never written (finder-005,
  // 2026-12-29: all three photos moved, then the limit, then Codex reported nothing done). Only a confirmed check
  // turns the limit into done; otherwise it goes on to Codex as before.
  const atLimit = async (text: string, turns: number): Promise<PlannerResult> => {
    d.log("planner.limit", { turns, ms: Date.now() - t0, check: Boolean(d.check), ran, stopped: d.stopped() });
    if (d.check && ran > 0 && !d.stopped()) {
      const now = await d.list().catch(() => null);
      if (now) {
        const nowShot = await d.shot(now.pid).catch(() => null);
        const texts = [...(now.texts ?? []).map((t) => t.text), ...now.elements.slice(0, 80).map((e) => e.name)];
        const c = await checkTiered({ task, claim: "(the planner ran out of turns or time without saying done; judge only from what ran and what shows)", actions: history.filter((h) => !h.startsWith("(")), app: now.app, window: now.window, texts, image: nowShot?.jpeg ?? null }, d.check, d.decide).catch(() => null);
        if (c?.usage) { usage.input += c.usage.input; usage.output += c.usage.output; usage.cached += c.usage.cached; }
        d.log("planner.check", { turn: turns, atLimit: true, by: c?.by ?? null, p: c?.p ?? null, done: c?.verdict?.done ?? null, missing: c?.verdict?.missing ?? "", ms: c?.ms ?? null, error: c?.error });
        if (c?.verdict?.done) return end("done", tr("做完了（到上限时检查确认）", "Done (confirmed by the check at the limit)"), turns);
      }
    }
    return end("limit", text, turns);
  };

  let waitedMs = 0, waitTurns = 0, modelRetries = 0;
  const maxTurns = d.budget?.turns ?? MAX_TURNS, maxMs = d.budget?.ms ?? MAX_MS;
  for (let turn = 1; turn <= maxTurns + waitTurns; turn++) {
    const linesBefore = lines;
    if (d.stopped()) return end("stopped", "", turn - 1);
    const spent = Date.now() - t0;
    if (spent - waitedMs > maxMs - (d.check ? LIMIT_CHECK_MS : 0) || spent > LONG_MAX_MS - (d.check ? LIMIT_CHECK_MS : 0)) return atLimit(tr("时间到了，还没做完", "Out of time before it was done"), turn - 1);
    const tList = Date.now();
    const list = await d.list();
    if (!list) return end("failed", tr("读不到当前应用", "Could not read the app in use"), turn - 1);
    const tShot = Date.now();
    const shot = await d.shot(list.pid).catch(() => null);
    const clocks = { listMs: tShot - tList, shotMs: Date.now() - tShot }; // where a slow turn's time goes, before the model
    const table = elementTable(list.elements, shot, `t${turn}`);
    const sig = signature(list);
    const progress = { changed: prevSig === null ? null : sig !== prevSig };
    prevSig = sig;
    const text = turnText({ task, app: list.app, window: list.window, document: list.document, history, notes: d.notes(list.app), skill: d.skill(list.app), table: table.lines, turn, tasks: d.tasks?.list(), texts: (list.texts ?? []).map((t) => t.text), shot: Boolean(shot), menus: list.menus })
      + (verifyDone ? "\n\nYou wrote done after acting last turn: check this screenshot. If the task is complete, write done again; otherwise go on." : "");
    // Lines as they complete: our own `script {…}` and `handoff "…"` first, everything else in freefall's grammar.
    const queue: Parsed[] = [];
    let wake: (() => void) | null = null;
    const ctrl = new AbortController();
    let streamDone = false;
    let handoffReason: string | null = null;
    let pending = "", index = 0;
    const takeLine = (line: string) => {
      const sm = /^\s*script\s+(\{.*\})\s*$/.exec(line);
      if (sm) { queue.push({ verb: "script", args: { json: sm[1]! }, raw: line.trim(), index: index++, source: null }); return; }
      const mm = /^\s*menu\s+"([^"]+)"\s*$/i.exec(line);
      if (mm) { queue.push({ verb: "menu", args: { path: mm[1]! }, raw: line.trim(), index: index++, source: null }); return; }
      const hm = /^\s*handoff\s+"([^"]*)"/i.exec(line);
      if (hm) { if (handoffReason === null) handoffReason = hm[1] ?? ""; queue.push({ verb: "handoff", args: { text: hm[1] ?? "" }, raw: line.trim(), index: index++, source: null }); return; }
      const p = parseLine(line, shot?.w ?? null, shot?.h ?? null, index, table.elements);
      if (p) { queue.push(p); index++; }
    };
    const onDelta = (delta: string) => {
      pending += delta;
      let nl: number;
      while ((nl = pending.indexOf("\n")) >= 0) { takeLine(pending.slice(0, nl)); pending = pending.slice(nl + 1); }
      wake?.();
    };
    const call = d.stream({ system: systemPrompt(d.mode()), text, image: shot?.jpeg ?? null }, onDelta, ctrl.signal)
      .then((r) => { if (r.usage) { usage.input += r.usage.input; usage.output += r.usage.output; usage.cached += r.usage.cached; } d.log("planner.turn", { turn, ...clocks, firstMs: r.firstMs, ms: r.ms, elements: table.lines.length, shot: Boolean(shot), input: r.usage?.input, output: r.usage?.output, changed: progress.changed }); })
      .catch((e) => { if (!ctrl.signal.aborted) throw e; })
      .finally(() => { if (pending.trim()) takeLine(pending); pending = ""; streamDone = true; wake?.(); });

    let waitedNow = 0;
    let acted = false, actedUi = false, changed = false, finished: { status: PlannerResult["status"]; text: string } | null = null;
    try {
      while (!finished) {
        if (!queue.length) {
          if (streamDone) break;
          await new Promise<void>((r) => { wake = r; });
          wake = null;
          continue;
        }
        const p = queue.shift()!;
        lines++;
        if ("rejected" in p) { history.push(`${p.raw} → rejected: ${p.reason}`); continue; }
        if (d.stopped()) { ctrl.abort(); finished = { status: "stopped", text: "" }; break; }
        const out = await runCommand(p, list, table.byNumber, shot, d, { risky, quits, sleep });
        history.push(`${p.raw} → ${out.note}`);
        if (p.verb !== "done" && p.verb !== "say") ran++;
        d.log("planner.line", { turn, verb: p.verb, ok: out.ok, note: out.note.slice(0, 80), ...(p.verb === "script" ? { action: scriptForLog(p.raw) } : {}) });
        if (out.final) {
          // done right after acting in the same turn: look at the result first (freefall's step check).
          // A script's own result is the evidence ("ok: made"); only UI steps are checked on the next screenshot.
          if (out.final.status === "done" && actedUi && !verifyDone) { verifyDone = true; history.push("(done was written after acting: verify next turn)"); break; }
          finished = out.final;
          break;
        }
        if (out.waited) waitedNow += out.waited;
        if (out.acted) { acted = true; verifyDone = false; if (p.verb !== "script") actedUi = true; }
        if (out.changesScreen) { changed = true; break; } // a big change: stop this turn, look again
        if (!out.ok && out.stop) break;
      }
      // The rest of this turn's text is not run, but the stream is let finish (≤ 2 s) so its token usage is known —
      // cutting it saves nothing (generated tokens are billed) and lost the usage of the turn.
      await Promise.race([call, sleep(2000)]);
      if (!streamDone) ctrl.abort();
    } catch (e) {
      d.log("planner.error", { turn, error: String(e).slice(0, 200) });
      // The model failing once (Azure "response.failed", 429, 5xx) is not the task failing: the same turn again, at most
      // twice. One ended the Copilot → Claude deck at turn 12 while Claude was making it (2027-01-02).
      if (modelRetries < 2 && /response\.failed|\b(429|500|502|503|504)\b|timed? ?out|ECONNRESET|overloaded/i.test(String((e as Error)?.message ?? e))) {
        modelRetries++;
        d.log("planner.retry", { turn, retry: modelRetries });
        await sleep(1500);
        turn--;
        continue;
      }
      return end("failed", String((e as Error).message ?? e), turn);
    }
    const linesThisTurn = history.slice(-Math.max(0, lines - linesBefore)).map((h) => h.split(" → ")[0]).join("\n");
    if (turn > 1) d.log("planner.progress", { turn, changed: progress.changed, repeated: linesThisTurn !== "" && linesThisTurn === prevLines });
    prevLines = linesThisTurn;
    if (finished && finished.status === "done" && d.check && ran > 0) {
      if (checkRejects >= MAX_CHECK_REJECTS) {
        return end("done", `${finished.text}${tr(`（检查没能确认：${lastMissing}）`, ` (the check could not confirm it: ${lastMissing})`)}`, turn);
      }
      // A second look at a fresh screen: what the planner claims, against what ran and what shows.
      if (actedUi || changed) await settle(d, signature(list), sleep);
      const now = acted || changed ? (await d.list()) ?? list : list;
      const nowShot = now === list ? shot : await d.shot(now.pid).catch(() => null);
      const texts = [...(now.texts ?? []).map((t) => t.text), ...now.elements.slice(0, 80).map((e) => e.name)];
      const c = await checkTiered({ task, claim: finished.text, actions: history.filter((h) => !h.startsWith("(")), app: now.app, window: now.window, texts, image: nowShot?.jpeg ?? null }, d.check, d.decide);
      if (c.usage) { usage.input += c.usage.input; usage.output += c.usage.output; usage.cached += c.usage.cached; }
      d.log("planner.check", { turn, by: c.by, p: c.p, done: c.verdict?.done ?? null, unsure: c.verdict?.unsure ?? null, missing: c.verdict?.missing ?? "", ms: c.ms, error: c.error });
      if (c.verdict && !c.verdict.done) {
        checkRejects++;
        lastMissing = c.verdict.missing || tr("没说缺什么", "not said what");
        history.push(`(done check: the task is not complete — ${lastMissing}. Do what is missing, or say what went wrong.)`);
        continue;
      }
    }
    if (finished) return end(finished.status, finished.text, turn);
    if (handoffReason !== null) return end("handoff", handoffReason, turn);
    waitedMs += waitedNow;
    if (waitedNow > 0 && !acted && waitTurns < MAX_WAIT_TURNS) { waitTurns++; d.log("planner.waiting", { turn, ms: waitedNow, waitTurns }); }
    if (!acted && !changed && !verifyDone) {
      // A turn with nothing done: once more with the rejection in view, then give up to Codex.
      if (history.slice(-3).every((h) => h.includes("rejected")) && turn >= 2) return end("handoff", tr("规划没有给出能执行的步骤", "The planner gave no step that could run"), turn);
    }
    if (actedUi || changed) {
      const why = await settle(d, signature(list), sleep);
      if (why !== "still") d.log("planner.settle", { turn, why });
    }
  }
  return atLimit(tr("步数到了上限，还没做完", "Reached the step limit before it was done"), maxTurns + waitTurns);
}

/** A script action for the log: its name and what a read looked for (the words a search used), never the text it
 *  writes — a reply's body or a line added to a file stays out of the log, as typed text does (R22). */
export function scriptForLog(raw: string): string {
  const m = /\{[\s\S]*\}/.exec(raw);
  try {
    const a = JSON.parse(m ? m[0] : raw) as Record<string, unknown>;
    const name = String(a.do ?? "?");
    const looked = READ_ONLY_ACTIONS.has(name) ? ["text", "path", "subject", "title", "name"].filter((k) => typeof a[k] === "string").map((k) => `${k}=${String(a[k]).slice(0, 60)}`) : [];
    return [name, ...looked].join(" ");
  } catch {
    return "(unreadable)";
  }
}

type Outcome = { ok: boolean; note: string; acted?: boolean; changesScreen?: boolean; stop?: boolean; waited?: number; final?: { status: PlannerResult["status"]; text: string } };

async function runCommand(c: Command, list: PlannerList, byNumber: Map<number, AxElement>, shot: Shot | null, d: PlannerDeps, ctx: { risky: boolean; quits: boolean; sleep: (ms: number) => Promise<void> }): Promise<Outcome> {
  const el = typeof c.args.el === "number" ? byNumber.get(c.args.el) : undefined;
  // What has keyboard focus, for the Delete floor: a text input erases text there; anything else may delete a selection.
  const focus = list.focusedEditable ? [{ role: "AXTextField", describe: "a text field" }] : [];
  const v = judge(c, el, { focused: list.focused, taskRisky: ctx.risky, focus, app: list.app, taskQuits: ctx.quits });
  if (v.kind === "deny") return { ok: false, note: `refused: ${v.why}`, stop: true };
  if (v.kind === "confirm") {
    const yes = await d.confirm(describe(c, el), v.why);
    if (!yes) return { ok: false, note: "the user said no", final: { status: "asked", text: tr("已取消，没有执行", "Cancelled, nothing done") } };
  }
  const helper = async (steps: HelperStep[], changes = false): Promise<Outcome> => {
    const r = await d.act(list.pid, steps);
    if (r.refused === "stopped" || r.refused === "user") return { ok: false, note: r.refused, final: { status: "stopped", text: "" } };
    if (r.refused === "secure") return { ok: false, note: "refused: password field", stop: true };
    return r.ok ? { ok: true, note: "ok", acted: true, changesScreen: changes } : { ok: false, note: r.refused === "changed" ? "stale_target" : `failed: ${r.error ?? "?"}`, stop: true };
  };
  switch (c.verb) {
    case "el_press": return el ? helper([{ press: el.name }], /^(AXRow|AXCell|AXTab|AXLink|AXMenuItem)$/.test(el.role)) : { ok: false, note: "stale_target", stop: true };
    case "el_focus": return el ? helper([{ press: el.name }]) : { ok: false, note: "stale_target", stop: true };
    // type #N "x" sets the field to x (a search, a name, a value): what it held is replaced, as a person retyping.
    case "el_type": return el ? helper([{ press: el.name }, { type: String(c.args.text), replace: true }]) : { ok: false, note: "stale_target", stop: true };
    case "type": return helper([{ type: String(c.args.text) }]);
    case "press": {
      const keys = (c.args.keys as string[]).map((k) => (k === "option" ? "alt" : k === "control" ? "ctrl" : k));
      const mods = keys.filter((k) => ["cmd", "shift", "alt", "ctrl", "fn"].includes(k));
      const key = keys.filter((k) => !mods.includes(k)).pop();
      if (!key) return { ok: false, note: "a modifier alone does nothing", stop: false };
      return helper([mods.length ? { key, mods } : { key }], key === "return" || mods.includes("cmd"));
    }
    case "scroll": {
      const dy = Number(c.args.dy), dx = Number(c.args.dx);
      const dir = Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? "down" : "up") : dx > 0 ? "right" : "left";
      return helper([{ scroll: dir, amount: Math.min(1, Math.max(0.05, Math.max(Math.abs(dy), Math.abs(dx)) / 1000)) }]);
    }
    case "click":
    case "double": {
      if (d.mode() === "background") return { ok: false, note: "refused: pointer clicks are off in background mode, use #N", stop: false };
      if (!shot) return { ok: false, note: "no screenshot this turn", stop: true };
      const x = shot.x + (Number(c.args.x) * shot.sw) / shot.w, y = shot.y + (Number(c.args.y) * shot.sh) / shot.h;
      const r = await d.click(x, y, c.verb === "double" ? 2 : Number(c.args.count ?? 1), String(c.args.button ?? "left"));
      return r.ok ? { ok: true, note: "ok", acted: true, changesScreen: true } : { ok: false, note: `failed: ${r.error}`, stop: true };
    }
    case "open": {
      const r = await d.open(String(c.args.text), true);
      return r.ok ? { ok: true, note: `ok${r.app ? ` (${r.app})` : ""}`, acted: true, changesScreen: true } : { ok: false, note: `failed: ${r.error}`, stop: true };
    }
    case "wait": { const ms = Math.min(Number(c.args.ms), 10_000); await ctx.sleep(ms); return { ok: true, note: "ok", waited: ms }; }
    case "say": d.say(String(c.args.text)); return { ok: true, note: "said", final: { status: "asked", text: String(c.args.text) } };
    case "note": return { ok: true, note: "noted" };
    // `menu "View > Show Path Bar"`: the app's own menu command by its path (no pointer, works behind other windows).
    case "menu": {
      const path = String(c.args.path);
      if (list.menus && list.menus.length && !list.menus.some((m) => m.path === path)) return { ok: false, note: `no menu command "${path}" (use one listed under Menu commands)`, stop: false };
      return helper([{ menu: path }], /\.\.\.|…$/.test(path));
    }
    case "handoff": return { ok: true, note: "handed off", final: { status: "handoff", text: String(c.args.text) } };
    case "script": {
      if (!d.script) return { ok: false, note: "script actions are not available here", stop: false };
      const a = parseAction(String(c.args.json));
      if ("error" in a) return { ok: false, note: `rejected: ${a.error}`, stop: false };
      const sc = scriptFor(a as AppleAction, d.home ?? "/");
      if ("error" in sc) return { ok: false, note: `rejected: ${sc.error}`, stop: false };
      const r = await d.script(sc.lines);
      // A read (a folder listing, mail, notes) is what the planner works from: cut at 600 it lost the photos in a full
      // Downloads (61 items with long names) and the planner guessed "beach.png" (finder-005, 2026-12-29).
      const cap = READ_ONLY_ACTIONS.has((a as AppleAction).do) ? 4000 : 600;
      return r.ok ? { ok: true, note: `ok${r.out ? `: ${r.out.slice(0, cap)}` : ""}`, acted: !READ_ONLY_ACTIONS.has((a as AppleAction).do) } : { ok: false, note: `failed: ${(r.error ?? "").slice(0, 200)}`, stop: true };
    }
    case "task": {
      if (!d.tasks) return { ok: false, note: "no task list here", stop: false };
      if (c.args.op === "add") return { ok: true, note: `added #${d.tasks.add(String(c.args.text))}` };
      if (c.args.op === "done") return d.tasks.done(Number(c.args.id)) ? { ok: true, note: "marked done" } : { ok: false, note: "no such task", stop: false };
      return { ok: false, note: "task activate is not used here", stop: false };
    }
    case "done": return { ok: true, note: "done", final: { status: "done", text: String(c.args.text) } };
    default: return { ok: false, note: `not supported here: ${c.verb}`, stop: false };
  }
}

function describe(c: Command, el?: AxElement): string {
  if (c.verb === "el_press" && el) return tr(`按下「${el.name}」`, `press "${el.name}"`);
  if (c.verb === "el_type" && el) return tr(`在「${el.name}」里输入`, `type in "${el.name}"`);
  if (c.verb === "press") return `${tr("按", "press")} ${(c.args.keys as string[]).join("+")}`;
  if (c.verb === "type") return tr("输入文字", "type text");
  return c.raw;
}
