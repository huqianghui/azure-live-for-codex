// One line per request in a file on this Mac (owner, 2026-12-30: "record what I do every day, together with the log,
// and turn it into test cases" — dataset/README.md §5). Never uploaded; Settings → Data and privacy turns it off.
//
// A request is opened when it reaches the app (spoken, typed, or handed over by GPT-Live) and closed when the next one
// arrives, the call ends, or nothing happens for IDLE_MS. While it is open, every main.log line is attached to it with
// its time since the request — so the record says who took it, what was done, what was asked, and how long each step
// took, without a hook in every path. Things that end after it closed (a Codex task, a "not right" mark) are lines of
// their own that point back to it by id.
import type { TaskView } from "../shared/types";

export const IDLE_MS = 3 * 60_000;
const MAX_EVENTS = 80;
const MAX_DETAIL = 300;
const MAX_TEXT = 1000;

/** Lines that say nothing about the request (the log writes them all the time). */
const NOISE = /^(conv\.|capsule\.|share\.|window\.|keyframe|live\.(stats|audio)|request\.)/;
/** Lines of SkyLive or the call ending: kept, but not the request's work (stopping SkyLive 23 s after Calculator had
 *  opened in 1.8 s made the request look 25 s long, installed app 2026-12-30). */
const WRAP_UP = /^(skydive\.(stop|stopped|cleanup|emergencyStop)|live\.(ended|session\.closed|error|connection))$/;
const isWork = (e: RequestEvent) => !WRAP_UP.test(e.e) && !(e.e === "skydive.phase" && /"phase":"idle"/.test(e.d ?? ""));

export interface RequestStart {
  text: string;
  input: "voice" | "text" | "delegation";
  /** "new": a request of its own; "steer": added to the task that is running. */
  kind: "new" | "steer";
  app: string | null;
  window: string | null;
  skydive: boolean;
  /** Spoken: the time from the last word heard to the request (the pause the app waited). */
  sinceLastWordMs: number | null;
}

export interface RequestEvent { t: number; e: string; d?: string }

export interface RequestRecord extends RequestStart {
  type: "request";
  v: 1;
  id: string;
  at: string;
  /** Who took it: the router's pick (instant, answer, realtime, planner, strong, codex) or the first route decision. */
  handler: string | null;
  /** First thing the person heard or saw after the request: GPT-Live's voice or the capsule's line. */
  firstReplyMs: number | null;
  taskId: string | null;
  events: RequestEvent[];
  /** Time of the last thing attached to it (the work it set off went on this long), and why it closed. */
  activeMs: number;
  closedBy: "next" | "idle" | "callEnd" | "quit";
  /** Time to the next request when that closed it: a quick next request is often a correction. */
  nextGapMs: number | null;
}

export interface TaskEndLine { type: "task"; v: 1; request: string | null; taskId: string; status: string; backend: "codex" | "claude"; ms: number | null; error: string | null; at: string }
export interface MarkLine { type: "mark"; v: 1; request: string; verdict: "wrong"; at: string; sinceRequestMs: number }
export type JournalLine = RequestRecord | TaskEndLine | MarkLine;

const iso = (ms: number) => new Date(ms).toISOString();

