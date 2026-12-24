import { describe, expect, it } from "vitest";
import { ActSession, actInstructions, realtimeUrl, type AxList } from "../src/main/skydive/realtimeAct";

const list: AxList = { app: "Calculator", pid: 1, window: "Calculator", focusedEditable: false, elements: [{ name: "7", role: "AXButton" }, { name: "Multiply", role: "AXButton" }] };

describe("realtimeUrl", () => {
  it("turns Codex's base_url into the realtime wss URL", () => {
    expect(realtimeUrl("https://example-resource.openai.azure.com/openai/v1/", "gpt-realtime-2.1")).toBe("wss://example-resource.openai.azure.com/openai/v1/realtime?model=gpt-realtime-2.1");
    expect(realtimeUrl("https://example-resource.openai.azure.com/openai/v1", "my deploy")).toContain("model=my%20deploy");
  });
});

describe("actInstructions (as measured in S11)", () => {
  const t = actInstructions(list);
  it("lists names in 「」 with the role in brackets", () => expect(t).toContain("「7」(Button) 「Multiply」(Button)"));
  it("asks to copy only the bracketed text and never do half", () => {
    expect(t).toContain("只填书名号「」里的文字");
    expect(t).toContain("不要只做一半");
    expect(t).toContain("即使能先打开对应的页面，也不要用 act，用 handoff");
  });
  it("names the app and window", () => expect(t).toContain("「Calculator」（当前窗口：Calculator）"));
});

/** A scripted WebSocket: replies to session.update and response.create like the Realtime API. */
function fakeWs(script: { updateError?: string; call?: { name: string; arguments: string } | null; never?: boolean }) {
  const sent: any[] = [];
  const ws: any = {
    readyState: 0,
    onopen: null, onmessage: null, onerror: null, onclose: null,
    send(d: string) {
      const m = JSON.parse(d);
      sent.push(m);
      const reply = (o: object) => setTimeout(() => ws.onmessage?.({ data: JSON.stringify(o) }), 1);
      if (m.type === "session.update") reply(script.updateError ? { type: "error", error: { message: script.updateError } } : { type: "session.updated" });
      if (m.type === "response.create" && !script.never) {
        if (script.call) reply({ type: "response.function_call_arguments.done", ...script.call });
        setTimeout(() => reply({ type: "response.done" }), 2);
      }
    },
    close() { ws.readyState = 3; },
  };
  setTimeout(() => { ws.readyState = 1; ws.onopen?.({}); }, 1);
  return { ws, sent };
}

describe("ActSession", () => {
  it("sends instructions + allowed tools, then the request, and returns the tool call", async () => {
    const { ws, sent } = fakeWs({ call: { name: "act", arguments: '{"steps":[{"press":"7"}]}' } });
    const s = new ActSession(ws, list, [{ type: "function", name: "act" }]);
    const r = await s.ask("按7");
    expect(r.call).toEqual({ name: "act", arguments: '{"steps":[{"press":"7"}]}' });
    expect(typeof r.ms).toBe("number");
    const upd = sent.find((m) => m.type === "session.update");
    expect(upd.session).toMatchObject({ output_modalities: ["text"], tool_choice: "required", tools: [{ name: "act" }] });
    expect(sent.find((m) => m.type === "conversation.item.create").item.content[0].text).toBe("按7");
    expect(ws.readyState).toBe(3); // closed afterwards
  });
  it("reports a rejected deployment instead of hanging", async () => {
    const { ws } = fakeWs({ updateError: "DeploymentNotFound" });
    const r = await new ActSession(ws, list, []).ask("x");
    expect(r).toMatchObject({ call: null, error: "DeploymentNotFound" });
  });
  it("gives up when the socket neither opens nor fails (no endless wait)", async () => {
    const ws: any = { readyState: 0, onopen: null, onmessage: null, onerror: null, onclose: null, send: () => undefined, close() { ws.readyState = 3; } };
    const r = await new ActSession(ws, list, [], undefined, 200).ask("x");
    expect(r).toMatchObject({ call: null, error: "连接 gpt-realtime 超时" });
  });
  it("gives up after the timeout when no call comes", async () => {
    const { ws } = fakeWs({ never: true });
    const r = await new ActSession(ws, list, []).ask("x", 300);
    expect(r.call).toBeNull();
    expect(r.error).toBeTruthy();
  });
});

import { checkDeployment } from "../src/main/skydive/realtimeAct";

describe("checkDeployment", () => {
  const ws = (reply: object | null) => {
    const w: any = { readyState: 0, onopen: null, onmessage: null, onerror: null, onclose: null, send: () => reply && setTimeout(() => w.onmessage?.({ data: JSON.stringify(reply) }), 1), close: () => { w.readyState = 3; } };
    setTimeout(() => { w.readyState = 1; w.onopen?.({}); }, 1);
    return w;
  };
  it("ok when the session updates", async () => expect((await checkDeployment(ws({ type: "session.updated" }))).ok).toBe(true));
  it("reports the service's error", async () => expect(await checkDeployment(ws({ type: "error", error: { message: "DeploymentNotFound" } }))).toMatchObject({ ok: false, error: "DeploymentNotFound" }));
  it("times out", async () => expect((await checkDeployment(ws(null), 200)).ok).toBe(false));
});
