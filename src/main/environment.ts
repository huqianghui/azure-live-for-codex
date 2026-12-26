// Environment discovery. Apps launched from Finder do not inherit the terminal's PATH or exported
// variables, so we read them from a login shell once, then locate `codex` and the Codex config.
import { execFile, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseToml } from "smol-toml";

const ENV_MARKER = "__AZURE_LIVE_ENV_START__";

/** Parse the output of `printf MARKER; env -0`. Pure, exported for tests. */
export function parseEnvDump(out: string): Record<string, string> {
  const idx = out.lastIndexOf(ENV_MARKER);
  if (idx < 0) return {};
  const body = out.slice(idx + ENV_MARKER.length);
  const env: Record<string, string> = {};
  for (const entry of body.split("\0")) {
    const eq = entry.indexOf("=");
    if (eq <= 0) continue;
    env[entry.slice(0, eq)] = entry.slice(eq + 1);
  }
  return env;
}

export function readLoginShellEnv(timeoutMs = 8000): Promise<Record<string, string>> {
  const shell = process.env.SHELL && existsSync(process.env.SHELL) ? process.env.SHELL : "/bin/zsh";
  return new Promise((resolve) => {
    const child = spawn(shell, ["-ilc", `printf '${ENV_MARKER}'; /usr/bin/env -0`], {
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, AZURE_LIVE_FOR_CODEX_ENV_PROBE: "1" },
    });
    let out = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(parseEnvDump(out));
    }, timeoutMs);
    child.stdout.on("data", (d: Buffer) => (out += d.toString()));
    child.on("close", () => {
      clearTimeout(timer);
      resolve(parseEnvDump(out));
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve({});
    });
  });
}

/** Merge login-shell variables under the current process env (current wins, PATH is unioned). */
export function mergeEnv(current: NodeJS.ProcessEnv, login: Record<string, string>): NodeJS.ProcessEnv {
  const merged: NodeJS.ProcessEnv = { ...login, ...current };
  const parts = [...(current.PATH ?? "").split(":"), ...(login.PATH ?? "").split(":"), "/opt/homebrew/bin", "/usr/local/bin", path.join(os.homedir(), ".local/bin")];
  merged.PATH = [...new Set(parts.filter(Boolean))].join(":");
  for (const [k, v] of Object.entries(login)) if (!current[k]) merged[k] = v;
  return merged;
}

/** Find the real codex binary. Skips terminal-multiplexer shims that only work inside their terminal. */
export function findCodex(override: string, envPath: string | undefined): string | null {
  return findCli("codex", override, envPath);
}

/** A command-line tool on the login PATH (codex, claude), skipping terminal shims (cmux puts one first on PATH). */
export function findCli(name: string, override: string, envPath: string | undefined): string | null {
  if (override) return existsSync(override) ? override : null;
  const dirs = (envPath ?? "").split(":").filter((d) => d && !/cmux|shims?$/i.test(d));
  for (const d of [...dirs, "/opt/homebrew/bin", "/usr/local/bin", path.join(os.homedir(), ".local/bin")]) {
    const p = path.join(d, name);
    if (existsSync(p)) return p;
  }
  return null;
}

export function codexVersion(codexPath: string, env: NodeJS.ProcessEnv): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(codexPath, ["--version"], { env, timeout: 10_000 }, (err, stdout) => {
      if (err) return resolve(null);
      resolve(stdout.trim().replace(/^codex-cli\s+/, "") || null);
    });
  });
}

export interface CodexConfigInfo {
  path: string;
  model: string | null;
  provider: string | null;
  effort: string | null;
  baseUrl: string | null;
  envKey: string | null;
}

export function codexHome(env: NodeJS.ProcessEnv): string {
  return env.CODEX_HOME || path.join(os.homedir(), ".codex");
}

/** Read the parts of ~/.codex/config.toml we reuse. Pure parse is exported for tests. */
export function parseCodexConfig(text: string, file = "config.toml"): CodexConfigInfo {
  const doc = parseToml(text) as Record<string, any>;
  const provider = typeof doc.model_provider === "string" ? doc.model_provider : null;
  const p = provider ? doc.model_providers?.[provider] : undefined;
  return {
    path: file,
    model: typeof doc.model === "string" ? doc.model : null,
    provider,
    effort: typeof doc.model_reasoning_effort === "string" ? doc.model_reasoning_effort : null,
    baseUrl: typeof p?.base_url === "string" ? p.base_url : null,
    envKey: typeof p?.env_key === "string" ? p.env_key : null,
  };
}

export function readCodexConfig(env: NodeJS.ProcessEnv): CodexConfigInfo | null {
  const file = path.join(codexHome(env), "config.toml");
  if (!existsSync(file)) return null;
  try {
    return parseCodexConfig(readFileSync(file, "utf8"), file);
  } catch {
    return null;
  }
}

/**
 * Build the Live sessions URL from a provider base URL. The Codex provider URL already ends in
 * `/openai/v1`; only append that prefix when it is missing so it is never doubled.
 */
export function liveSessionsUrl(baseUrl: string): string {
  const u = new URL(baseUrl);
  let p = u.pathname.replace(/\/+$/, "");
  if (!/\/openai\/v1$/.test(p)) p = `${p}/openai/v1`;
  u.pathname = `${p}/live/sessions`;
  u.search = "";
  return u.toString();
}
