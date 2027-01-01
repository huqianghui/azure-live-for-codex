// Typing into real apps through the helper (alc-input), the way SkyLive types — no model, no call, seconds each
// (owner, 2026-12-31: basic mouse and keyboard operations belong in the test set first; test efficiently, the apps
// the person uses, not only Apple's). Each target: open a made-up document or page, put the caret in the box, type
// with axact, read back what arrived. The input method stays as it is (Sogou Pinyin on the owner's Mac).
//   node scripts/e2e-typing.mjs [vscode chrome obsidian teams]   (default: these; textedit, mail only when named)
// Leaves the machine as it found it: only the windows it opened are closed, without saving; nothing of the person's.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HELPER = process.env.ALC_HELPER || path.join(ROOT, "build/native/alc-input");
const DIR = "/tmp/alc-typing";
const TEXTS = ["绿萝 每两周浇一次 watering 2x", "Hello, world (test) #1"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const osa = (...lines) => { try { return execFileSync("osascript", lines.flatMap((l) => ["-e", l]), { encoding: "utf8", timeout: 15000 }).trim(); } catch (e) { return `ERR ${String(e.stderr ?? e).slice(0, 120)}`; } };
// Anchored (other processes carry the path in PATH), and Apple's own apps are in /System/Applications: Mail was never
// found, so its pid was 0, the helper read whatever app was in front, and Mail just started failed now and then.
const appPath = (app) => `^(/System)?/Applications/${app}\\.app/Contents/MacOS/`;
const running = (app) => { try { execFileSync("pgrep", ["-f", appPath(app)]); return true; } catch { return false; } };
const pidOf = (app) => { for (let i = 0; i < 40; i++) { try { return Number(execFileSync("pgrep", ["-nf", appPath(app)], { encoding: "utf8" }).trim().split("\n")[0]); } catch {} execFileSync("sleep", ["0.25"]); } throw new Error(`${app} did not start`); };

// The helper, one JSON command per line.
const h = spawn(HELPER, [], { stdio: ["pipe", "pipe", "ignore"] });
let buf = ""; const waiting = [];
h.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); waiting.shift()?.(JSON.parse(l)); } });
const ask = (cmd) => new Promise((r) => { waiting.push(r); h.stdin.write(JSON.stringify(cmd) + "\n"); });
const list = (pid) => ask({ op: "axlist", pid, texts: true });
const act = (pid, steps) => ask({ op: "axact", pid, activate: true, steps });

