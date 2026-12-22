// Save a PNG screenshot of the running app's window over CDP. Usage: node scripts/cdp-shot.mjs <port> <out.png>
import { writeFileSync } from "node:fs";
const [port = "9333", out = "shot.png"] = process.argv.slice(2);
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
ws.send(JSON.stringify({ id: 1, method: "Page.captureScreenshot", params: { format: "png" } }));
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id !== 1) return;
  writeFileSync(out, Buffer.from(msg.result.data, "base64"));
  console.log("wrote", out);
  ws.close();
  process.exit(0);
});
