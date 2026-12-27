// Azure OpenAI Global Standard list prices, USD per 1M tokens (input / cached input / output), checked 2026-12-27
// on azurespeed.com's Azure price list and the providers' pages (aicloudcalc.com, vdf.ai, layer3labs.io). Data Zone
// deployments are about 10 % higher. A model missing here has no estimate (null), never a guessed one.
export const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  "gpt-6.1-terra": { input: 1.0, cached: 0.05, output: 5.0 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6.1-sol": { input: 2.0, cached: 0.1, output: 10.0 },
  "gpt-6.2-sol": { input: 2.0, cached: 0.1, output: 10.0 },
  "gpt-6-sol": { input: 2.0, cached: 0.2, output: 10.0 },
  "gpt-6.2-astra": { input: 8.0, cached: 0.4, output: 40.0 },
  "gpt-6.3-astra": { input: 8.0, cached: 0.4, output: 40.0 },
};

/** Estimated USD for this usage on that model, or null when its price is not known. */
export function costUsd(model: string, u: { input: number; output: number; cached: number }): number | null {
  const p = PRICES[model];
  if (!p) return null;
  return ((Math.max(0, u.input - u.cached) * p.input) + u.cached * p.cached + u.output * p.output) / 1e6;
}
