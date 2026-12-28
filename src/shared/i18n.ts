// App language: the interface, the messages the app writes into the conversation, and what it asks GPT-Live to say.
// Shared by the main process and the renderer. Pure; unit-tested (every key exists in both languages).
//
// The setting is "system" (default), "zh" or "en". "system" follows macOS's preferred languages: Chinese first → zh,
// anything else → en. Voice commands ("停 / stop", "确认 / confirm") are understood in both languages whatever the
// setting; only what the app shows and says follows it.

export type Lang = "zh" | "en";
export type LangSetting = "system" | Lang;

/** Resolve the setting against the system's preferred languages (Electron: app.getPreferredSystemLanguages()). */
export function resolveLang(setting: LangSetting | undefined, systemLocales: readonly string[]): Lang {
  if (setting === "zh" || setting === "en") return setting;
  const first = systemLocales.find((l) => /^[a-z]{2}/i.test(l)) ?? "";
  return /^zh/i.test(first) ? "zh" : "en";
}

let current: Lang = "zh";
export function setLang(lang: Lang): void {
  current = lang;
}
export function getLang(): Lang {
  return current;
}

/** Inline pair for text used in one place: tr("中文", "English"). Both languages sit next to the code that shows them. */
export function tr(zh: string, en: string, lang: Lang = current): string {
  return lang === "en" ? en : zh;
}

/** Fill {name} placeholders. */
function fill(s: string, vars?: Record<string, string | number>): string {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Translate a key in the current language (or `lang`). */
export function t(key: MessageKey, vars?: Record<string, string | number>, lang: Lang = current): string {
  return fill((lang === "en" ? EN : ZH)[key], vars);
}

// ---- Messages. Keys are grouped by where they appear. Add a key to both tables. ----

export const ZH = {
  // Session end reasons (conversation line)
  "end.close_requested": "通话已结束",
  "end.user": "通话已结束",
  "end.app_quit": "应用退出，通话已结束",
  "end.restart": "通话已重新开始",
  "end.expired": "通话到时间了，已自动结束（一段时间没有声音，或到了单次通话的上限）",
  "end.closed": "通话已结束",
  "end.connection_lost": "网络断开，通话已结束",
  "end.create_failed": "通话没能建立",
  "end.content": "Azure 的内容审核拦下了这段对话，服务端结束了通话；可以重新开始通话",
  "end.remote_hangup": "服务端挂断了通话",
  "end.other": "通话已结束（原因：{reason}）",
  // Spoken-text helpers
  "spoken.codeBlock": "（代码片段见应用界面）",
  "spoken.truncated": "……（完整内容见应用界面）",
} as const;

export type MessageKey = keyof typeof ZH;

export const EN: Record<MessageKey, string> = {
  "end.close_requested": "Call ended",
  "end.user": "Call ended",
  "end.app_quit": "The app quit; call ended",
  "end.restart": "Call restarted",
  "end.expired": "The call timed out and ended (no sound for a while, or the single-call limit was reached)",
  "end.closed": "Call ended",
  "end.connection_lost": "Network lost; call ended",
  "end.create_failed": "The call could not be set up",
  "end.content": "Azure content moderation stopped this conversation and the service ended the call; you can start a new call",
  "end.remote_hangup": "The service hung up the call",
  "end.other": "Call ended (reason: {reason})",
  "spoken.codeBlock": "(code shown in the app)",
  "spoken.truncated": "… (full text in the app)",
};
