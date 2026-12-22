// Which GPT-Live voices actually speak on the configured Azure deployment? Runs the 试听 preview per
// voice (muted) and passes only when audio arrives; each one bills the 15 s WebRTC minimum. Needs the app running
// with --remote-debugging-port=9333.   node scripts/check-voices.mjs
const PORT = 9333;
async function evaluate(expr) {
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket((pages.find((p) => p.type === "page" && !p.url.includes("#capsule")) ?? pages[0]).webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => (${expr}))()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
  const msg = await new Promise((r) => ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id === 1) r(j); }));
  ws.close();
  return msg.result.result.value;
}
const ids = process.argv.slice(2).length ? process.argv.slice(2) : await evaluate("(async () => { const m = await import('/src/shared/types.ts').catch(() => null); return null; })()") ?? null;
const voices = ids ?? ["marin","cedar","pearl","quartz","ripple","halo","vesper","willow","stone","gleam","meridian","bossa","tempo","beacon","delta","cinder","calandria","compas","hornero","luciernaga","destello","nuri","juni","flitz","brise","sillage","nira","harema","shida","noeul"];
const ok = [], bad = [];
for (const v of voices) {
  let r;
  for (let attempt = 0; attempt < 4; attempt++) {
    r = await evaluate(`window.__alcPreviewVoice(${JSON.stringify(v)}, { muted: true })`);
    if (/网络错误/.test(String(r?.error ?? ""))) { // transient: the main process could not reach Azure
      console.log("  network error, retrying in 10 s");
      await new Promise((res) => setTimeout(res, 10000));
      continue;
    }
    const wait = /(\d+) 秒后再试/.exec(String(r?.error ?? ""))?.[1];
    if (!wait) break;
    console.log(`  rate limited, waiting ${wait} s`);
    await new Promise((res) => setTimeout(res, (Number(wait) + 2) * 1000));
  }
  await new Promise((res) => setTimeout(res, 6500)); // stay under ~10 session starts per minute
  // Pass only when the decoded audio was audible for ≥0.5 s AND Live said words: the voice is usable, not just accepted.
  const pass = r?.ok && r.peakRms > 0.02 && r.audibleWindows >= 10 && r.spoken; // ≥0.5 s audible
  (pass ? ok : bad).push(pass ? `${v} ${r.firstSoundMs}ms` : `${v} (${r?.ok ? `rms=${r.peakRms} audible=${r.audibleWindows} spoken=${JSON.stringify(r.spoken ?? "")}` : String(r?.error ?? "").slice(0, 90)})`);
  console.log(pass ? "OK  " : "BAD ", v, r?.ok ? `sound=${r.firstSoundMs}ms rms=${r.peakRms} audible=${r.audibleWindows}x50ms bytes=${r.audioBytes} words=${r.firstAudioMs}ms spoken=${JSON.stringify(r.spoken)}` : String(r?.error ?? "").slice(0, 120));
}
console.log(`\naccepted ${ok.length}/${voices.length}: ${ok.join(", ")}`);
if (bad.length) console.log(`rejected: ${bad.join("; ")}`);
