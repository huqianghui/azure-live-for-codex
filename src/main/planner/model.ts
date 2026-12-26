// The planner's model call: Azure OpenAI Responses API, streamed, with the screenshot. Each text delta is handed on
// as it arrives, so the loop can run a line the moment its newline comes (freefall's design).

export interface ModelTurn {
  system: string;
  text: string;
  /** JPEG, base64 (the target window). */
  image?: string | null;
}
export interface Usage { input: number; output: number; cached: number }
export type Stream = (turn: ModelTurn, onDelta: (d: string) => void, signal: AbortSignal) => Promise<{ usage: Usage | null; firstMs: number | null; ms: number }>;

export function azureStream(baseUrl: string, apiKey: string, model: () => string, maxOutput = 400): Stream {
  return async (turn, onDelta, outer) => {
    const t0 = Date.now();
    // Never wait on a stalled stream: 20 s to the first text, 45 s for the turn (a hung call froze the planner and,
    // behind it, every later request, 2026-12-26).
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    outer.addEventListener("abort", abort, { once: true });
    let firstSeen = false;
    const firstTimer = setTimeout(() => { if (!firstSeen) ctrl.abort(); }, 20_000);
    const turnTimer = setTimeout(abort, 45_000);
    const signal = ctrl.signal;
    try {
    const content: object[] = [{ type: "input_text", text: turn.text }];
    if (turn.image) content.push({ type: "input_image", image_url: `data:image/jpeg;base64,${turn.image}` });
    const r = await fetch(`${baseUrl.replace(/\/$/, "")}/responses`, {
      method: "POST",
      signal,
      headers: { "api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({ model: model(), stream: true, max_output_tokens: maxOutput, instructions: turn.system, input: [{ role: "user", content }] }),
    });
    if (!r.ok || !r.body) throw new Error(`planner model: HTTP ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`);
    const dec = new TextDecoder();
    let buf = "", first: number | null = null, usage: Usage | null = null;
    for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        let j: any;
        try { j = JSON.parse(line.slice(6)); } catch { continue; }
        if (j.type === "response.output_text.delta" && typeof j.delta === "string") { firstSeen = true; first ??= Date.now() - t0; onDelta(j.delta); }
        else if (j.type === "response.completed") {
          const u = j.response?.usage;
          if (u) usage = { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cached: u.input_tokens_details?.cached_tokens ?? 0 };
        } else if (j.type === "error" || j.type === "response.failed") throw new Error(`planner model: ${JSON.stringify(j.error ?? j.response?.error ?? j).slice(0, 200)}`);
      }
    }
    return { usage, firstMs: first, ms: Date.now() - t0 };
    } catch (e) {
      if (ctrl.signal.aborted && !outer.aborted) throw new Error(firstSeen ? "planner model: the turn took over 45 s" : "planner model: no answer within 20 s");
      throw e;
    } finally {
      clearTimeout(firstTimer); clearTimeout(turnTimer); outer.removeEventListener("abort", abort);
    }
  };
}
