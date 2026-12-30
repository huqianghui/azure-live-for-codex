// Azure Live conversations kept on this Mac (owner, 2026-12-30: "my own sessions are not there"): one file per call
// in the app's data folder, never uploaded. Settings → Data and privacy turns it off (on by default).
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ConversationEntry, ConversationRecord, ConversationSummary, TaskView, TranscriptEntry } from "../shared/types";

/** The call's words, and each Codex / SkyLive task written out as a line (a task card has no meaning in a file). */
export function toEntries(transcript: TranscriptEntry[], tasks: TaskView[]): ConversationEntry[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out: ConversationEntry[] = [];
  for (const e of transcript) {
    if (e.taskId) {
      const t = byId.get(e.taskId);
      if (t) out.push({ role: "system", text: `Codex：${t.request.slice(0, 300)}${t.finalText ? `\n→ ${t.finalText.slice(0, 1500)}` : t.error ? `\n→ ${t.error}` : ""}` });
      continue;
    }
    const text = e.text.trim();
    if (text) out.push({ role: e.role, text });
  }
  return out;
}

/** A conversation worth keeping: something was said by either side. */
export function worthKeeping(entries: ConversationEntry[]): boolean {
  return entries.some((e) => e.role !== "system");
}

export function titleOf(entries: ConversationEntry[]): string {
  const first = entries.find((e) => e.role === "user")?.text.replace(/^(（文字）|\(typed\) )/, "") ?? entries[0]?.text ?? "";
  return first.replace(/\s+/g, " ").slice(0, 60);
}

export class ConversationStore {
  constructor(private readonly dir: string) {}

  save(r: ConversationRecord): void {
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(path.join(this.dir, `${r.id}.json`), JSON.stringify(r));
  }

  list(limit = 50): ConversationSummary[] {
    let files: string[] = [];
    try { files = readdirSync(this.dir).filter((f) => /^[\w-]+\.json$/.test(f)); } catch { return []; }
    const out: ConversationSummary[] = [];
    for (const f of files) {
      try {
        const r = JSON.parse(readFileSync(path.join(this.dir, f), "utf8")) as ConversationRecord;
        out.push({ id: r.id, title: r.title, startedAt: r.startedAt, endedAt: r.endedAt, turns: r.entries.filter((e) => e.role !== "system").length });
      } catch { /* a broken file is skipped */ }
    }
    return out.sort((a, b) => b.startedAt - a.startedAt).slice(0, limit);
  }

  read(id: string): ConversationRecord | null {
    if (!/^[\w-]+$/.test(id)) return null;
    try { return JSON.parse(readFileSync(path.join(this.dir, `${id}.json`), "utf8")) as ConversationRecord; } catch { return null; }
  }

  remove(id: string): void {
    if (/^[\w-]+$/.test(id)) rmSync(path.join(this.dir, `${id}.json`), { force: true });
  }
}
