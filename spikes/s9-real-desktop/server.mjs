// Spike S9: S8 on the real desktop. The page captures the whole screen, crops the macOS Calculator
// window into a fixed 1280×800 frame and streams it to GPT-Live. Clicks are real mouse events
// (`./click`, CGEvent); the Calculator's expression, result and button frames are read through
// System Events, which gives exact ground truth for every click.
// (@oai/sky was the first choice, but its native pipe would not start from this terminal.)
import { execFile, spawn } from "node:child_process";
import http from "node:http";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { parse } from "../../node_modules/smol-toml/dist/index.js";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const cfg = parse(readFileSync(path.join(os.homedir(), ".codex/config.toml"), "utf8"));
const baseUrl = cfg.model_providers?.azure?.base_url;
const key = process.env.AZURE_OPENAI_API_KEY;
if (!baseUrl || !key) throw new Error("missing base_url or AZURE_OPENAI_API_KEY");
const PORT = 8767;
const results = process.env.S9_RESULTS ?? path.join(here, "results.jsonl");
const body = (req) => new Promise((r) => { const ch = []; req.on("data", (c) => ch.push(c)); req.on("end", () => r(Buffer.concat(ch))); });
const KEYPAD = 'group 1 of group 1 of splitter group 1 of group 1 of window 1';
const osa = async (...lines) => (await run("osascript", lines.flatMap((l) => ["-e", l]))).stdout.trim();
const se = (cmd) => `tell application "System Events" to tell process "Calculator" to ${cmd}`;

async function layout() {
  const win = (await osa(se("get {position, size} of window 1"))).split(", ").map(Number);
  const ids = (await osa(se(`get value of attribute "AXIdentifier" of every button of ${KEYPAD}`))).split(", ");
  const pos = (await osa(se(`get position of every button of ${KEYPAD}`))).split(", ").map(Number);
  const size = (await osa(se(`get size of every button of ${KEYPAD}`))).split(", ").map(Number);
  const buttons = ids.map((id, i) => ({ id, x: pos[2 * i], y: pos[2 * i + 1], w: size[2 * i], h: size[2 * i + 1] }));
  return { window: { x: win[0], y: win[1], w: win[2], h: win[3] }, buttons };
}
async function display() {
  const a = await osa(se(`get value of static text 1 of scroll area 1 of group 1 of group 1 of splitter group 1 of group 1 of window 1`)).catch(() => "");
  const b = await osa(se(`get value of static text 1 of scroll area 2 of group 1 of group 1 of splitter group 1 of group 1 of window 1`)).catch(() => "");
  return { expression: a, result: b };
}

http.createServer(async (req, res) => {
  const json = (o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  try {
    if (req.method === "GET" && req.url === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(await readFile(path.join(here, "page.html"))); return; }
    if (req.method === "GET" && req.url?.startsWith("/wav/")) { res.writeHead(200, { "content-type": "audio/wav" }); res.end(await readFile(path.join(here, "wav", path.basename(req.url)))); return; }
    if (req.method === "GET" && req.url === "/layout") return json(await layout());
    if (req.method === "GET" && req.url === "/display") return json(await display());
    if (req.method === "POST" && req.url === "/activate") { await osa('tell application "Calculator" to activate'); return json({ ok: true }); }
    if (req.method === "POST" && req.url === "/clear") { await osa('tell application "Calculator" to activate', 'delay 0.2', 'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53'); return json(await display()); }
    if (req.method === "POST" && req.url === "/click") {
      const { x, y } = JSON.parse(await body(req));
      const t = Date.now();
      // Real action at the model's coordinate: AXPress on the element under that point (`./press`).
      // Synthetic mouse events (`./click`) were ignored by Calculator on this machine.
      const r = await run(path.join(here, "press"), [String(x), String(y)]).catch((e) => ({ stdout: String(e.stdout ?? e.message) }));
      return json({ ms: Date.now() - t, pressed: r.stdout.trim() });
    }
    if (req.method === "POST" && req.url === "/session") {
      const b = JSON.parse(await body(req));
      const up = await fetch(`${baseUrl.replace(/\/$/, "")}/live/sessions`, { method: "POST", headers: { "api-key": key, "content-type": "application/json" }, body: JSON.stringify({ session: b.session, transport: { type: "webrtc", sdp: b.sdp } }) });
      const text = await up.text();
      if (!up.ok) console.log(`[s9] session ${up.status}: ${text.slice(0, 400)}`);
      res.writeHead(up.status, { "content-type": "application/json" }); res.end(text); return;
    }
    if (req.method === "POST" && req.url === "/direct") {
      const b = JSON.parse(await body(req));
      const t = Date.now();
      const up = await fetch(`${baseUrl.replace(/\/$/, "")}/responses`, { method: "POST", headers: { "api-key": key, "content-type": "application/json" }, body: JSON.stringify({
        model: b.model, reasoning: { effort: b.effort }, instructions: b.instructions,
        input: [{ role: "user", content: [{ type: "input_text", text: b.text }, { type: "input_image", image_url: b.image }] }],
        tools: [b.tool], tool_choice: "required", store: false }) });
      const j = await up.json();
      const call = (j.output ?? []).find((o) => o.type === "function_call");
      console.log(`[direct] ${up.status} ${Date.now() - t}ms ${call ? call.arguments : JSON.stringify(j.error ?? j).slice(0, 300)}`);
      return json({ ms: Date.now() - t, arguments: call?.arguments ?? null });
    }
    if (req.method === "POST" && req.url === "/codex") {
      // Slow path: hand the spoken request to Codex (read-only, Terra) in the user's working folder.
      const { text } = JSON.parse(await body(req));
      const t = Date.now();
      const prompt = `用户在语音里说：“${text}”。工作目录是 /tmp/alc-s9。只读查找需要的信息，用一句中文回答，不要做别的。`;
      // stdin must be closed: `codex exec` waits for it when it is a pipe (hung for minutes otherwise)
      const r = await new Promise((resolve) => {
        const c = spawn("codex", ["exec", "--skip-git-repo-check", "-s", "read-only", "-m", "gpt-6.1-terra", "-c", "model_reasoning_effort=none", prompt], { cwd: "/tmp/alc-s9", stdio: ["ignore", "pipe", "pipe"] });
        let stdout = ""; c.stdout.on("data", (d) => (stdout += d));
        const kill = setTimeout(() => c.kill("SIGTERM"), 90_000);
        c.on("close", () => { clearTimeout(kill); resolve({ stdout }); });
      });
      const answer = r.stdout.trim().split("\n").filter(Boolean).at(-1) ?? "";
      console.log(`[codex] ${Date.now() - t}ms ${answer}`);
      return json({ ms: Date.now() - t, answer });
    }
    if (req.method === "POST" && req.url?.startsWith("/upload/")) { await writeFile(path.join(here, path.basename(req.url)), await body(req)); return json({ ok: true }); }
    if (req.method === "POST" && req.url === "/result") { const l = String(await body(req)).trim(); await appendFile(results, l + "\n"); res.end("ok"); return; }
    if (req.method === "POST" && req.url === "/log") { console.log(`[page] ${String(await body(req)).slice(0, 400)}`); res.end("ok"); return; }
    res.writeHead(404); res.end();
  } catch (e) { console.log("[s9] error", e.message); json({ error: e.message }, 500); }
}).listen(PORT, "127.0.0.1", () => console.log(`[s9] listening http://localhost:${PORT}`));
