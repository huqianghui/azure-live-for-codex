// Executor tests against the alc-fixture test app: no Azure, no Electron app, none of the owner's apps.
// The fixture starts without activating, behind other windows; every case checks that the app the user
// was working in is still in front afterwards. `--drive` adds the one case that brings the fixture to
// the front (foreground mode) and gives the focus back.
//   node scripts/e2e-fixture.mjs [--drive]
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildNative, expect, Fixture, fixtureBundle, Helper, runner, sleep } from "./lib/fixture.mjs";

/** The frontmost app as the system sees it (the helper has no run loop, so ask LaunchServices). */
function front() {
  const asn = execFileSync("lsappinfo", ["front"], { encoding: "utf8" }).trim();
  const name = /"([^"]*)"/.exec(execFileSync("lsappinfo", ["info", "-only", "name", asn], { encoding: "utf8" }))?.[1] ?? "";
  return { asn, name };
}

const drive = process.argv.includes("--drive");
buildNative();
const h = new Helper();
const fx = new Fixture();
const r = runner("e2e-fixture");

const trusted = await h.send({ op: "trusted" });
if (!trusted.trusted) {
  console.log("alc-input has no Accessibility permission in this terminal: grant it, then rerun.");
  h.close();
  process.exit(2);
}

const front0 = front();
let list;
const relist = async () => (list = await h.send({ op: "axlist", pid: fx.pid }));
const act = (steps, extra = {}) => h.send({ op: "axact", steps, activate: false, ...extra });
const names = () => list.elements.map((e) => e.name);

