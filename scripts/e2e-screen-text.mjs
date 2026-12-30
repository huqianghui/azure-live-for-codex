// Rule 1 of docs/SPIKE-screen-reading.md in the installed app: the front window's text is in GPT-Live's context
// before it answers, so small numbers on a shared desktop are read exactly. Real Azure, test data only.
//   node scripts/e2e-screen-text.mjs [trials=4] [--off] [--image]
//   --off: the same run with rules 1 and 2 turned off, for comparison; --image: the invoice as a PNG (rule 2 zooms it)
// Each trial: a new invoice (random amounts, 18 px — misread from the video alone) in Safari in front; the app
// started fresh with SkyLive (the desktop shared); a spoken question (synthesized English as the microphone), then
// two typed ones. Scored from GPT-Live's words; the log shows the text was sent (screen.text) and no moderation.
// Everything it opens is closed, Safari quit if it started it, its Codex threads deleted.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { deleteTestThreadsOnExit } from "./lib/codex-threads.mjs";
import { sleep } from "./lib/fixture.mjs";
await deleteTestThreadsOnExit();

const APP = "/Applications/Azure Live for Codex.app";
const PORT = 9339;
const TRIALS = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 4);
const OFF = process.argv.includes("--off");
const IMAGE = process.argv.includes("--image");
const WORK = path.join(os.tmpdir(), `alc-screen-text-${process.pid}`);
const WAV = path.join(WORK, "mic.wav");
const logFile = path.join(os.homedir(), "Library/Logs/Azure Live for Codex/main.log");
mkdirSync(WORK, { recursive: true });
const awake = spawn("caffeinate", ["-dimsu"], { stdio: "ignore" });
process.on("exit", () => awake.kill());
const sh = (c, a, t = 60000) => execFileSync(c, a, { encoding: "utf8", timeout: t }).trim();
const osa = (...l) => { try { return sh("osascript", l.flatMap((x) => ["-e", x])); } catch (e) { return `ERR ${e.message.split("\n")[0]}`; } };

