// Spike S8: can GPT-Live drive actions directly (without a Codex turn)? Trusted local server that
// exchanges the page's SDP offer for an Azure GPT-Live answer and writes trial results to disk.
// Key from AZURE_OPENAI_API_KEY, base URL from ~/.codex/config.toml. Never logs the key.
import http from "node:http";
import { appendFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const toml = await readFile(path.join(os.homedir(), ".codex/config.toml"), "utf8");
const section = toml.split(/^\[model_providers\.azure\]\s*$/m)[1]?.split(/^\[/m)[0] ?? "";
const baseUrl = /^base_url\s*=\s*"([^"]+)"/m.exec(section)?.[1];
const key = process.env.AZURE_OPENAI_API_KEY;
if (!baseUrl || !key) throw new Error("missing base_url or AZURE_OPENAI_API_KEY");
const PORT = 8766;
const results = process.env.S8_RESULTS ?? path.join(here, "results.jsonl");
const body = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });

http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(await readFile(path.join(here, "page.html")));
      return;
    }
    if (req.method === "GET" && req.url?.startsWith("/wav/")) {
      res.writeHead(200, { "content-type": "audio/wav" });
      res.end(await readFile(path.join(here, "wav", path.basename(req.url))));
      return;
    }
    if (req.method === "POST" && req.url === "/session") {
      const b = JSON.parse(await body(req));
      const t = Date.now();
      const up = await fetch(`${baseUrl.replace(/\/$/, "")}/live/sessions`, {
        method: "POST",
        headers: { "api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ session: b.session, transport: { type: "webrtc", sdp: b.sdp } }),
      });
      const text = await up.text();
      console.log(`[s8] POST /live/sessions -> ${up.status} in ${Date.now() - t}ms`);
      if (!up.ok) console.log(`[s8] error body: ${text.slice(0, 800)}`);
      res.writeHead(up.status, { "content-type": "application/json" });
      res.end(text);
      return;
    }
    if (req.method === "POST" && req.url === "/result") {
      const line = await body(req);
      await appendFile(results, line.trim() + "\n");
      console.log(`[result] ${line.slice(0, 300)}`);
      res.end("ok");
      return;
    }
    if (req.method === "POST" && req.url === "/log") {
      console.log(`[page] ${(await body(req)).slice(0, 500)}`);
      res.end("ok");
      return;
    }
    res.writeHead(404); res.end();
  } catch (e) {
    console.log("[s8] server error", e.message);
    res.writeHead(500); res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, "127.0.0.1", () => console.log(`[s8] listening http://localhost:${PORT}`));
