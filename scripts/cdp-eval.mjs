// Evaluate an expression in the running app's renderer over the Chrome DevTools Protocol.
// Usage: node spikes/cdp-eval.mjs <port> "<js expression returning a promise or value>"
const [port = "9333", expr = "document.title"] = process.argv.slice(2);
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = (pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]);
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id !== 1) return;
  const r = msg.result;
  console.log(r.exceptionDetails ? `EXCEPTION ${JSON.stringify(r.exceptionDetails).slice(0, 800)}` : JSON.stringify(r.result.value, null, 1));
  ws.close();
  process.exit(0);
});