// ---- CDP (every step has a time limit) -------------------------------------------------------------------
const limit = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`CDP: no answer to ${what}`)), ms))]);
async function ev(expr) {
  const pages = await limit(fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()), 5000, "list");
  const ws = new WebSocket(pages.find((p) => p.type === "page" && !p.url.includes("#")).webSocketDebuggerUrl);
  await limit(new Promise((r) => ws.addEventListener("open", r, { once: true })), 5000, "open");
  try {
    const r = await limit(new Promise((res) => { ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) res(j.result); }); ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async()=>{ return (${expr}); })()`, awaitPromise: true, returnByValue: true } })); }), 20000, "evaluate");
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  } finally { ws.close(); }
}
const state = () => ev("window.azureLive.getState()");
async function waitFor(f, ms) { for (let t = 0; t < ms; t += 300) { const v = await f().catch(() => null); if (v) return v; await sleep(300); } return null; }
const logSince = (mark, name) => readFileSync(logFile).subarray(mark).toString("utf8").split("\n").filter((l) => l.includes(` ${name} `)).map((l) => JSON.parse(l.slice(l.indexOf("{"))));

// ---- numbers in GPT-Live's words ("3,845", "$3845", "three thousand eight hundred forty-five") --------------
const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function numbersIn(text) {
  const out = (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((s) => Number(s.replace(/,/g, "")));
  const words = text.toLowerCase().replace(/[^a-z\s-]/g, " ").replace(/-/g, " ").split(/\s+/);
  let cur = 0, total = 0, any = false;
  const flush = () => { if (any) out.push(total + cur); cur = 0; total = 0; any = false; };
  for (const w of words) {
    if (w in UNITS) { cur += UNITS[w]; any = true; }
    else if (w === "hundred" && any) cur *= 100;
    else if (w === "thousand" && any) { total += cur * 1000; cur = 0; }
    else if (w === "and" && any) continue;
    else flush();
  }
  flush();
  return out;
}

// ---- one invoice -----------------------------------------------------------------------------------------
const ITEMS = ["Monitor", "Keyboard", "Docking station", "Webcam", "On-site installation"];
function invoice() {
  const lines = ITEMS.slice(0, 4).map((name) => { const qty = 1 + Math.floor(Math.random() * 4); const unit = 100 + Math.floor(Math.random() * 1900); return { name, qty, unit, amount: qty * unit }; });
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const top = lines.reduce((a, l) => (l.amount > a.amount ? l : a));
  const $ = (n) => `$${n.toLocaleString("en-US")}`;
  const html = `<!doctype html><meta charset="utf-8"><title>Invoice INV-E2E</title><style>body{font:18px -apple-system,sans-serif;margin:40px;color:#18202a}td,th{padding:6px 12px;text-align:left}td.n,th.n{text-align:right}</style>
<h1 style="font-size:24px">Invoice INV-E2E</h1><table><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Amount</th></tr>
${lines.map((l) => `<tr><td>${l.name}</td><td class="n">${l.qty}</td><td class="n">${$(l.unit)}</td><td class="n">${$(l.amount)}</td></tr>`).join("\n")}
<tr><td><b>Total</b></td><td></td><td></td><td class="n"><b>${$(total)}</b></td></tr></table>`;
  return { lines, total, top, html };
}
/** The same invoice drawn into a PNG at 18 px (ImageMagick): a window with no text of its own. */
function invoicePng(inv, file) {
  const $ = (n) => `$${n.toLocaleString("en-US")}`;
  const args = ["-size", "760x330", "xc:white", "-font", "Helvetica", "-fill", "#18202a", "-pointsize", "24", "-annotate", "+30+44", "Invoice INV-IMG", "-pointsize", "18"];
  const cols = [30, 330, 420, 560];
  const row = (y, cells) => cells.forEach((c, i) => { if (c) args.push("-annotate", `+${cols[i]}+${y}`, c); });
  row(90, ["Item", "Qty", "Unit price", "Amount"]);
  inv.lines.forEach((l, i) => row(130 + i * 36, [l.name, String(l.qty), $(l.unit), $(l.amount)]));
  row(130 + inv.lines.length * 36 + 10, ["Total", "", "", $(inv.total)]);
  sh("magick", [...args, file]);
}
function speech(text, lead = 6) {
  const aiff = path.join(WORK, "s.aiff");
  sh("say", ["-v", "Samantha", "-o", aiff, text]);
  sh("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-t", String(lead), "-i", "anullsrc=r=24000:cl=mono", "-i", aiff, "-f", "lavfi", "-t", "30", "-i", "anullsrc=r=24000:cl=mono",
    "-filter_complex", "[1:a]aresample=24000,aformat=channel_layouts=mono[s];[0:a][s][2:a]concat=n=3:v=0:a=1", "-c:a", "pcm_s16le", WAV]);
}
/** GPT-Live's words after `n` transcript entries, once they stop changing. */
async function answerAfter(n, ms = 30000) {
  let last = "", same = 0;
  for (let t = 0; t < ms && same < 10; t += 300) {
    const a = (await state()).transcript.slice(n).filter((x) => x.role === "assistant").map((x) => x.text).join(" ");
    same = a && a === last ? same + 1 : 0; last = a; await sleep(300);
  }
  return last;
}

// ---- run -------------------------------------------------------------------------------------------------
const safariWas = osa('application "Safari" is running') === "true";
const site = spawn("python3", ["-I", "-m", "http.server", "8767", "--bind", "127.0.0.1", "--directory", WORK], { stdio: "ignore" });
const results = [];
let before = null;
try {
  for (let trial = 1; trial <= TRIALS; trial++) {
    const inv = invoice();
    writeFileSync(path.join(WORK, "invoice.html"), inv.html);
    if (IMAGE) invoicePng(inv, path.join(WORK, "invoice.png"));
    speech("What is the total on this invoice, and which item costs the most?");
    osa('quit app "Azure Live for Codex"');
    await sleep(3000);
    const page = IMAGE ? "invoice.png" : "invoice.html";
    const title = IMAGE ? /invoice\.png/ : /Invoice INV-E2E/;
    sh("open", ["-a", "Safari", `http://127.0.0.1:8767/${page}?t=${trial}`]);
    await waitFor(async () => title.test(osa('tell application "Safari" to get name of front window')), 15000);
    const mark = statSync(logFile).size;
    spawn("open", ["-n", APP, "--args", `--remote-debugging-port=${PORT}`, "--alc-lang=en", "--alc-demo", `--alc-e2e-audio=${WAV}`, ...(OFF ? ["--alc-no-screen-text"] : [])], { stdio: "ignore" });
    const st = await waitFor(async () => { const s = await state(); return s?.codex.status === "ready" && s; }, 40000);
    before ??= st.settings;
    await ev(`window.azureLive.saveSettings({ skydiveActMode: "background", skydiveRoute: "auto", skydiveDirectClick: true })`);
    osa('tell application "Safari" to activate');
    void ev("window.azureLive.skydive('start')").catch(() => undefined);
    await waitFor(async () => { const s = await state(); return s.skydive.active && s.live.status === "connected"; }, 45000);
    osa('tell application "Safari" to activate');
    // The spoken question starts 6 s into mic.wav; its answer:
    const n0 = 0;
    const spoken = await answerAfter(n0, 45000);
    const asked = [
      { kind: "voice", q: "total and top item", said: spoken, want: [inv.total, inv.top.amount] },
    ];
    for (const [q, want] of [[`What is the unit price of the ${inv.lines[1].name.toLowerCase()}?`, [inv.lines[1].unit]], [`What is the line amount for the ${inv.lines[2].name.toLowerCase()}?`, [inv.lines[2].amount]]]) {
      const n = (await state()).transcript.length;
      osa('tell application "Safari" to activate');
      await ev(`window.azureLive.submitText(${JSON.stringify(q)})`).catch(() => undefined);
      asked.push({ kind: "typed", q, said: await answerAfter(n), want });
    }
    const fed = logSince(mark, "screen.text");
    const errors = logSince(mark, "live.error").map((e) => e.code ?? e.type);
    for (const a of asked) {
      const got = numbersIn(a.said);
      const ok = a.want.every((w) => got.includes(w));
      // A wrong amount said along the way (heard before a correction): a number over 99 that is on no line.
      const wrongToo = got.some((g) => g > 99 && !a.want.includes(g) && g !== inv.total && !inv.lines.some((l) => [l.qty, l.unit, l.amount].includes(g)));
      results.push({ trial, kind: a.kind, ok, wrongToo });
      console.log(JSON.stringify({ trial, kind: a.kind, ok, wrongToo, want: a.want, got: got.slice(0, 8), said: a.said.slice(0, 220) }));
    }
    const zoom = logSince(mark, "screen.zoom").map((z) => `${z.app} ${z.presses} ${z.ok}`);
    console.log(JSON.stringify({ trial, screenText: fed.map((f) => ({ why: f.why, app: f.app, texts: f.texts, skip: f.skip, ms: f.ms })), zoom, errors }));
    const fullScreen = logSince(mark, "skydive.fullscreen").map((f) => `${f.app} ${f.on ? "on" : "off"}${f.error ? ` (${f.error})` : ""}`);
    await ev("window.azureLive.skydive('stop')").catch(() => undefined);
    await sleep(3500);
    // SkyLive put Safari full screen for the questions; stopped, it must be out of full screen again.
    const stillFull = osa('tell application "System Events" to get value of attribute "AXFullScreen" of front window of process "Safari"');
    results.push({ trial, kind: "restore", ok: stillFull === "false" });
    console.log(JSON.stringify({ trial, fullScreen, afterStopStillFullScreen: stillFull }));
  }
} finally {
  if (before) await ev(`window.azureLive.saveSettings(${JSON.stringify({ skydiveActMode: before.skydiveActMode ?? "background", skydiveRoute: before.skydiveRoute, skydiveDirectClick: before.skydiveDirectClick })})`).catch(() => undefined);
  await ev("window.azureLive.skydive('stop')").catch(() => undefined);
  osa('quit app "Azure Live for Codex"');
  osa('tell application "Safari" to close (every window whose name is "Invoice INV-E2E" or name contains "invoice.png")');
  if (!safariWas) osa('tell application "Safari" to quit');
  site.kill();
  rmSync(WORK, { recursive: true, force: true });
  const v = results.filter((r) => r.kind === "voice"), t = results.filter((r) => r.kind === "typed");
  const wrong = (xs) => xs.filter((r) => r.wrongToo).length;
  const back = results.filter((r) => r.kind === "restore");
  console.log(`window out of full screen after SkyLive stopped: ${back.filter((r) => r.ok).length}/${back.length}`);
  console.log(`${OFF ? "rules OFF" : "rules ON"}${IMAGE ? " (image)" : ""}: spoken ${v.filter((r) => r.ok).length}/${v.length} (a wrong amount heard too: ${wrong(v)}), typed ${t.filter((r) => r.ok).length}/${t.length} (wrong too: ${wrong(t)})`);
}
process.exit(0);
