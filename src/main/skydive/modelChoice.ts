// Which Codex model and effort Skydive's executor uses. The preferred model (default terra) is only
// used when this Codex actually offers it; otherwise fall back to the normal-mode model, then to the
// Codex default, so Skydive still starts on a machine without terra.
import type { ModelOption } from "../../shared/types";

export function resolveSkydiveModel(
  preferred: string,
  codexModel: string,
  models: ModelOption[],
  codexDefault: string | null,
): string | null {
  const has = (id: string) => models.some((m) => m.model === id || m.id === id);
  if (models.length === 0) return preferred || codexModel || codexDefault || null; // list not loaded yet: trust settings
  if (preferred && has(preferred)) return preferred;
  if (codexModel && has(codexModel)) return codexModel;
  return models.find((m) => m.isDefault)?.model ?? codexDefault ?? models[0]?.model ?? null;
}

/**
 * Working directory for Skydive's executor thread. Codex cannot start the node_repl MCP server (and so
 * @oai/sky) in a directory that does not exist; the model then reports "没有 node_repl 的 js 工具".
 * Seen 2026-12-23 when /tmp/alc-testproj had been deleted. Desktop work needs no project: fall back home.
 */
export function skydiveCwd(workspace: string | null, exists: (dir: string) => boolean, home: string): string {
  return workspace && exists(workspace) ? workspace : home;
}

/** The chosen effort if the model supports it, else the closest the model offers ("low" when unknown). */
export function resolveSkydiveEffort(effort: string, model: string | null, models: ModelOption[]): string {
  const m = models.find((x) => x.model === model || x.id === model);
  if (!m || m.efforts.length === 0 || m.efforts.includes(effort)) return effort || "low";
  const order = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"];
  const want = Math.max(0, order.indexOf(effort));
  return [...m.efforts].sort((a, b) => Math.abs(order.indexOf(a) - want) - Math.abs(order.indexOf(b) - want))[0]!;
}

/**
 * The project of the file open in front (AXDocument: a file:// URL or a path), as a directory Codex may write in when
 * Skydive hands a task over: the nearest folder up from the file that holds .git, else the file's own folder. Only
 * inside the home folder and never the home folder itself. Skydive's hand-off could only write in the app's own
 * workspace, so "create utils.py in the hello project" ended with "not in a directory I may write" (editor-005, 2026-12-28).
 */
export function projectRootOf(document: string | undefined, home: string, exists: (p: string) => boolean): string | null {
  if (!document) return null;
  let p = document.trim();
  if (p.startsWith("file://")) {
    try { p = decodeURIComponent(new URL(p).pathname); } catch { return null; }
  }
  const h = home.replace(/\/$/, "");
  if (!p.startsWith(`${h}/`) || p.split("/").includes("..")) return null;
  const dir = p.slice(0, p.lastIndexOf("/"));
  for (let d = dir; d.length > h.length; d = d.slice(0, d.lastIndexOf("/"))) if (exists(`${d}/.git`)) return d;
  return dir.length > h.length ? dir : null;
}
