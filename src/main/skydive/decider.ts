// The decision model behind the router and the done check, from one of three providers (Settings → SkyLive):
//   typesafe        TypeSafe's Jev — POST {base}/systemone, Bearer key (text only: images never tried)
//   azure-decision  Microsoft-Decision-1.1 in a Foundry resource — POST {resource}/providers/microsoft/v1/systemone,
//                   api-key; the same request as Jev (state + named questions), images in `assets` (up to 8)
//   azure-openai    the Azure OpenAI Decisions API on a gpt-6-luna deployment — POST {resource}/openai/v1/decisions,
//                   api-key; `input` + a list of questions (predicate / choice), answers as a list; images as input
// (owner, 2026-12-31: "if Jev fails too often, replace it with the Azure decision model — but compare first").
// Callers ask in System One terms (noul / choice with criteria) and get System One answers back.

export type DeciderProvider = "typesafe" | "azure-decision" | "azure-openai";

export interface DeciderCfg {
  provider: DeciderProvider;
  /** typesafe: https://api.typesafe.ai/v1; azure-decision: https://<res>.services.ai.azure.com/providers/microsoft/v1;
   *  azure-openai: https://<res>.openai.azure.com/openai/v1 */
  baseUrl: string;
  /** The model (typesafe) or the deployment name (Azure). */
  model: string;
  apiKey: string;
}

export const DECIDER_DEFAULTS: Record<DeciderProvider, { baseUrl: string; model: string; keyEnv: string; images: boolean }> = {
  typesafe: { baseUrl: "https://api.typesafe.ai/v1", model: "jev-latest", keyEnv: "TYPESAFE_API_KEY", images: false },
  "azure-decision": { baseUrl: "", model: "Decision-1.1", keyEnv: "AZURE_DECISION_API_KEY", images: true },
  "azure-openai": { baseUrl: "", model: "gpt-6-luna", keyEnv: "AZURE_OPENAI_API_KEY", images: true },
};

/** The default decision model (owner, 2026-12-31): Microsoft-Decision-1.1 — router 192 of 218 against Jev's 194, 30 of the
 *  36 daily requests against 28, and it sees the screenshot at the done check (0.70–0.98 sure where Jev gave 0.14). */
export const DEFAULT_DECIDER: DeciderProvider = "azure-decision";

export type Question = { type: "noul"; instructions: string } | { type: "choice"; instructions: string; criteria: Record<string, string> };
export type Answer = { noul?: number; choice?: string; confidence?: number };

/** The endpoint, the headers and the body for one call. */
export function deciderRequest(cfg: DeciderCfg, stateText: string, questions: Record<string, Question>, imageJpeg?: string | null): { url: string; headers: Record<string, string>; body: string } {
  const base = cfg.baseUrl.replace(/\/+$/, "");
  const model = cfg.model || DECIDER_DEFAULTS[cfg.provider].model;
  if (cfg.provider === "azure-openai") {
    const input = imageJpeg
      ? [{ role: "user", content: [{ type: "input_text", text: stateText }, { type: "input_image", image_url: `data:image/jpeg;base64,${imageJpeg}` }] }]
      : stateText;
    const qs = Object.entries(questions).map(([name, q]) => q.type === "noul"
      ? { type: "predicate", name, instructions: q.instructions }
      : { type: "choice", name, instructions: q.instructions, choices: Object.entries(q.criteria).map(([value, description]) => ({ value, description })) });
    return { url: `${base}/decisions`, headers: { "api-key": cfg.apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ model, input, questions: qs }) };
  }
  const auth: Record<string, string> = cfg.provider === "typesafe" ? { Authorization: `Bearer ${cfg.apiKey}` } : { "api-key": cfg.apiKey };
  const withImage = imageJpeg && cfg.provider === "azure-decision";
  const state = { text: withImage ? `${stateText}\nScreenshot of the window now: image:shot.jpg` : stateText, context: {} };
  const body: Record<string, unknown> = { model, state, questions };
  if (withImage) body.assets = { "shot.jpg": { type: "image", format: "jpeg", data_base64: imageJpeg } };
  return { url: `${base}/systemone`, headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** System One answers by question name, from either reply shape; {} when there are none. */
export function deciderAnswers(cfg: DeciderCfg, reply: unknown): Record<string, Answer> {
  const j = reply as { answers?: unknown } | null;
  if (cfg.provider === "azure-openai") {
    const list = Array.isArray(j?.answers) ? (j!.answers as { type?: string; name?: string; probability?: number; choice?: string; confidence?: number }[]) : [];
    const out: Record<string, Answer> = {};
    for (const a of list) {
      if (!a?.name) continue;
      if (a.type === "predicate" && typeof a.probability === "number") out[a.name] = { noul: a.probability };
      else if (a.type === "choice" && typeof a.choice === "string") out[a.name] = { choice: a.choice, confidence: a.confidence };
      // "refusal": no answer, the caller falls back
    }
    return out;
  }
  return j?.answers && typeof j.answers === "object" ? (j.answers as Record<string, Answer>) : {};
}

/** The configured decider, or null when its key is missing. keyEnv "" means the provider's default variable. */
export function deciderFrom(settings: { skydiveDeciderProvider?: DeciderProvider; skydiveDeciderModel: string; skydiveDeciderBaseUrl: string; skydiveDeciderKeyEnv?: string }, env: Record<string, string | undefined>): DeciderCfg | null {
  const provider: DeciderProvider = settings.skydiveDeciderProvider && settings.skydiveDeciderProvider in DECIDER_DEFAULTS ? settings.skydiveDeciderProvider : DEFAULT_DECIDER;
  const d = DECIDER_DEFAULTS[provider];
  const apiKey = env[settings.skydiveDeciderKeyEnv || d.keyEnv];
  // A Jev model name or URL left in the settings from before means nothing to Azure (and the reverse).
  const jevish = (s: string) => /typesafe|jev/i.test(s);
  const baseUrl = provider === "typesafe" ? (settings.skydiveDeciderBaseUrl && !/azure\.com/i.test(settings.skydiveDeciderBaseUrl) ? settings.skydiveDeciderBaseUrl : d.baseUrl) : jevish(settings.skydiveDeciderBaseUrl) ? "" : settings.skydiveDeciderBaseUrl;
  const model = provider === "typesafe" ? (settings.skydiveDeciderModel && !/decision|luna/i.test(settings.skydiveDeciderModel) ? settings.skydiveDeciderModel : d.model) : jevish(settings.skydiveDeciderModel) ? d.model : (settings.skydiveDeciderModel || d.model);
  if (apiKey && baseUrl) return { provider, baseUrl, model, apiKey };
  // Microsoft-Decision is the default (owner, 2026-12-31), but it lives in the person's own Foundry resource: until its
  // address and key are set, Jev answers when TypeSafe's key is there.
  if (provider !== "typesafe" && env[DECIDER_DEFAULTS.typesafe.keyEnv]) return { provider: "typesafe", baseUrl: DECIDER_DEFAULTS.typesafe.baseUrl, model: DECIDER_DEFAULTS.typesafe.model, apiKey: env[DECIDER_DEFAULTS.typesafe.keyEnv]! };
  return null;
}

export const deciderSeesImages = (cfg: DeciderCfg | null | undefined) => Boolean(cfg && DECIDER_DEFAULTS[cfg.provider].images);
