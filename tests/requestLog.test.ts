import { describe, expect, it } from "vitest";
import { IDLE_MS, RequestJournal, redact, type JournalLine, type RequestRecord } from "../src/main/requestLog";

function setup() {
  let t = 1_800_000_000_000;
  const lines: JournalLine[] = [];
  const j = new RequestJournal((l) => lines.push(JSON.parse(JSON.stringify(l))), () => t);
  return { j, lines, at: (ms: number) => (t += ms) };
}
const start = { input: "voice" as const, kind: "new" as const, app: "Microsoft Teams", window: "Chat", skydive: true, sinceLastWordMs: 700 };

describe("RequestJournal", () => {
  it("attaches the log lines a request sets off, with times, and closes it when the next one arrives", () => {
    const { j, lines, at } = setup();
    j.begin({ ...start, text: "找一下 Alice，看她明天什么时候有空" });
    at(450); j.note("skydive.router", { handler: "planner", by: "decider", ms: 440 });
    at(900); j.replied();
    at(5000); j.note("planner.progress", { step: 1 });
    j.note("capsule.fit", { h: 120 }); // noise: not attached
    expect(lines).toHaveLength(0); // still open
    at(20000); j.begin({ ...start, text: "不对，是后天" });
    const r = lines[0] as RequestRecord;
    expect(r.type).toBe("request");
    expect(r.text).toBe("找一下 Alice，看她明天什么时候有空");
    expect(r.handler).toBe("planner");
    expect(r.firstReplyMs).toBe(1350);
    expect(r.events.map((e) => [e.t, e.e])).toEqual([[450, "skydive.router"], [6350, "planner.progress"]]);
    expect(r.activeMs).toBe(6350);
    expect(r.closedBy).toBe("next");
    expect(r.nextGapMs).toBe(26350);
  });

  it("closes an idle request, and on call end", () => {
    const { j, lines, at } = setup();
    j.begin({ ...start, text: "打开 Obsidian" });
    at(1000); j.note("skydive.instant", { app: "Obsidian" });
    at(IDLE_MS); j.tick();
    expect(lines).toHaveLength(0);
    at(1); j.tick();
    expect((lines[0] as RequestRecord).closedBy).toBe("idle");
    expect((lines[0] as RequestRecord).handler).toBe("instant");
    j.begin({ ...start, text: "今天的日记" });
    j.close("callEnd");
    expect((lines[1] as RequestRecord).closedBy).toBe("callEnd");
    expect((lines[1] as RequestRecord).nextGapMs).toBeNull();
  });

  it("writes a task's end as its own line pointing back to the request that started it", () => {
    const { j, lines, at } = setup();
    const id = j.begin({ ...start, input: "text", sinceLastWordMs: null, text: "根据这些材料做一个 PPT" });
    j.taskStarted("task-1");
    at(1000); j.begin({ ...start, text: "还有多久" });
    at(60000); j.taskEnded({ id: "task-1", status: "completed", threadId: "claude:1", startedAt: 0, endedAt: 61000, error: null });
    expect((lines[0] as RequestRecord).handler).toBe("codex");
    expect((lines[0] as RequestRecord).taskId).toBe("task-1");
    expect(lines[1]).toMatchObject({ type: "task", request: id, taskId: "task-1", status: "completed", backend: "claude", ms: 61000 });
  });

  it("marks the open request, or the one before it, as wrong", () => {
    const { j, lines, at } = setup();
    expect(j.markWrong()).toBe(false);
    const id = j.begin({ ...start, text: "给他发消息说我晚点到" });
    at(3000);
    expect(j.markWrong()).toBe(true);
    j.close("callEnd");
    at(1000);
    expect(j.markWrong()).toBe(true);
    const marks = lines.filter((l) => l.type === "mark");
    // One mark per request, however often it is clicked (6 lines for 2 marks in the installed app, 2026-12-30).
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ request: id, sinceRequestMs: 3000 });
    j.begin({ ...start, text: "下一个" });
    expect(j.markWrong()).toBe(true);
    expect(lines.filter((l) => l.type === "mark")).toHaveLength(2);
  });

  it("stopping SkyLive and the call ending are kept but not counted as the request's work", () => {
    const { j, lines, at } = setup();
    j.begin({ ...start, input: "text", sinceLastWordMs: null, text: "打开计算器" });
    at(3); j.note("skydive.instant", { kind: "open" });
    at(1760); j.note("skydive.phase", { phase: "ready", message: "已打开" });
    at(21000); j.note("skydive.stop", { source: "capsule-button" });
    at(300); j.note("skydive.phase", { phase: "idle" });
    at(1700); j.note("live.ended", { reason: "close_requested" });
    j.close("callEnd");
    const r = lines[0] as RequestRecord;
    expect(r.events).toHaveLength(5);
    expect(r.activeMs).toBe(1763);
  });

  it("never writes a password", () => {
    expect(redact("Log in with the username tester and the password hunter2")).toBe("Log in with the username tester and the password ***");
    expect(redact("密码是 1234，然后登录")).toBe("密码是 ***，然后登录");
    expect(redact("验证码：889900")).toBe("验证码：***");
    const { j, lines } = setup();
    j.begin({ ...start, text: "password: s3cret!" });
    j.note("skydive.route", { text: "password: s3cret!" });
    j.close("quit");
    expect(JSON.stringify(lines)).not.toContain("s3cret");
  });
});