try {
  await fx.start();
  await r.test("fixture starts without taking the front", async () => {
    const f = front();
    expect(f.asn === front0.asn, `front was ${front0.name}, now ${f.name}`);
    expect(!fx.events().some((e) => e.ev === "activated"), "fixture was activated");
  });

  await r.test("axlist by pid: names, positions, password field marked", async () => {
    await relist();
    expect(list.ok, list.error);
    for (const n of ["搜索框", "搜索", "发送", "删除", "确定", "移除确定", "密码"]) expect(names().includes(n), `missing ${n}: ${names()}`);
    const pw = list.elements.find((e) => e.name === "密码");
    expect(pw.secure === true, "password field not marked secure");
    const send = list.elements.find((e) => e.name === "发送");
    expect(send.w > 0 && send.h > 0, "no frame for 发送");
  });

  await r.test("background press: button pressed, fixture not activated, front unchanged", async () => {
    const m = fx.mark();
    const x = await act([{ press: "下一步" }]);
    expect(x.ok, x.error);
    await sleep(200);
    const ev = fx.since(m);
    expect(ev.some((e) => e.ev === "press" && e.name === "下一步"), JSON.stringify(ev));
    expect(!ev.some((e) => e.ev === "activated"), "activated");
    expect(front().asn === front0.asn, "front changed");
  });

  await r.test("type with replace: the field holds exactly the new text", async () => {
    await relist();
    const m = fx.mark();
    const x = await act([{ press: "搜索框" }, { type: "新内容", replace: true }]);
    expect(x.ok, x.error);
    await sleep(300);
    const last = fx.since(m).filter((e) => e.ev === "search").at(-1);
    expect(last?.value === "新内容", `value ${last?.value}`);
  });

  await r.test("type without replace appends", async () => {
    const m = fx.mark();
    const x = await act([{ press: "搜索框" }, { type: "abc" }]);
    expect(x.ok, x.error);
    await sleep(300);
    const last = fx.since(m).filter((e) => e.ev === "search").at(-1);
    expect(last?.value === "新内容abc", `value ${last?.value}`);
  });

  await r.test("return in background reaches the field (submit)", async () => {
    const m = fx.mark();
    const x = await act([{ press: "搜索框" }, { key: "return" }]);
    expect(x.ok, x.error);
    await sleep(300);
    expect(fx.since(m).some((e) => e.ev === "submit"), JSON.stringify(fx.since(m)));
  });

  await r.test("password field: typing is refused, nothing reaches it", async () => {
    await relist();
    const m = fx.mark();
    const x = await act([{ press: "密码" }, { type: "abc" }]);
    expect(!x.ok && x.refused === "secure", JSON.stringify(x));
    await sleep(300);
    expect(!fx.since(m).some((e) => e.ev === "password"), "password changed");
  });

  await r.test("stale element: removed after the list → refused", async () => {
    await relist();
    const x1 = await act([{ press: "移除确定" }]);
    expect(x1.ok, x1.error);
    const m = fx.mark();
    const x2 = await act([{ press: "确定" }]);
    expect(!x2.ok && x2.refused === "changed", JSON.stringify(x2));
    expect(!fx.since(m).some((e) => e.ev === "press"), "pressed something");
  });

  await r.test("scroll down through the scroll bar (no pointer)", async () => {
    await relist();
    const m = fx.mark();
    const x = await act([{ scroll: "down", amount: 0.3 }]);
    expect(x.ok, x.error);
    await sleep(300);
    const s = fx.since(m).filter((e) => e.ev === "scroll").at(-1);
    expect(s && s.y > 0, JSON.stringify(fx.since(m)));
  });

  await r.test("instant commands skip the change check (verify false): done in well under a second", async () => {
    const m = fx.mark();
    const t0 = Date.now();
    const x = await act([{ scroll: "down", amount: 0.1 }], { verify: false });
    const ms = Date.now() - t0;
    expect(x.ok && x.changed === undefined, JSON.stringify(x));
    expect(ms < 600, `${ms} ms`);
    await sleep(200);
    expect(fx.since(m).some((e) => e.ev === "scroll"), "did not scroll");
  });

  await r.test("key with modifiers goes to the fixture only", async () => {
    const m = fx.mark();
    const x = await act([{ key: "escape" }]);
    expect(x.ok, x.error);
    await sleep(300);
    expect(fx.since(m).some((e) => e.ev === "key" && e.code === 53), JSON.stringify(fx.since(m)));
    expect(front().asn === front0.asn, "front changed");
  });

  const many = (n) => Array.from({ length: n }, () => ({ press: "下一步" }));

  await r.test("stop during a running action: the remaining steps are not done", async () => {
    await relist();
    const m = fx.mark();
    const p = act(many(30));
    await sleep(250);
    h.post({ op: "stopnow" });
    const x = await p;
    expect(!x.ok && x.refused === "stopped", JSON.stringify(x));
    const n = fx.since(m).filter((e) => e.ev === "press").length;
    expect(n > 0 && n < 30 && n === x.done, `pressed ${n}, done ${x.done}`);
  });

  await r.test("background: the user's own pointer input does not stop the action", async () => {
    await h.send({ op: "watch" });
    const other = new Helper();
    const m = fx.mark();
    const p = act(many(10));
    await sleep(150);
    await other.send({ op: "nudge" });
    const x = await p;
    other.close();
    expect(x.ok, JSON.stringify(x));
    expect(fx.since(m).filter((e) => e.ev === "press").length === 10, "not all pressed");
  });

  await r.test("app names resolve in Chinese on an English system (read-only)", async () => {
    for (const [n, p] of [["计算器", "Calculator.app"], ["访达", "Finder.app"], ["系统设置", "System Settings.app"], ["Safari", "Safari.app"]]) {
      const f = await h.send({ op: "findapp", name: n });
      expect(f.ok && f.path.endsWith(p), `${n}: ${JSON.stringify(f)}`);
    }
    expect(!(await h.send({ op: "findapp", name: "不存在的应用" })).ok, "unknown name resolved");
  });

  await r.test("open in background: launched, not activated, front unchanged", async () => {
    const bundle = fixtureBundle();
    const events = path.join(os.tmpdir(), `alc-fixture-open-${process.pid}.jsonl`);
    let pid = 0;
    try {
      const o = await h.send({ op: "open", name: bundle, activate: false, args: [events] }, 15000);
      expect(o.ok, JSON.stringify(o));
      pid = o.pid;
      await sleep(1200);
      const { readFileSync } = await import("node:fs");
      const ev = readFileSync(events, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
      expect(ev.some((e) => e.ev === "ready"), "not started");
      expect(!ev.some((e) => e.ev === "activated"), "activated");
      expect(front().asn === front0.asn, "front changed");
    } finally {
      if (pid) await h.send({ op: "quit", pid });
      await sleep(300);
      rmSync(bundle, { recursive: true, force: true });
      rmSync(events, { force: true });
    }
  });

  if (drive) {
    await r.test("drive: the user's pointer input stops the action (took over)", async () => {
      await relist();
      const other = new Helper();
      const m = fx.mark();
      let finished = false;
      const p = act(many(30), { activate: true }).then((x) => ((finished = true), x));
      // Bringing the app forward takes ~1 s; input before the steps start does not count, so keep nudging.
      while (!finished) { await sleep(300); await other.send({ op: "nudge" }); }
      const x = await p;
      other.close();
      expect(!x.ok && x.refused === "user", JSON.stringify(x));
      expect(fx.since(m).filter((e) => e.ev === "press").length < 30, "all pressed");
    });

    await r.test("drive mode activates the fixture (then the focus goes back)", async () => {
      await relist();
      const m = fx.mark();
      const x = await act([{ press: "下一步" }], { activate: true });
      expect(x.ok, x.error);
      await sleep(300);
      // The takeover case may already have brought it forward: what counts is that it is in front now.
      expect(fx.events().some((e) => e.ev === "activated") && front().asn !== front0.asn, "fixture not in front");
    });
  }
} finally {
  fx.stop();
  h.close();
  if (drive) {
    // Give the focus back to the app that had it.
    try { execFileSync("osascript", ["-e", `tell application "${front0.name}" to activate`]); } catch { /* best effort */ }
  }
}
process.exit(r.done() ? 0 : 1);
