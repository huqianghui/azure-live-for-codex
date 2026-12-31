import { describe, expect, it } from "vitest";
import { deciderAnswers, deciderFrom, deciderRequest, deciderSeesImages, type DeciderCfg } from "../src/main/skydive/decider";

const q = { route: { type: "choice" as const, instructions: "Who?", criteria: { answer: "talk", planner: "steps" } }, done: { type: "noul" as const, instructions: "Done?" } };
const ts: DeciderCfg = { provider: "typesafe", baseUrl: "https://api.typesafe.ai/v1/", model: "jev-latest", apiKey: "k1" };
const az: DeciderCfg = { provider: "azure-decision", baseUrl: "https://res.services.ai.azure.com/providers/microsoft/v1", model: "Decision-1.1", apiKey: "k2" };
const oa: DeciderCfg = { provider: "azure-openai", baseUrl: "https://res.openai.azure.com/openai/v1", model: "gpt-6-luna", apiKey: "k3" };

describe("decider: three providers, one way to ask (2026-12-31)", () => {
  it("TypeSafe: System One with a Bearer key, no image even when given", () => {
    const r = deciderRequest(ts, "Request: x", q, "JPEG");
    expect(r.url).toBe("https://api.typesafe.ai/v1/systemone");
    expect(r.headers.Authorization).toBe("Bearer k1");
    const b = JSON.parse(r.body);
    expect(b).toMatchObject({ model: "jev-latest", state: { text: "Request: x" }, questions: q });
    expect(b.assets).toBeUndefined();
  });
  it("Microsoft-Decision: the same request with api-key, the screenshot as an asset referenced in the state", () => {
    const r = deciderRequest(az, "Task: y", q, "JPEG");
    expect(r.url).toBe("https://res.services.ai.azure.com/providers/microsoft/v1/systemone");
    expect(r.headers["api-key"]).toBe("k2");
    const b = JSON.parse(r.body);
    expect(b.model).toBe("Decision-1.1");
    expect(b.state.text).toContain("image:shot.jpg");
    expect(b.assets["shot.jpg"]).toEqual({ type: "image", format: "jpeg", data_base64: "JPEG" });
    expect(deciderAnswers(az, { answers: { route: { choice: "planner", confidence: 0.9 }, done: { noul: 0.8 } } })).toEqual({ route: { choice: "planner", confidence: 0.9 }, done: { noul: 0.8 } });
  });
  it("Azure OpenAI Decisions: input + a list of predicate / choice questions; answers from a list; a refusal is no answer", () => {
    const r = deciderRequest(oa, "Task: z", q, "JPEG");
    expect(r.url).toBe("https://res.openai.azure.com/openai/v1/decisions");
    const b = JSON.parse(r.body);
    expect(b.questions).toEqual([
      { type: "choice", name: "route", instructions: "Who?", choices: [{ value: "answer", description: "talk" }, { value: "planner", description: "steps" }] },
      { type: "predicate", name: "done", instructions: "Done?" },
    ]);
    expect(b.input[0].content[1]).toEqual({ type: "input_image", image_url: "data:image/jpeg;base64,JPEG" });
    expect(JSON.parse(deciderRequest(oa, "Task: z", q).body).input).toBe("Task: z");
    expect(deciderAnswers(oa, { answers: [{ type: "choice", name: "route", choice: "answer", confidence: 0.7 }, { type: "predicate", name: "done", probability: 0.2 }, { type: "refusal", name: "x" }] }))
      .toEqual({ route: { choice: "answer", confidence: 0.7 }, done: { noul: 0.2 } });
  });
  it("from the settings: the provider's default key variable and model; a Jev model or URL left over is not sent to Azure; no key, no decider", () => {
    const base = { skydiveDeciderModel: "jev-latest", skydiveDeciderBaseUrl: "https://api.typesafe.ai/v1" };
    expect(deciderFrom(base, { TYPESAFE_API_KEY: "t" })).toMatchObject({ provider: "typesafe", model: "jev-latest", apiKey: "t" });
    expect(deciderFrom({ ...base, skydiveDeciderProvider: "azure-decision" }, { AZURE_DECISION_API_KEY: "a" })).toBeNull(); // no Azure URL yet
    expect(deciderFrom({ skydiveDeciderProvider: "azure-decision", skydiveDeciderModel: "jev-latest", skydiveDeciderBaseUrl: "https://r.services.ai.azure.com/providers/microsoft/v1", skydiveDeciderKeyEnv: "MY_KEY" }, { MY_KEY: "m" }))
      .toMatchObject({ provider: "azure-decision", model: "Decision-1.1", apiKey: "m" });
    expect(deciderFrom({ ...base }, {})).toBeNull();
  });
  it("Microsoft-Decision is the default; until its address and key are set, Jev answers if its key is there (2026-12-31)", () => {
    const fresh = { skydiveDeciderModel: "Decision-1.1", skydiveDeciderBaseUrl: "" }; // a new install: no provider saved, no Azure address
    expect(deciderFrom(fresh, { TYPESAFE_API_KEY: "t" })).toMatchObject({ provider: "typesafe", model: "jev-latest", baseUrl: "https://api.typesafe.ai/v1" });
    expect(deciderFrom(fresh, {})).toBeNull();
    const set = { skydiveDeciderModel: "Decision-1.1", skydiveDeciderBaseUrl: "https://r.services.ai.azure.com/providers/microsoft/v1" };
    expect(deciderFrom(set, { AZURE_DECISION_API_KEY: "a", TYPESAFE_API_KEY: "t" })).toMatchObject({ provider: "azure-decision", model: "Decision-1.1", apiKey: "a" });
    // Chose Jev by hand while the Azure model's name and address are still in the settings: Jev's own are used.
    expect(deciderFrom({ ...set, skydiveDeciderProvider: "typesafe" }, { TYPESAFE_API_KEY: "t" })).toMatchObject({ model: "jev-latest", baseUrl: "https://api.typesafe.ai/v1" });
    expect(deciderSeesImages(az) && deciderSeesImages(oa) && !deciderSeesImages(ts)).toBe(true);
  });
});
