// N1: per-app notes — instructions the user wants followed in one app only ("微信里不要自动按发送").
// Sent with a request only while that app is the one being operated. They never turn a confirmation off:
// confirmations are decided in code (gate.ts), not by the model.
export const MAX_APPS = 10;
export const MAX_NOTES = 5;
export const MAX_NOTE_CHARS = 200;

export type AppNotes = Record<string, string[]>;

/** One note per line, "应用名：备注" (or "App: note"). Lines without a name are ignored; limits are applied. */
export function parseNotes(text: string): AppNotes {
  const out: AppNotes = {};
  for (const raw of text.split("\n")) {
    const m = /^\s*([^:：]{1,40})[:：]\s*(.+?)\s*$/.exec(raw);
    if (!m) continue;
    const app = m[1]!.trim();
    const note = m[2]!.slice(0, MAX_NOTE_CHARS);
    if (!out[app] && Object.keys(out).length >= MAX_APPS) continue;
    const list = (out[app] ??= []);
    if (list.length < MAX_NOTES) list.push(note);
  }
  return out;
}

export function formatNotes(notes: AppNotes): string {
  return Object.entries(notes).flatMap(([app, ns]) => ns.map((n) => `${app}：${n}`)).join("\n");
}

/** Notes for the app being operated; the name may be the English or the shown name ("Calculator" / "计算器"). */
export function notesFor(notes: AppNotes | undefined, ...names: (string | null | undefined)[]): string[] {
  if (!notes) return [];
  const want = names.filter(Boolean).map((n) => n!.trim().toLowerCase());
  for (const [app, ns] of Object.entries(notes)) if (want.includes(app.trim().toLowerCase())) return ns;
  return [];
}

/** The sentence added to a request. */
export function notesLine(app: string, notes: string[]): string {
  return notes.length ? `用户对「${app}」的备注（只在这个应用里适用）：${notes.join("；")}。` : "";
}
