import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { JsonRpcConnection } from "../src/main/codex/jsonRpc";
import { liveSessionsUrl, mergeEnv, parseCodexConfig, parseEnvDump } from "../src/main/environment";
import { autoEffort, clampEffort, shortCommand, toSpoken } from "../src/main/bridge/text";
import { buildSessionConfig, createLiveSession } from "../src/main/live/liveSession";

describe("liveSessionsUrl", () => {
  it("appends /live/sessions once to a base URL that already ends in /openai/v1", () => {
    expect(liveSessionsUrl("https://res.openai.azure.com/openai/v1")).toBe("https://res.openai.azure.com/openai/v1/live/sessions");
    expect(liveSessionsUrl("https://res.openai.azure.com/openai/v1/")).toBe("https://res.openai.azure.com/openai/v1/live/sessions");
  });
  it("adds /openai/v1 when given a bare resource URL", () => {
    expect(liveSessionsUrl("https://res.openai.azure.com")).toBe("https://res.openai.azure.com/openai/v1/live/sessions");
  });
});

describe("codex config", () => {
  it("reads model, provider, effort and provider base_url/env_key", () => {
    const c = parseCodexConfig(`model = "gpt-6.3-astra"\nmodel_provider = "azure"\nmodel_reasoning_effort = "ultra"\n[model_providers.azure]\nbase_url = "https://x.openai.azure.com/openai/v1"\nenv_key = "AZURE_OPENAI_API_KEY"\nwire_api = "responses"\n`);
    expect(c).toMatchObject({ model: "gpt-6.3-astra", provider: "azure", effort: "ultra", baseUrl: "https://x.openai.azure.com/openai/v1", envKey: "AZURE_OPENAI_API_KEY" });
  });
});

describe("login shell env", () => {
  it("parses the NUL-separated dump after the marker and ignores rc noise", () => {
    const out = "welcome banner\n__AZURE_LIVE_ENV_START__PATH=/a:/b\0FOO=bar=baz\0EMPTY=\0";
    expect(parseEnvDump(out)).toEqual({ PATH: "/a:/b", FOO: "bar=baz", EMPTY: "" });
  });
  it("keeps current values and unions PATH", () => {
    const m = mergeEnv({ PATH: "/usr/bin", X: "1" }, { PATH: "/opt/homebrew/bin:/usr/bin", X: "2", KEY: "k" });
    expect(m.X).toBe("1");
    expect(m.KEY).toBe("k");
    expect(m.PATH!.split(":").slice(0, 2)).toEqual(["/usr/bin", "/opt/homebrew/bin"]);
  });
});