/** A password said or typed in a request ("password hunter2", "密码是 1234") never reaches the file. */
export function redact(s: string): string {
  return s.replace(/((?:password|passcode|passwd|密码|口令|验证码)\s*(?:is|was|are|=|:|：|是|为)?\s*)[^\s，。,.;；"'”’]+/gi, "$1***");
}

export class RequestJournal {
  private open: (RequestRecord & { _at: number }) | null = null;
  /** Requests already marked: a second click on the same one writes nothing more. */
  private marked = new Set<string>();
  /** The last closed request, for a mark made after it closed. */
  private last: { id: string; at: number } | null = null;
  /** Which request started which task, for the task's own line. */
  private taskOwner = new Map<string, string>();
  private seq = 0;

  constructor(private readonly write: (line: JournalLine) => void, private readonly now: () => number = Date.now) {}

  begin(r: RequestStart): string {
    const t = this.now();
    this.close("next", t);
    const id = `${iso(t).replace(/[:.]/g, "-")}-${++this.seq}`;
    this.open = { type: "request", v: 1, id, at: iso(t), ...r, text: redact(r.text.slice(0, MAX_TEXT)), handler: null, firstReplyMs: null, taskId: null, events: [], activeMs: 0, closedBy: "next", nextGapMs: null, _at: t };
    return id;
  }

  /** A main.log line. */
  note(event: string, detail: unknown): void {
    const o = this.open;
    if (!o) return;
    const t = this.now();
    if (t - o._at > IDLE_MS) return void this.close("idle", t);
    if (NOISE.test(event)) return;
    if (o.handler === null) {
      const d = detail as { handler?: string; decision?: string; to?: string; chooser?: string } | null;
      if (event === "skydive.router" && d?.handler) o.handler = d.handler;
      else if (event === "skydive.route" && d?.decision) o.handler = `realtime:${d.decision}`;
      else if (event === "skydive.route.forced" || event === "skydive.route.skip") o.handler = "codex";
      else if (event.startsWith("skydive.instant")) o.handler = "instant";
    }
    if (o.events.length >= MAX_EVENTS) return;
    const d = detail === "" || detail === undefined ? undefined : redact((typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, MAX_DETAIL));
    o.events.push(d === undefined ? { t: t - o._at, e: event } : { t: t - o._at, e: event, d });
  }

  /** GPT-Live spoke, or the capsule showed a line: the first one is the reply time. */
  replied(): void {
    const o = this.open;
    if (o && o.firstReplyMs === null) o.firstReplyMs = this.now() - o._at;
  }

  taskStarted(taskId: string): void {
    const o = this.open;
    if (!o) return;
    o.taskId ??= taskId;
    if (o.handler === null) o.handler = "codex";
    this.taskOwner.set(taskId, o.id);
  }

  taskEnded(t: Pick<TaskView, "id" | "status" | "threadId" | "startedAt" | "endedAt" | "error">): void {
    const request = this.taskOwner.get(t.id) ?? null;
    this.taskOwner.delete(t.id);
    this.note("task.end", { status: t.status });
    this.write({ type: "task", v: 1, request, taskId: t.id, status: t.status, backend: String(t.threadId ?? "").startsWith("claude:") ? "claude" : "codex", ms: t.endedAt ? t.endedAt - t.startedAt : null, error: t.error ? t.error.slice(0, MAX_DETAIL) : null, at: iso(this.now()) });
  }

  /** "这次不对": the open request, or the one just before. Returns false when there is none. */
  markWrong(): boolean {
    const t = this.now();
    const target = this.open ? { id: this.open.id, at: this.open._at } : this.last;
    if (!target) return false;
    if (this.marked.has(target.id)) return true;
    this.marked.add(target.id);
    if (this.marked.size > 200) this.marked.delete(this.marked.values().next().value!);
    this.write({ type: "mark", v: 1, request: target.id, verdict: "wrong", at: iso(t), sinceRequestMs: t - target.at });
    return true;
  }

  /** Called now and then: a request open for IDLE_MS with nothing new is closed. */
  tick(): void {
    const o = this.open;
    if (!o) return;
    const lastT = o.events.at(-1)?.t ?? 0;
    if (this.now() - o._at - lastT > IDLE_MS) this.close("idle");
  }

  close(why: RequestRecord["closedBy"], at = this.now()): void {
    const o = this.open;
    if (!o) return;
    this.open = null;
    const { _at, ...rec } = o;
    rec.closedBy = why;
    rec.activeMs = Math.max([...rec.events].reverse().find(isWork)?.t ?? 0, rec.firstReplyMs ?? 0);
    rec.nextGapMs = why === "next" ? Math.max(0, at - _at) : null;
    this.last = { id: rec.id, at: _at };
    this.write(rec);
  }

  get current(): string | null { return this.open?.id ?? null; }
}
