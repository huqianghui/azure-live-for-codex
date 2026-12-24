// The alc-fixture test app and a persistent alc-input helper session, for tests that must not use the
// owner's own apps. The fixture starts without activating, in a small window behind other windows, and
// logs every event to a JSON-lines file (native/alc-fixture.swift).
import { spawn, execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { existsSync, readFileSync, rmSync } from "node:fs";
const require_fs = () => fs;
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const nativeDir = path.join(root, "build/native");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Build the helper and the fixture when missing or older than their source. */
export function buildNative() {
  for (const [src, out] of [["native/alc-input.swift", "alc-input"], ["native/alc-fixture.swift", "alc-fixture"]]) {
    const bin = path.join(nativeDir, out);
    const s = path.join(root, src);
    const stale = !existsSync(bin) || (existsSync(s) && (statMtime(s) > statMtime(bin)));
    if (stale) execFileSync("swiftc", ["-O", s, "-o", bin], { stdio: "inherit" });
  }
}
function statMtime(p) { return Number(execFileSync("stat", ["-f", "%m", p], { encoding: "utf8" }).trim()); }

/** The fixture wrapped in a throwaway .app bundle (for "open" through LaunchServices); removed by the caller. */
export function fixtureBundle() {
  const { mkdirSync, copyFileSync, writeFileSync } = require_fs();
  const app = path.join(os.tmpdir(), `ALC Fixture ${process.pid}.app`);
  mkdirSync(path.join(app, "Contents/MacOS"), { recursive: true });
  copyFileSync(path.join(nativeDir, "alc-fixture"), path.join(app, "Contents/MacOS/alc-fixture"));
  writeFileSync(path.join(app, "Contents/Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>alc-fixture</string>
<key>CFBundleIdentifier</key><string>com.example.alc-fixture-${process.pid}</string>
<key>CFBundleName</key><string>ALC Fixture</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>`);
  return app;
}

export class Helper {
  constructor(bin = path.join(nativeDir, "alc-input")) {
    this.child = spawn(bin, [], { stdio: ["pipe", "pipe", "inherit"] });
    this.queue = [];
    this.events = [];
    readline.createInterface({ input: this.child.stdout }).on("line", (l) => {
      const j = JSON.parse(l);
      if (j.event) return void this.events.push(j);
      this.queue.shift()?.(j);
    });
  }
  send(cmd, timeoutMs = 15000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve({ ok: false, error: "timeout" }), timeoutMs);
      this.queue.push((r) => { clearTimeout(t); resolve(r); });
      this.child.stdin.write(JSON.stringify(cmd) + "\n");
    });
  }
  /** No reply expected ("stopnow"). */
  post(cmd) { this.child.stdin.write(JSON.stringify(cmd) + "\n"); }
  close() { this.child.stdin.end(); this.child.kill(); }
}

export class Fixture {
  constructor() {
    this.file = path.join(os.tmpdir(), `alc-fixture-${process.pid}-${Date.now()}.jsonl`);
  }
  async start() {
    this.child = spawn(path.join(nativeDir, "alc-fixture"), [this.file, ...(this.args ?? [])], { stdio: "ignore" });
    for (let i = 0; i < 50; i++) {
      await sleep(100);
      const ready = this.events().find((e) => e.ev === "ready");
      if (ready) { this.pid = ready.pid; await sleep(300); return this; }
    }
    throw new Error("alc-fixture did not start");
  }
  events() {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  }
  /** Events after a mark, e.g. `const m = fx.mark(); ...; fx.since(m)`. */
  mark() { return this.events().length; }
  since(m) { return this.events().slice(m); }
  stop() {
    try { this.child?.kill("SIGTERM"); } catch { /* gone */ }
    rmSync(this.file, { force: true });
  }
}

/** A tiny assertion runner that prints one line per case and a total. */
export function runner(title) {
  const results = [];
  return {
    async test(name, fn) {
      const t0 = Date.now();
      try {
        await fn();
        results.push({ name, ok: true });
        console.log(`  ok   ${name} (${Date.now() - t0} ms)`);
      } catch (e) {
        results.push({ name, ok: false, error: String(e?.message ?? e) });
        console.log(`  FAIL ${name}: ${e?.message ?? e}`);
      }
    },
    done() {
      const ok = results.filter((r) => r.ok).length;
      console.log(`${title}: ${ok}/${results.length}`);
      return ok === results.length;
    },
  };
}

export function expect(cond, msg) { if (!cond) throw new Error(msg); }
