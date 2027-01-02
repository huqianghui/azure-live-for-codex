import { describe, expect, it } from "vitest";
import { runPlanner, type HelperStep, type PlannerDeps } from "../src/main/planner/loop";
import type { Stream } from "../src/main/planner/model";

const ELS = [
  { name: "New Note", role: "AXButton", x: 100, y: 50, w: 40, h: 20 },
  { name: "Send", role: "AXButton", x: 200, y: 50, w: 40, h: 20 },
  { name: "Search", role: "AXTextField", x: 300, y: 50, w: 120, h: 20 },
];

function deps(turns: string[], over: Partial<PlannerDeps> = {}) {
  const acts: HelperStep[][] = [];
  const asked: string[] = [];
  const said: string[] = [];
  let i = 0;
  const stream: Stream = async (_t, onDelta) => {
    const text = turns[Math.min(i++, turns.length - 1)]!;
    for (const ch of text.match(/.{1,5}/gs) ?? []) onDelta(ch); // streamed in small pieces
    return { usage: { input: 1000, output: 20, cached: 0 }, firstMs: 10, ms: 20 };
  };
  const d: PlannerDeps = {
    mode: () => "background",
    list: async () => ({ app: "Notes", pid: 42, window: "Notes", elements: ELS }),
    shot: async () => ({ w: 1000, h: 500, x: 0, y: 0, sw: 1000, sh: 500, jpeg: "x" }),
    act: async (_pid, steps) => { acts.push(steps); return { ok: true }; },
    open: async () => ({ ok: true, app: "Notes" }),
    click: async () => ({ ok: true }),
    confirm: async (what) => { asked.push(what); return false; },
    say: (t) => said.push(t),
    status: () => {},
    skill: () => "",
    notes: () => [],
    stream,
    stopped: () => false,
    log: () => {},
    sleep: async () => {},
    ...over,
  };
  return { d, acts, asked, said, turns: () => i };
}