describe("effort selection", () => {
  const astra = ["low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
  it("clamps to supported values", () => {
    expect(clampEffort("ultra", ["low", "medium", "high"])).toBe("high");
    expect(clampEffort("minimal", ["low", "medium"])).toBe("low");
    expect(clampEffort("medium", astra)).toBe("medium");
  });
  it("routes by request", () => {
    expect(autoEffort("帮我看看 API 版本", astra)).toBe("low");
    expect(autoEffort("为什么连接失败，排查一下", astra)).toBe("medium");
    expect(autoEffort("重构这个模块", astra)).toBe("high");
    expect(autoEffort("这个复杂，用最高推理强度分析架构", astra)).toBe("ultra");
  });
});

describe("text helpers", () => {
  it("removes code blocks and markdown for speech", () => {
    expect(toSpoken("**结论**：版本过时\n```js\nconst a = 1\n```")).toBe("结论：版本过时\n（代码片段见应用界面）");
  });
  it("shortens shell wrappers", () => {
    expect(shortCommand("/bin/zsh -lc 'ls -la'")).toBe("ls -la");
  });
});

describe("JsonRpcConnection", () => {
  it("matches responses, surfaces notifications and server requests", async () => {
    const toClient = new PassThrough();
    const toServer = new PassThrough();
    const rpc = new JsonRpcConnection(toClient, toServer);
    const written: any[] = [];
    toServer.on("data", (d) => written.push(...String(d).trim().split("\n").map((l) => JSON.parse(l))));
    const notes: any[] = [];
    const reqs: any[] = [];
    rpc.on("notification", (m, p) => notes.push([m, p]));
    rpc.on("request", (r) => reqs.push(r));
    const p = rpc.request("model/list", {});
    await new Promise((r) => setImmediate(r));
    expect(written[0]).toEqual({ id: 1, method: "model/list", params: {} });
    toClient.write(JSON.stringify({ method: "turn/started", params: { a: 1 } }) + "\n");
    toClient.write(JSON.stringify({ id: 7, method: "item/commandExecution/requestApproval", params: { c: 1 } }) + "\n");
    toClient.write(JSON.stringify({ id: 1, result: { data: [] } }) + "\n");
    await expect(p).resolves.toEqual({ data: [] });
    expect(notes).toEqual([["turn/started", { a: 1 }]]);
    expect(reqs[0]).toMatchObject({ id: 7, method: "item/commandExecution/requestApproval" });
  });
  it("rejects with the RPC error and on close", async () => {
    const toClient = new PassThrough();
    const rpc = new JsonRpcConnection(toClient, new PassThrough());
    const p = rpc.request("turn/steer", {});
    toClient.write(JSON.stringify({ id: 1, error: { code: -1, message: "expectedTurnId mismatch" } }) + "\n");
    await expect(p).rejects.toThrow("expectedTurnId mismatch");
    const q = rpc.request("x");
    rpc.close(new Error("gone"));
    await expect(q).rejects.toThrow("gone");
  });
});

describe("createLiveSession", () => {
  const session = buildSessionConfig("gpt-live-1.2", "marin");
  it("posts session + transport and keeps the key in a header", async () => {
    let seen: any;
    const fetchFn = (async (url: string, init: any) => {
      seen = { url, init };
      return new Response(JSON.stringify({ session: { id: "live_1" }, transport: { type: "webrtc", sdp: "v=0\nm=audio\nm=video\n" } }), { status: 201 });
    }) as unknown as typeof fetch;
    const r = await createLiveSession({ url: "https://x/openai/v1/live/sessions", apiKey: "SECRET", sdp: "offer", session, withVideo: true, fetchFn });
    expect(r).toMatchObject({ ok: true, sessionId: "live_1" });
    expect(seen.init.headers["api-key"]).toBe("SECRET");
    const body = JSON.parse(seen.init.body);
    expect(body.transport).toEqual({ type: "webrtc", sdp: "offer" });
    expect(body.session.delegation).toEqual({ type: "client", acknowledgement_delay_ms: 800 });
    expect(JSON.stringify(r)).not.toContain("SECRET");
  });
  it("flags a missing video section so the UI can offer voice-only", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ session: { id: "live_1" }, transport: { sdp: "v=0\nm=audio\n" } }), { status: 201 })) as unknown as typeof fetch;
    const r = await createLiveSession({ url: "https://x", apiKey: "k", sdp: "o", session, withVideo: true, fetchFn });
    expect(r).toMatchObject({ ok: false, videoRelated: true });
  });
  it("returns the service error message", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ error: { message: "DeploymentNotFound" } }), { status: 404 })) as unknown as typeof fetch;
    const r = await createLiveSession({ url: "https://x", apiKey: "k", sdp: "o", session, withVideo: false, fetchFn });
    expect(r.error).toContain("DeploymentNotFound");
  });
  it("turns an Azure 429 into a wait time", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ error: { message: "Your requests ... exceeded the call rate limit ... Please retry after 48 seconds." } }), { status: 429 })) as unknown as typeof fetch;
    const r = await createLiveSession({ url: "https://x", apiKey: "k", sdp: "o", session, withVideo: false, fetchFn });
    expect(r).toMatchObject({ ok: false, status: 429, retryAfterSec: 48 });
    expect(r.error).toContain("48 秒后再试");
  });
  it("explains an unknown deployment and a bad key", async () => {
    const mk = (status: number, message: string) => (async () => new Response(JSON.stringify({ error: { message } }), { status })) as unknown as typeof fetch;
    const bad = await createLiveSession({ url: "https://x", apiKey: "k", sdp: "o", session: buildSessionConfig("gpt-live-nope", "marin"), withVideo: false, fetchFn: mk(400, "The request body must contain at least a primary valid deployment.") });
    expect(bad.error).toContain("找不到部署“gpt-live-nope”");
    const denied = await createLiveSession({ url: "https://x", apiKey: "k", sdp: "o", session, withVideo: false, fetchFn: mk(401, "Access denied") });
    expect(denied.error).toContain("拒绝了这个密钥");
  });
});

import { sessionEndText } from "../src/main/bridge/text";
describe("session end line in plain words", () => {
  it("known reasons, and the code for others", () => {
    expect(sessionEndText("close_requested")).toBe("通话已结束");
    expect(sessionEndText("expired")).toContain("自动结束");
    expect(sessionEndText("weird_reason")).toBe("通话已结束（原因：weird_reason）");
  });
});
