// Spike S1: trusted local server that exchanges a browser SDP offer for an Azure GPT-Live answer.
// Reads the Azure base URL from ~/.codex/config.toml ([model_providers.azure].base_url) and the key
// from AZURE_OPENAI_API_KEY. Never logs or returns the key.
import http from "node:http";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const toml = await readFile(path.join(os.homedir(), ".codex/config.toml"), "utf8");
const section = toml.split(/^\[model_providers\.azure\]\s*$/m)[1]?.split(/^\[/m)[0] ?? "";
const baseUrl = /^base_url\s*=\s*"([^"]+)"/m.exec(section)?.[1];
const key = process.env.AZURE_OPENAI_API_KEY;
if (!baseUrl || !key) throw new Error("missing base_url or AZURE_OPENAI_API_KEY");
const PORT = 8765;
const auth = process.env.LIVE_AUTH_STYLE === "bearer" ? { Authorization: `Bearer ${key}` } : { "api-key": key };

http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(await readFile(path.join(here, "s1-live-page.html")));
      return;
    }
    if (req.method === "GET" && req.url?.startsWith("/fixtures/")) {
      res.writeHead(200, { "content-type": "audio/wav" });
      res.end(await readFile(path.join(here, "fixtures", path.basename(req.url))));
      return;
    }
    if (req.method === "POST" && req.url?.startsWith("/session")) {
      const body = JSON.parse(await new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); }));
      const t = Date.now();
      const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/live/sessions`, {
        method: "POST",
        headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify({ session: body.session, transport: { type: "webrtc", sdp: body.sdp } }),
      });
      const text = await upstream.text();
      console.log(`[s1] POST /live/sessions -> ${upstream.status} in ${Date.now() - t}ms model=${body.session?.model}`);
      if (!upstream.ok) console.log(`[s1] error body: ${text.slice(0, 800)}`);
      res.writeHead(upstream.status, { "content-type": "application/json" });
      res.end(text);
      return;
    }
    if (req.method === "POST" && req.url === "/log") {
      let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { console.log(`[page] ${b.slice(0, 600)}`); res.end("ok"); });
      return;
    }
    res.writeHead(404); res.end();
  } catch (e) {
    console.log("[s1] server error", e.message);
    res.writeHead(500); res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, "127.0.0.1", () => console.log(`[s1] listening http://localhost:${PORT} (endpoint host: ${new URL(baseUrl).host})`));