mkdirSync(DIR, { recursive: true });
const results = [];
async function trial(target, fn) {
  for (const text of TEXTS) {
    const t0 = Date.now();
    let r; try { r = await fn(text); } catch (e) { r = { ok: false, got: String(e?.message ?? e).slice(0, 120) }; }
    results.push({ target, text, ms: Date.now() - t0, ...r });
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${target.padEnd(22)} ${JSON.stringify(text).padEnd(34)} ${r.typed ?? ""} ${r.ok ? "" : `got: ${JSON.stringify(r.got ?? "").slice(0, 80)}`}`);
  }
}

const targets = {
  // A native Cocoa text view (the control: the accessibility write works here).
  async textedit() {
    if (running("TextEdit")) return console.log("skip textedit: it is open (may hold unsaved work)");
    await trial("TextEdit (native)", async (text) => {
      const f = path.join(DIR, `te-${Date.now()}.txt`); writeFileSync(f, "");
      execFileSync("open", ["-a", "TextEdit", f]); const pid = pidOf("TextEdit"); await sleep(1500);
      await list(pid); const a = await act(pid, [{ type: text }]); await sleep(300);
      const got = osa('tell application "TextEdit" to get text of document 1');
      osa('tell application "TextEdit" to close every document saving no'); osa('tell application "TextEdit" to quit');
      return { ok: got.includes(text), got, typed: a.typed ?? (a.ok ? "" : a.error) };
    });
  },
  // An Electron code editor: saved, then the file read.
  async vscode() {
    const app = "Visual Studio Code - Insiders";
    const was = running(app);
    const f = path.join(DIR, `vs-${Date.now()}.md`); writeFileSync(f, "");
    execFileSync("open", ["-na", app, "--args", "-n", f]); const pid = pidOf(app); await sleep(was ? 3000 : 6000);
    // One window for both texts, the file emptied between them.
    for (let i = 0; i < 20; i++) { const l = await list(pid); if ((l.window ?? "").includes(path.basename(f))) break; await sleep(500); }
    await trial("VS Code (Electron)", async (text) => {
      await list(pid);
      await act(pid, [{ key: "a", mods: ["cmd"] }, { key: "delete", mods: [] }]);
      const a = await act(pid, [{ type: text }]); await sleep(300);
      await act(pid, [{ key: "s", mods: ["cmd"] }]); await sleep(800);
      const got = readFileSync(f, "utf8");
      return { ok: got === text, got, typed: a.typed ?? (a.ok ? "" : a.error) };
    });
    await list(pid); await act(pid, [{ key: "w", mods: ["cmd", "shift"] }]); // this window only
    if (!was) { await sleep(800); osa(`tell application "${app}" to quit`); }
  },
  // A web page in Chrome: an input and a textarea that copy what they get into the page title.
  async chrome() {
    // Served on loopback: Chrome does not open a file:// page for AppleScript.
    const server = spawn("python3", ["-I", "-m", "http.server", "18765", "--bind", "127.0.0.1", "--directory", DIR], { stdio: "ignore" });
    await sleep(800);
    const html = path.join(DIR, "type.html");
    writeFileSync(html, `<!doctype html><meta charset="utf-8"><title>alc-typing</title><input id="i" autofocus placeholder="search" oninput="document.title='T:'+this.value" style="font-size:20px;width:600px">`);
    await trial("Chrome (web input)", async (text) => {
      osa('tell application "Google Chrome"', "set w to make new window", `set URL of active tab of w to "http://127.0.0.1:18765/type.html"`, "activate", "end tell");
      await sleep(1800); const pid = pidOf("Google Chrome");
      const ours = `(first window whose URL of active tab contains "127.0.0.1:18765/type.html")`;
      await list(pid); await sleep(500); await list(pid);
      const a = await act(pid, [{ type: text }]); await sleep(400);
      const got = osa('tell application "Google Chrome"', `return title of active tab of ${ours}`, "end tell");
      osa('tell application "Google Chrome"', `close ${ours}`, "end tell");
      return { ok: got === `T:${text}`, got, typed: a.typed ?? (a.ok ? "" : a.error) };
    });
    server.kill();
  },
  // Teams' message box (its window is a Chromium helper app, Microsoft Teams WebView), in the chat already open:
  // type, read the box back, empty it. Never sent: no return key, the box is emptied before anything else. Only
  // when Teams is running (the person's own, signed in to the test tenant; owner, 2027-01-01).
  async teams() {
    if (!running("Microsoft Teams")) return console.log("skip teams: not running (sign in to the test tenant and open a chat)");
    const pid = pidOf("Microsoft Teams");
    const box = async () => ((await list(pid)).elements ?? []).find((e) => e.role === "AXTextArea" && /type a message|输入消息|键入消息/i.test(e.name));
    if (!(await box())) return console.log("skip teams: no message box (open a chat first)");
    await trial("Teams message box (WebView2)", async (text) => {
      const b = await box();
      const a = await act(pid, [{ press: b.name }, { type: text }]); await sleep(500);
      const got = ((await list(pid)).texts ?? []).map((t) => t.text).join("\n");
      await act(pid, [{ press: b.name }, { key: "a", mods: ["cmd"] }, { key: "delete", mods: [] }]); // emptied, not sent
      return { ok: got.includes(text), got: got.slice(0, 200), typed: a.typed ?? (a.ok ? "" : a.error) };
    });
  },
  // Mail's message body (a web view inside a native app).
  async mail() {
    const was = running("Mail");
    await trial("Mail body (web view)", async (text) => {
      const id = osa('tell application "Mail"', "set m to make new outgoing message", 'set subject of m to "alc typing test"', "set visible of m to true", "activate", "return (id of m) as text", "end tell");
      // A Mail just started takes ~9 s to make the message, and the list first reads the Inbox window: wait (up to
      // 20 s) until the new message's window is the one listed and its body is in it.
      const pid = pidOf("Mail"); let body = null;
      for (const t0 = Date.now(); !body && Date.now() - t0 < 20000; await sleep(800)) {
        const l = await list(pid);
        body = l.window === "alc typing test" ? (l.elements ?? []).find((e) => /message body|正文/i.test(e.name)) : null;
      }
      if (!body) return { ok: false, got: "the message body is not in the element list" };
      const steps = [{ press: body.name }, { type: text }];
      const a = await act(pid, steps); await sleep(500);
      const got = ((await list(pid)).texts ?? []).map((t) => t.text).join("\n"); // what the body shows (AppleScript reads only what a script set)
      // By subject, not id: after typing, the id no longer found the message, Mail asked "Save this message as a
      // draft?" and drafts were left behind (8 found and deleted, 2027-01-01).
      osa('tell application "Mail"', 'close (every outgoing message whose subject is "alc typing test") saving no', "end tell");
      return { ok: got.includes(text), got, typed: a.typed ?? (a.ok ? "" : a.error) };
    });
    // Nothing of the test is kept: any draft it left (the subject is the test's own) is deleted.
    await sleep(1000);
    osa('tell application "Mail"', 'delete (messages of drafts mailbox whose subject is "alc typing test")', "end tell");
    if (!was) { await sleep(500); osa('tell application "Mail" to quit'); }
  },
  // Obsidian's quick switcher and search, in the test vault only (dataset/env/own/obsidian-vault).
  async obsidian() {
    if (running("Obsidian")) return console.log("skip obsidian: it is open with the person's own vault");
    const env = { ...process.env, E2E: path.join(os.homedir(), "E2E"), ENV_DIR: path.join(ROOT, "dataset/env/own/obsidian-vault") };
    execFileSync("bash", [path.join(env.ENV_DIR, "setup.sh")], { env });
    try {
      execFileSync("open", ["-a", "Obsidian"]); const pid = pidOf("Obsidian"); await sleep(5000);
      await list(pid); await sleep(1500); await list(pid);
      const field = async () => { const l = await list(pid); return (l.texts ?? []).map((t) => t.text).join("\n"); };
      for (const [name, key] of [["Obsidian quick switcher", { key: "o", mods: ["cmd"] }], ["Obsidian search", { key: "f", mods: ["cmd", "shift"] }]]) {
        await trial(`${name} (Electron)`, async (text) => {
          await act(pid, [{ key: "escape", mods: [] }]); await sleep(300);
          await act(pid, [key]); await sleep(700); await list(pid);
          const a = await act(pid, [{ type: text }]); await sleep(500);
          const got = execFileSync(path.join(ROOT, ".scratch/axdump/axdump"), [String(pid), "80"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").find((l) => /AXTextField|AXSearchField/.test(l) && l.includes(text.slice(0, 4))) ?? (await field());
          await act(pid, [{ key: "a", mods: ["cmd"] }, { key: "delete", mods: [] }, { key: "escape", mods: [] }]);
          return { ok: got.includes(text), got, typed: a.typed ?? (a.ok ? "" : a.error) };
        });
      }
    } finally {
      execFileSync("bash", [path.join(env.ENV_DIR, "teardown.sh")], { env });
    }
  },
};

// By default the apps the person uses; Apple's own (textedit, mail) only when named (owner, 2027-01-01: "I don't
// want to see Apple's default apps any more").
const want = process.argv.slice(2).length ? process.argv.slice(2) : ["vscode", "chrome", "obsidian", "teams"];
console.log(`input method: ${(await ask({ op: "inputsource" })).id}`);
for (const t of want) await targets[t]?.();
const pass = results.filter((r) => r.ok).length;
console.log(`\n${pass}/${results.length} typed right`);
writeFileSync(path.join(ROOT, ".scratch", `typing-${process.env.ALC_HELPER ? "installed" : "new"}.json`), JSON.stringify(results, null, 1));
h.stdin.end(); rmSync(DIR, { recursive: true, force: true }); process.exit(0);