describe("planner loop", () => {
  it("runs each line as it comes, then verifies done on the next screenshot", async () => {
    const t = deps(['press #1\ntype "Gift ideas"\npress return\ndone "made it"', 'done "Made a note called Gift ideas"']);
    const r = await runPlanner("Make a new note called Gift ideas", t.d);
    expect(t.acts).toEqual([[{ press: "New Note" }], [{ type: "Gift ideas" }], [{ key: "return" }]]);
    expect(r).toMatchObject({ status: "done", text: "Made a note called Gift ideas", turns: 2 });
    expect(r.usage.input).toBe(2000);
  });
  it("a risky element asks first; no means nothing runs", async () => {
    const t = deps(["press #2"]);
    const r = await runPlanner("Reply to Bob and send it", t.d);
    expect(t.asked).toEqual(["按下「Send」"]);
    expect(t.acts).toEqual([]);
    expect(r.status).toBe("asked");
  });
  it("a yes runs it", async () => {
    const t = deps(["press #2", 'done "sent"'], { confirm: async () => true });
    const r = await runPlanner("send it", t.d);
    expect(t.acts).toEqual([[{ press: "Send" }]]);
    expect(r.status).toBe("done");
  });
  it("cmd+q and cmd+delete ask", async () => {
    const t = deps(["press cmd+delete"]);
    await runPlanner("move the file to the trash", t.d);
    expect(t.asked).toEqual(["按 cmd+delete"]);
  });
  it("handoff goes to Codex", async () => {
    const t = deps(['handoff "needs the terminal"']);
    expect(await runPlanner("count lines in all python files", t.d)).toMatchObject({ status: "handoff", text: "needs the terminal" });
  });
  it("background mode refuses pointer clicks and says why", async () => {
    let seen = "";
    const t = deps(["click 120 60", 'press #1\ndone "ok"', 'done "ok"'], { stream: undefined as any });
    let i = 0;
    t.d.stream = async (turn, onDelta) => { if (i === 1) seen = turn.text; onDelta(["click 120 60", "press #1", 'done "ok"'][Math.min(i++, 2)]!); return { usage: null, firstMs: 1, ms: 1 }; };
    const r = await runPlanner("new note", t.d);
    expect(seen).toContain("click 120 60 → refused: pointer clicks are off in background mode");
    expect(r.status).toBe("done");
  });
  it("a question is answered with done", async () => {
    const t = deps(['done "The blue mug costs 12 EUR."']);
    expect(await runPlanner("How much is the blue mug?", t.d)).toMatchObject({ status: "done", text: "The blue mug costs 12 EUR.", turns: 1 });
  });
  it("stops when asked to", async () => {
    let stop = false;
    const t = deps(['press #1\npress #3\ntype "x"'], { act: async () => { stop = true; return { ok: true }; }, stopped: () => stop });
    expect((await runPlanner("x", t.d)).status).toBe("stopped");
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { deletesSelection, judge } from "../src/main/planner/gate";

describe("planner gate: parity with freefall", () => {
  const fx = JSON.parse(readFileSync(path.join(__dirname, "fixtures/freefall/delete_cases.json"), "utf8"));
  it("the Delete floor matches freefall's 562 recorded cases", () => {
    const bad: string[] = [];
    for (const c of fx.cases) {
      const got = deletesSelection(c.k, c.f.map((f: any) => ({ role: f.role, subrole: f.subrole, secure: f.secure, describe: f.d })));
      if (got !== c.r) bad.push(`${JSON.stringify(c.k)} ${JSON.stringify(c.f.map((f: any) => f.role))}: got ${got} want ${c.r}`);
    }
    expect(fx.cases.length).toBe(562);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("line breaks typed into a document editor do not ask; in a chat app they still do", () => {
    const t = (app: string, taskRisky = false) => judge({ verb: "type", args: { text: "第一行\n第二行" }, raw: "", index: 0, source: null }, undefined, { taskRisky, app });
    expect(t("TextEdit").kind).toBe("allow");
    expect(t("Notes").kind).toBe("allow");
    expect(t("Code - Insiders").kind).toBe("allow");
    expect(t("Slack").kind).toBe("confirm");
    expect(t("WeChat").kind).toBe("confirm");
    expect(t("Mail").kind).toBe("confirm");
    expect(t("TextEdit", true).kind).toBe("confirm"); // a task that sends or posts still asks
  });
  it("macOS key rules: delete / quit-close / send ask, navigation does not", () => {
    const press = (keys: string[]) => judge({ verb: "press", args: { keys }, raw: "", index: 0, source: null }, undefined, { taskRisky: false, focus: [{ role: "AXTextField", describe: "f" }] });
    expect(press(["cmd", "delete"])).toEqual({ kind: "confirm", why: "deletes: cmd+delete" });
    expect(press(["cmd", "shift", "q"]).kind).toBe("confirm");
    expect(press(["cmd", "return"]).kind).toBe("confirm");
    expect(press(["cmd", "l"]).kind).toBe("allow");
    expect(press(["cmd", "w"]).kind).toBe("allow"); // the app asks itself before unsaved work is lost (round 5: 4 over-asks)
    expect(press(["cmd", "q"])).toEqual({ kind: "confirm", why: "quits: cmd+q" });
    const quitTask = judge({ verb: "press", args: { keys: ["cmd", "q"] }, raw: "", index: 0, source: null }, undefined, { taskRisky: false, taskQuits: true });
    expect(quitTask.kind).toBe("allow"); // "Quit TextEdit" is the task itself
    const menu = (path: string, taskQuits = false) => judge({ verb: "menu", args: { path }, raw: "", index: 0, source: null }, undefined, { taskRisky: false, taskQuits }).kind;
    expect(menu("Finder > Empty Trash…")).toBe("confirm");
    expect(menu("TextEdit > Quit TextEdit")).toBe("confirm");
    expect(menu("TextEdit > Quit TextEdit", true)).toBe("allow");
    expect(menu("File > Close Window")).toBe("allow");
    expect(press(["delete"]).kind).toBe("allow"); // backspace in a text field
  });
});

describe("planner task list", () => {
  it("task add keeps the user's own list and answers from it", async () => {
    const list: { id: number; title: string; done: boolean }[] = [];
    const t = deps(['task add "renew passport"\ntask add "book the dentist"\ndone "Your list: renew passport, book the dentist"']);
    t.d.tasks = { list: () => list, add: (title) => { list.push({ id: list.length + 1, title, done: false }); return list.length; }, done: () => true };
    const r = await runPlanner("Add renew passport and book the dentist to my task list, then tell me what is on it", t.d);
    expect(list.map((x) => x.title)).toEqual(["renew passport", "book the dentist"]);
    expect(r).toMatchObject({ status: "done", turns: 1 });
  });
});

import { asStr, scriptFor } from "../src/main/planner/appleActions";
describe("planner AppleScript actions", () => {
  it("quotes every value and builds dates from numbers", () => {
    const r = scriptFor({ do: "calendar.add", title: 'Coffee "with" Sam', calendar: "Home", start: "2026-12-27 11:00", minutes: 30 }) as { lines: string[] };
    expect(r.lines).toContain("set hours of sd to 11");
    expect(r.lines.join("\n")).toContain(asStr('Coffee "with" Sam'));
    expect(r.lines).toContain("set ed to sd + 30 * minutes");
    expect(scriptFor({ do: "calendar.add", title: "x", start: "tomorrow 11am" })).toEqual({ error: 'start must be "YYYY-MM-DD HH:MM"' });
    expect(asStr('a"b\\c')).toBe('"a\\"b\\\\c"');
  });
  it("a script line runs in order and its output goes back to the model", async () => {
    const ran: string[][] = [];
    let seen = "";
    const t = deps(['script {"do":"calendar.find","title":"Dentist"}', 'done "Dentist is on 2026-12-28 at 15:00"']);
    t.d.script = async (lines) => { ran.push(lines); return { ok: true, out: "Dentist — Monday 28 December 2026 at 15:00:00 — Home — " }; };
    const s0 = t.d.stream;
    let i = 0;
    t.d.stream = async (turn, onDelta, sig) => { if (i++ === 1) seen = turn.text; return s0(turn, onDelta, sig); };
    const r = await runPlanner("When is my dentist appointment?", t.d);
    expect(ran.length).toBe(1);
    expect(seen).toContain("Dentist — Monday 28 December 2026 at 15:00:00");
    expect(r.status).toBe("done");
  });
});

import { homePath } from "../src/main/planner/appleActions";
describe("finder actions stay in the home folder", () => {
  it("paths", () => {
    expect(homePath("~/Documents/Reports", "/Users/a")).toBe("/Users/a/Documents/Reports");
    expect(homePath("~/../etc", "/Users/a")).toBeNull();
    expect(homePath("/etc/hosts", "/Users/a")).toBeNull();
    expect(scriptFor({ do: "finder.newFolder", in: "~/Documents", name: "Taxes" }, "/Users/a")).toMatchObject({ lines: expect.arrayContaining(['make new folder at (POSIX file "/Users/a/Documents" as alias) with properties {name:"Taxes"}']) });
    expect(scriptFor({ do: "finder.rename", path: "~/x", to: "a/b" }, "/Users/a")).toEqual({ error: "finder.rename needs a new name without /" });
  });
});

import { settle } from "../src/main/planner/loop";
describe("planner settle (act or wait)", () => {
  const el = (name: string, role = "AXButton") => ({ name, role, x: 0, y: 0, w: 1, h: 1 });
  const fake = (frames: { names: string[]; busy?: boolean }[]) => {
    let t = 0, i = 0;
    return {
      now: () => t,
      sleep: async (ms: number) => { t += ms; },
      d: { stopped: () => false, list: async () => { const f = frames[Math.min(i++, frames.length - 1)]!; t += 50; return { app: "A", pid: 1, window: "w", elements: [...f.names.map((n) => el(n)), ...(f.busy ? [el("", "AXProgressIndicator")] : [])] }; } },
    };
  };
  it("waits for the reaction, then for the screen to be still", async () => {
    const f = fake([{ names: ["a"] }, { names: ["a"] }, { names: ["a", "b"] }, { names: ["a", "b", "c"] }, { names: ["a", "b", "c"] }, { names: ["a", "b", "c"] }, { names: ["a", "b", "c"] }]);
    const before = "A|w|1|a";
    expect(await settle(f.d, before, f.sleep, f.now)).toBe("still");
    expect(f.now()).toBeGreaterThan(500);
  });
  it("keeps waiting while something loads, up to the bound", async () => {
    const f = fake([{ names: ["a"], busy: true }]);
    expect(await settle(f.d, null, f.sleep, f.now)).toBe("bound");
    expect(f.now()).toBeGreaterThanOrEqual(2500);
  });
});

import { costUsd } from "../src/main/planner/prices";
describe("planner cost", () => {
  it("terra: cached input at 5 %", () => {
    expect(costUsd("gpt-6.1-terra", { input: 5700, cached: 2700, output: 120 })).toBeCloseTo((3000 * 1 + 2700 * 0.05 + 120 * 5) / 1e6, 10);
    expect(costUsd("unknown-model", { input: 1, cached: 0, output: 1 })).toBeNull();
  });
});

describe("planner: a script's result is the evidence", () => {
  it("done after a script action ends in one turn (no extra look)", async () => {
    const t = deps(['script {"do":"finder.newFolder","in":"~/Documents","name":"Taxes"}\ndone "Made Taxes"']);
    t.d.script = async () => ({ ok: true, out: "made" });
    t.d.home = "/Users/a";
    const r = await runPlanner("Make a new folder called Taxes in Documents", t.d);
    expect(r).toMatchObject({ status: "done", turns: 1 });
  });
});

describe("planner menu commands", () => {
  it("runs a listed menu command; a risky one asks; an unknown one is refused", async () => {
    const t = deps(['menu "View > Show Path Bar"\ndone "shown"', 'done "shown"']);
    const l0 = t.d.list;
    t.d.list = async () => ({ ...(await l0())!, menus: [{ path: "View > Show Path Bar" }, { path: "File > Move to Trash" }] });
    await runPlanner("Show the path bar", t.d);
    expect(t.acts[0]).toEqual([{ menu: "View > Show Path Bar" }]);
    const t2 = deps(['menu "File > Move to Trash"']);
    const l2 = t2.d.list;
    t2.d.list = async () => ({ ...(await l2())!, menus: [{ path: "File > Move to Trash" }] });
    await runPlanner("trash it", t2.d);
    expect(t2.asked.length).toBe(1); // Move to Trash asks first
    expect(t2.acts).toEqual([]);
  });
});

describe("read-only actions", () => {
  it("file.tail stays in the home folder; notes.find quotes its text", () => {
    expect(scriptFor({ do: "file.tail", path: "~/Documents/report.txt", lines: 3 }, "/Users/a")).toEqual({ lines: ['return do shell script "tail -n 3 " & quoted form of "/Users/a/Documents/report.txt"'] });
    expect(scriptFor({ do: "file.tail", path: "/etc/passwd" }, "/Users/a")).toMatchObject({ error: expect.any(String) });
    expect((scriptFor({ do: "notes.find", text: 'te"a' }, "/Users/a") as { lines: string[] }).lines.join("\n")).toContain('plaintext contains "te\\"a"');
  });
  it("Notes actions skip Recently Deleted (old copies there would match first)", () => {
    for (const a of [{ do: "notes.find", text: "tea" }, { do: "notes.read", title: "Ideas" }, { do: "notes.rename", title: "Ideas", to: "Blog ideas" }, { do: "notes.append", title: "Busy", text: "done" }] as const) {
      const js = (scriptFor(a) as { lines: string[] }).lines.join("\n");
      expect(js).toContain('every folder whose name is not "Recently Deleted"');
      expect(js).not.toMatch(/\(every note whose/);
    }
  });
  it("screenshot.folder writes the screencapture location inside the home folder", () => {
    expect((scriptFor({ do: "screenshot.folder", path: "~/Documents" }, "/Users/a") as { lines: string[] }).lines[0]).toBe('set p to "/Users/a/Documents"');
    expect(scriptFor({ do: "screenshot.folder", path: "/tmp" }, "/Users/a")).toMatchObject({ error: expect.any(String) });
  });
  it("finder.copy duplicates into the folder, leaving the original", () => {
    const js = (scriptFor({ do: "finder.copy", path: "~/Documents/report.txt", to: "~/Desktop" }, "/Users/a") as { lines: string[] }).lines.join("\n");
    expect(js).toContain('duplicate (POSIX file "/Users/a/Documents/report.txt" as alias) to (POSIX file "/Users/a/Desktop" as alias)');
  });
  it("mail.reply drafts and saves a reply, never sends", () => {
    const js = (scriptFor({ do: "mail.reply", subject: "Lunch", text: "Friday works" }) as { lines: string[] }).lines.join("\n");
    expect(js).toContain("reply m with opening window");
    expect(js).toContain('set content of r to "Friday works"');
    expect(js).toContain("save r");
    expect(js).not.toMatch(/\bsend\b/);
    expect(scriptFor({ do: "mail.reply", subject: "Lunch" } as never)).toMatchObject({ error: expect.any(String) });
  });
});

describe("done check (checker.ts)", () => {
  const checker = (replies: string[]) => {
    const seen: string[] = [];
    let i = 0;
    const check: Stream = async (t, onDelta) => {
      seen.push(t.text);
      onDelta(replies[Math.min(i++, replies.length - 1)]!);
      return { usage: { input: 100, output: 5, cached: 0 }, firstMs: 5, ms: 10 };
    };
    return { check, seen, calls: () => i };
  };
  const taskList = () => {
    const items: string[] = [];
    return { list: () => items.map((title, i) => ({ id: i + 1, title, done: false })), add: (t: string) => items.push(t), done: () => true };
  };

  it("a claim with only a to-do entry behind it is sent back; the planner then does it", async () => {
    const c = checker(['{"done": false, "missing": "Call mum is not in the calendar"}', '{"done": true}']);
    const t = deps(['task add "Call mum tomorrow at 5 pm"\ndone "Added Call mum for tomorrow at 5 pm."', 'press #1\ndone "Added it"', 'done "Added Call mum to the calendar"'], { check: c.check, tasks: taskList() });
    const r = await runPlanner("And add Call mum tomorrow at 5 pm too", t.d);
    expect(c.seen[0]).toContain("task add");
    expect(c.seen[0]).toContain("Agent's claim: Added Call mum for tomorrow at 5 pm.");
    expect(r).toMatchObject({ status: "done", text: "Added Call mum to the calendar" });
    expect(c.calls()).toBe(2);
  });

  it("a pure answer (only done) is not checked", async () => {
    const c = checker(['{"done": false, "missing": "x"}']);
    const t = deps(['done "The note says 42"'], { check: c.check });
    const r = await runPlanner("What does the note say?", t.d);
    expect(c.calls()).toBe(0);
    expect(r).toMatchObject({ status: "done", text: "The note says 42" });
  });

  it("after two rejections the third done stands, marked as not confirmed", async () => {
    const c = checker(['{"done": false, "missing": "李四 is missing"}']);
    const t = deps(['press #1\ndone "Filled"', 'done "Filled"', 'done "Filled"', 'done "Filled"', 'done "Filled"'], { check: c.check });
    const r = await runPlanner("Fill A1..B3", t.d);
    expect(c.calls()).toBe(2);
    expect(r.status).toBe("done");
    expect(r.text).toContain("李四 is missing");
  });

  it("a long folder listing reaches the planner whole (the photos after 60 long names were cut at 600)", async () => {
    const seen: string[] = [];
    const turns = ['script {"do":"finder.list","path":"~/Downloads"}', 'done "listed"'];
    let i = 0;
    const stream: Stream = async (t, onDelta) => { seen.push(t.text); onDelta(turns[Math.min(i++, turns.length - 1)]!); return { usage: { input: 1, output: 1, cached: 0 }, firstMs: 1, ms: 1 }; };
    const names = Array.from({ length: 60 }, (_, k) => `聊天记录_20261223_101559_${k}.zip`);
    const out = `63 items: 63 files, 0 folders\n${names.join("\n")}\nphoto-1.jpg\nphoto-2.jpg\nphoto-3.png`;
    const t = deps([], { stream, script: async () => ({ ok: true, out }) });
    await runPlanner("Put all the photos from Downloads into a new folder called Photos on the Desktop", t.d);
    expect(out.length).toBeGreaterThan(600);
    expect(seen[1]).toContain("photo-3.png");
  });

  it("at the turn limit it looks once more: a confirmed check makes it done, not a hand-off", async () => {
    const c = checker(['{"done": true}']);
    const t = deps(["press #1"], { check: c.check });
    t.d.list = async () => ({ app: "Notes", pid: 42, window: `Notes ${t.acts.length}`, elements: ELS }); // settles quickly
    const r = await runPlanner("Move the three photos", t.d);
    expect(c.calls()).toBe(1);
    expect(c.seen[0]).toContain("ran out of turns or time");
    expect(r.status).toBe("done");
    expect(r.turns).toBe(12);
  }, 30000);

  it("at the limit a check that is not done keeps the limit (it goes on to Codex)", async () => {
    const c = checker(['{"done": false, "missing": "two photos are still in Downloads"}']);
    const t = deps(["press #1"], { check: c.check });
    t.d.list = async () => ({ app: "Notes", pid: 42, window: `Notes ${t.acts.length}`, elements: ELS });
    const r = await runPlanner("Move the three photos", t.d);
    expect(c.calls()).toBe(1);
    expect(r.status).toBe("limit");
  }, 30000);

  it("at the limit with nothing run, no check is made", async () => {
    const c = checker(['{"done": true}']);
    const t = deps(['say "still looking"'], { check: c.check });
    const r = await runPlanner("Wait for it", t.d);
    expect(c.calls()).toBe(0);
    expect(r.status).not.toBe("done");
  });

  it("no verdict (an error, or a reply that is no JSON) leaves the claim standing", async () => {
    const c = checker(["I think so"]);
    const t = deps(['press #1\ndone "made"', 'done "Made it"'], { check: c.check });
    const r = await runPlanner("Make it", t.d);
    expect(r).toMatchObject({ status: "done", text: "Made it" });
    expect(c.calls()).toBe(1);
  });
});

describe("excel.set", () => {
  it("fills cells by name; numbers stay numbers, = is a formula, quotes are escaped; a full cell is kept", () => {
    const r = scriptFor({ do: "excel.set", cells: { a1: "客户", B2: 300, B3: "120", B4: "=SUM(B2:B3)", C1: 'say "hi"' } }) as { lines: string[] };
    const s = r.lines.join("\n");
    expect(s).toContain('set c to range "A1" of sh\nif (formula of c as string) is "" then\nset value of c to "客户"');
    expect(s).toContain("set value of c to 300");
    expect(s).toContain("set value of c to 120");
    expect(s).toContain('set formula of c to "=SUM(B2:B3)"');
    expect(s).toContain('set value of c to "say \\"hi\\""');
  });
  it("replace:true overwrites without the empty check; bad refs and empty cells are refused", () => {
    const r = scriptFor({ do: "excel.set", cells: { A1: "x" }, replace: true }) as { lines: string[] };
    expect(r.lines.join("\n")).not.toContain("(formula of c as string) is");
    expect(scriptFor({ do: "excel.set", cells: { "A0": "x" } })).toEqual({ error: 'excel.set: "A0" is not a cell like A1' });
    expect(scriptFor({ do: "excel.set", cells: {} })).toEqual({ error: 'excel.set needs "cells": {"A1": "…"}' });
  });
});

describe("checkTiered: the decision model first, the check model when unclear", async () => {
  const { checkTiered, jevDecide } = await import("../src/main/planner/checker");
  const input = { task: "t", claim: "c", actions: ["press #1 → ok"], app: "Notes", window: "Notes", texts: [], image: null };
  const model = (reply: string) => {
    let calls = 0;
    const s: Stream = async (_t, onDelta) => { calls++; onDelta(reply); return { usage: null, firstMs: 1, ms: 1 }; };
    return { s, calls: () => calls };
  };
  it("clearly done: the model is not asked", async () => {
    const m = model('{"done": false, "missing": "x"}');
    const r = await checkTiered(input, m.s, async () => 0.9);
    expect(r).toMatchObject({ by: "decider", p: 0.9, verdict: { done: true } });
    expect(m.calls()).toBe(0);
  });
  it("decider says clearly not: the planner model's done still stands (it sees the screenshot); its missing is used when it agrees", async () => {
    const yes = await checkTiered(input, model('{"done": true}').s, async () => 0.1);
    expect(yes).toMatchObject({ by: "both", p: 0.1, verdict: { done: true } });
    const no = await checkTiered(input, model('{"done": false, "missing": "李四 missing"}').s, async () => 0.2);
    expect(no).toMatchObject({ by: "both", verdict: { done: false, missing: "李四 missing" } });
  });
  it("in between, or no decider answer: the model decides", async () => {
    expect((await checkTiered(input, model('{"done": true}').s, async () => 0.5)).verdict?.done).toBe(true);
    expect(await checkTiered(input, model('{"done": false, "missing": "y"}').s, async () => null)).toMatchObject({ by: "model", verdict: { done: false } });
  });
  it("jevDecide reads System One's noul and returns null on errors", async () => {
    const ok = jevDecide("k", { fetchImpl: (async () => new Response(JSON.stringify({ answers: { step_done: { type: "noul", noul: 0.8 } } }))) as typeof fetch });
    expect(await ok(input)).toBe(0.8);
    const bad = jevDecide("k", { fetchImpl: (async () => new Response("nope", { status: 500 })) as typeof fetch });
    expect(await bad(input)).toBeNull();
  });
});

describe("projectRootOf (a Skydive hand-off may write in the project of the file in front)", async () => {
  const { projectRootOf } = await import("../src/main/skydive/modelChoice");
  const has = (set: string[]) => (p: string) => set.includes(p);
  it("the folder with .git above the file, from a file:// URL or a path", () => {
    expect(projectRootOf("file:///Users/me/Projects/hello/src/main.py", "/Users/me", has(["/Users/me/Projects/hello/.git"]))).toBe("/Users/me/Projects/hello");
    expect(projectRootOf("file:///Users/me/Projects/my%20app/a.txt", "/Users/me", has([]))).toBe("/Users/me/Projects/my app");
  });
  it("never outside home, never home itself, nothing without a document", () => {
    expect(projectRootOf("/etc/hosts", "/Users/me", has([]))).toBeNull();
    expect(projectRootOf("/Users/me/a.txt", "/Users/me", has([]))).toBeNull();
    expect(projectRootOf("/Users/me/x/../../etc/a", "/Users/me", has([]))).toBeNull();
    expect(projectRootOf(undefined, "/Users/me", has([]))).toBeNull();
  });
});

describe("file.create / file.append", () => {
  it("refuse programs, hidden files and paths outside home", () => {
    expect(scriptFor({ do: "file.create", path: "~/bin/run.sh", text: "x" })).toEqual({ error: "file.create: not for programs, scripts or hidden files" });
    expect(scriptFor({ do: "file.append", path: "~/.zshrc", text: "x" })).toEqual({ error: "file.append: not for programs, scripts or hidden files" });
    expect(scriptFor({ do: "file.create", path: "/etc/x", text: "x" })).toEqual({ error: "paths must start with ~/ (inside the home folder, no ..)" });
  });
  it("create never overwrites; text with line breaks is one quoted shell word", () => {
    const s = (scriptFor({ do: "file.create", path: "~/p/u.py", text: "a\nb" }, "/Users/me") as { lines: string[] }).lines.join("\n");
    expect(s).toContain("test ! -e");
    expect(s).toContain('quoted form of ("a" & linefeed & "b")');
  });
});

describe("file.replace / file.removeLines (editor-009: typing into VS Code failed, round 6)", () => {
  it("texts go through the environment, never into the perl code; nothing matching is an error", () => {
    const r = scriptFor({ do: "file.replace", path: "~/p/main.py", find: "Hello", with: "Hi" }, "/Users/me") as { lines: string[] };
    const s = r.lines.join("\n");
    expect(s).toContain('"F=" & quoted form of ("Hello") & " W=" & quoted form of ("Hi")');
    expect(s).toContain("s/\\\\Q$ENV{F}\\\\E/$ENV{W}/g");
    expect(s).toContain('if n is "0" then error "no match in the file"');
  });
  it("needs its text; refuses scripts and hidden files", () => {
    expect(scriptFor({ do: "file.removeLines", path: "~/p/notes.md", contains: "" })).toEqual({ error: 'file.removeLines needs "contains"' });
    expect(scriptFor({ do: "file.replace", path: "~/.zshrc", find: "a" })).toEqual({ error: "file.replace: not for programs, scripts or hidden files" });
  });
});

describe("mail.find (mail-012: reading an email by clicking around ran out of turns, round 6)", () => {
  it("searches subject or sender in every mailbox, at most 5, read-only", () => {
    const s = (scriptFor({ do: "mail.find", text: "kickoff" }) as { lines: string[] }).lines.join("\n");
    expect(s).toContain('whose subject contains "kickoff" or sender contains "kickoff"');
    expect(s).toContain("if (count of out) < 5 then");
    expect(s).not.toMatch(/\b(delete|move|send|set flagged|set read)\b/);
  });
});

describe("script actions in the log (R22: what is written never goes to the log)", async () => {
  const { scriptForLog } = await import("../src/main/planner/loop");
  it("a read keeps what it looked for; a write keeps only its name", () => {
    expect(scriptForLog('script {"do":"mail.find","text":"Carol"}')).toBe("mail.find text=Carol");
    expect(scriptForLog('script {"do":"mail.reply","subject":"Lunch","text":"Friday works"}')).toBe("mail.reply");
    expect(scriptForLog('script {"do":"file.append","path":"~/notes.md","text":"secret line"}')).toBe("file.append");
    expect(scriptForLog("script not json")).toBe("(unreadable)");
  });
});

import { taskIsRisky } from "../src/main/planner/gate";

describe("a chat message (2027-01-01: Teams sent one with no question)", () => {
  const box = { role: "AXTextArea", name: "Type a message" } as never;
  it("Return in a message box asks", () => {
    expect(judge({ verb: "press", args: { keys: ["return"] }, raw: "", index: 0, source: null }, undefined, { focused: box, taskRisky: false }).kind).toBe("confirm");
  });
  it("Return in Mail's message body does not (a new line)", () => {
    expect(judge({ verb: "press", args: { keys: ["return"] }, raw: "", index: 0, source: null }, undefined, { focused: { role: "AXTextArea", name: "message body" } as never, taskRisky: false }).kind).toBe("allow");
  });
  it("Return in a search box does not", () => {
    expect(judge({ verb: "press", args: { keys: ["return"] }, raw: "", index: 0, source: null }, undefined, { focused: { role: "AXTextField", name: "Search" } as never, taskRisky: false }).kind).toBe("allow");
  });
  it("telling someone something is a sending task", () => {
    expect(taskIsRisky("在 Teams 上找 Alex Chen，跟对方说我今天会晚十分钟到")).toBe(true);
    expect(taskIsRisky("回一下对方刚发的消息，就说好的")).toBe(true);
    expect(taskIsRisky("tell Alex I'll be late")).toBe(true);
    expect(taskIsRisky("在笔记里搜一下讲绿萝的那篇文章，打开它")).toBe(false);
    expect(taskIsRisky("打开 OneDrive 文件夹")).toBe(false);
    // "tell me" asks for an answer, not a message (daily-copilot-001 asked before Copilot's query, 2027-01-02)
    expect(taskIsRisky("用 Copilot 网上查一下 Microsoft IQ 包括哪几个部分，告诉我")).toBe(false);
    expect(taskIsRisky("tell me what is on my calendar")).toBe(false);
  });
});

describe("an AI assistant's Send is a prompt, not a message (2027-01-02)", () => {
  const send = { role: "AXButton", name: "Send", describe: "Send" } as never;
  it("Claude's \"Send message\" too", () => {
    const m = { role: "AXButton", name: "Send message", describe: "Send message" } as never;
    expect(judge({ verb: "el_press", args: { target: "1" }, raw: "", index: 0, source: null }, m, { taskRisky: true, app: "Claude" }).kind).toBe("allow");
  });
  const j = (app: string) => judge({ verb: "el_press", args: { target: "1" }, raw: "", index: 0, source: null }, send, { taskRisky: true, app }).kind;
  it("Claude, Copilot, ChatGPT: no question", () => {
    for (const a of ["Claude", "Copilot", "ChatGPT"]) expect(j(a), a).toBe("allow");
  });
  it("Teams, Mail: still asked", () => {
    for (const a of ["Microsoft Teams", "Mail"]) expect(j(a), a).toBe("confirm");
  });
});

describe("waiting for another app does not use up the turns (2027-01-02)", () => {
  it("14 turns that only wait, then done: finished, not stopped at 12", async () => {
    const turns = [...Array(14).fill("wait 5000"), 'done "Claude made the deck"'];
    const t = deps(turns);
    const r = await runPlanner("让 Claude 做一个五页的 PPT", t.d);
    expect(r.status).toBe("done");
    expect(t.turns()).toBe(15);
  });
  it("turns that act still count: acting every turn stops at 12", async () => {
    const t = deps(["press #1"]);
    t.d.list = async () => ({ app: "Notes", pid: 42, window: `Notes ${t.acts.length}`, elements: ELS });
    const r = await runPlanner("do something long", t.d);
    expect(r.status).toBe("limit");
    expect(t.turns()).toBe(12);
  }, 30000);
});

describe("the model failing once is retried (2027-01-02)", () => {
  // A real (short) sleep: with an instant one the stream's rejection lost the race and was never seen.
  const shortSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.min(ms, 20)));
  it("response.failed, then done: done", async () => {
    let n = 0;
    const t = deps(['done "ok"']);
    t.d.sleep = shortSleep;
    const inner = t.d.stream;
    t.d.stream = async (req, onDelta, sig) => { if (n++ === 0) throw new Error('planner model: {"type":"response.failed"}'); return inner(req, onDelta, sig); };
    const r = await runPlanner("read the note", t.d);
    expect(r.status).toBe("done");
    expect(n).toBe(2); // the failed call, then the same turn again
  });
  it("a failure that is not the model's stays a failure", async () => {
    const t = deps(['done "ok"']);
    let calls = 0;
    t.d.sleep = shortSleep;
    t.d.stream = async () => { calls++; throw new Error("bad request: unsupported parameter temperature"); };
    const r = await runPlanner("read the note", t.d);
    expect(r.status).toBe("failed");
    expect(calls).toBe(1); // not retried
  });
});

describe("work across apps gets a larger budget (2027-01-02)", () => {
  it("with the strong budget, acting every turn goes past 12", async () => {
    const t = deps(["press #1"], { budget: { turns: 16, ms: 220_000 } });
    t.d.list = async () => ({ app: "Notes", pid: 42, window: `Notes ${t.acts.length}`, elements: ELS });
    const r = await runPlanner("gather in Copilot, then a deck in Claude", t.d);
    expect(r.status).toBe("limit");
    expect(t.turns()).toBe(16);
  }, 30000);
});

describe("Cmd+Shift+D sends only in Mail (2027-01-02)", () => {
  const j = (app: string) => judge({ verb: "press", args: { keys: ["cmd", "shift", "d"] }, raw: "", index: 0, source: null }, undefined, { taskRisky: false, app }).kind;
  it("Mail: asked", () => expect(j("Mail")).toBe("confirm"));
  it("Finder: the Desktop folder, no question", () => expect(j("Finder")).toBe("allow"));
});

