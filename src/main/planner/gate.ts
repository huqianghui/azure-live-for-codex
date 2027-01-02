// The planner's safety gate, first cut: freefall's floors for what cannot be undone (src/freefall/safety/gate.py,
// MIT): a press of an element whose own name is a risky word, the shortcuts that delete files or quit / close,
// typed text with a line break (it presses Return mid-text, which can send), Return or Space on a focused risky
// control, and a password field (never typed into). Ordinary clicks and typing run without a question.
// The full port (risk scoring by a decider, dialog race, system items) replaces this file next.
import type { Command } from "./lines";
import type { AxElement } from "./prompt";

export type Verdict = { kind: "allow" } | { kind: "confirm"; why: string } | { kind: "deny"; why: string };

// Risky words in an element's own name (English, Chinese). A button "Cancel" / "取消" backs out and never asks.
const RISKY = /\b(send|delete|remove|erase|trash|empty|pay|purchase|buy|checkout|check out|order|submit|post|publish|sign in|log ?in|sign up|transfer|confirm payment|unsubscribe|forward)\b|发送|删除|移除|清空|废纸篓|付款|支付|购买|下单|结账|提交|发布|登录|注册|转账|退订|转发/i;
const BACKS_OUT = /^(cancel|取消|close|关闭|back|返回|not now|以后再说|don't save|不存储)$/i;
// Key tables from freefall's gate (clients/brain/gate/src/rules.rs, macOS):
// Move to Trash, Empty Trash, delete immediately — deleting files.
const DELETE_COMBOS = [["cmd", "delete"], ["cmd", "shift", "delete"], ["cmd", "option", "delete"]];
// Quitting an app can lose work the app does not keep (a running job): it asks unless quitting is the task itself
// (multi-003 "Quit TextEdit" asked, round 5). Closing a window or tab (cmd+w) no longer asks: macOS apps ask on their own
// before unsaved work is lost (Mail offers to save the draft, TextEdit to save the file) and a tab reopens — it asked 4
// times in round 5 for a viewer window in Mail. A chord that contains cmd+q asks too (cmd+shift+q logs out).
const QUIT_COMBOS = [["cmd", "q"]];
// A chat's message box, by its name: Teams "Type a message", Slack "Message #general", Messages "iMessage",
// WeChat "输入消息". Not Mail's "message body": Return there only starts a new line.
const COMPOSER = /\b(type a (new )?message|message(?! body)|reply|imessage|compose|write a (message|reply))\b|输入消息|键入消息|发消息|回复|写消息|说点什么/i;
// Words that ask to tell someone something: the message goes out, as with "send" (Chinese: 跟…说, 告诉, 回一下).
const TELL = /\b(tell (?!me\b)|reply|message|text|let \w+ know)|跟.{1,20}?说|和.{1,20}?说|告诉(?!我)|回复|回一下|回个|发给|发消息|留言/i;
// AI assistants: what is sent there is a prompt to the assistant.
const ASSISTANT_APPS = /^(Claude|ChatGPT|Copilot|Microsoft 365 Copilot|Gemini|Perplexity)$/i;
// Send shortcuts: Cmd+Return (Mail, Messages, Slack, Gmail, Outlook), Mail's Cmd+Shift+D.
const SEND_COMBOS = [["cmd", "return"]];
// Mail's Send is Cmd+Shift+D; in Finder the same keys open the Desktop folder (asked about, daily-claude-002, 2027-01-02).
const MAIL_SEND = ["cmd", "shift", "d"];
const sameKeys = (a: string[], b: string[]) => a.length === b.length && a.every((k) => b.includes(k));
const contains = (combo: string[], keys: string[]) => combo.every((k) => keys.includes(k));
/** Characters that type as Return (freefall's LINE_BREAKS). */
export const hasLineBreak = (t: string) => /[\n\r\x03\x0b\x0c\x1c\x1d\x1e\x85\u2028\u2029]/.test(t);

// The Delete floor (rules.rs deletes_selection): Delete or Forward Delete outside a text input may delete what is
// selected (a mail, an event, a note, a file) — it asks whatever the score.
export const TEXT_INPUT_ROLES = ["AXTextField", "AXTextArea", "AXSearchField", "AXComboBox", "AXSecureTextField", "field", "combobox", "document", "password"];
export const DELETE_REASON = "where Delete may delete what is selected";
export interface Focused { role: string; subrole?: string; secure?: boolean; describe: string }
const isTextInput = (f: Focused) => {
  const both = `${f.role} ${f.subrole ?? ""}`.toLowerCase();
  return TEXT_INPUT_ROLES.includes(f.role) || both.includes("secure") || both.includes("password") || Boolean(f.secure);
};
export function deletesSelection(keys: string[], focus: Focused[]): string | null {
  if (!keys.some((k) => k === "delete" || k === "forwarddelete")) return null;
  if (!focus.length) return `the focused element is unknown, ${DELETE_REASON}`;
  const el = focus.find((f) => !isTextInput(f));
  return el ? `the focused element is ${el.describe}, ${DELETE_REASON}` : null;
}

// Document editors: Return there starts a new line, it sends nothing — typed text with line breaks needs no question.
// Chat and mail apps (Return can send) are not in the list and still ask.
export const DOCUMENT_APPS = /^(TextEdit|文本编辑|Notes|备忘录|Pages|Microsoft Word|Microsoft PowerPoint|Code|Code - Insiders|Visual Studio Code.*|Cursor|Xcode|Sublime Text|BBEdit|Nova|Zed)$/i;

/** The task itself is to quit or close something ("Quit TextEdit", "关掉文本编辑"). */
export const taskQuits = (task: string) => /\b(quit|close|exit)\b|退出|关闭|关掉/i.test(task);

export function judge(c: Command, el: AxElement | undefined, ctx: { focused?: AxElement; taskRisky: boolean; focus?: Focused[]; app?: string; taskQuits?: boolean }): Verdict {
  if (c.verb === "el_type" && el?.secure) return { kind: "deny", why: "password field" };
  // In an AI assistant, "Send" hands the prompt to the assistant, not a message to a person: Claude's Send was asked
  // about while it was to make a deck (daily-copilot-002, 2027-01-02).
  const assistant = Boolean(ctx.app && ASSISTANT_APPS.test(ctx.app.trim()));
  if (c.verb === "el_press" && el && assistant && /^(send|submit)( (message|prompt))?( #\d+)?$|^发送(消息)?$/i.test(el.name.trim())) return { kind: "allow" };
  if (c.verb === "el_press" && el && RISKY.test(el.name) && !BACKS_OUT.test(el.name.trim())) return { kind: "confirm", why: `press "${el.name}"` };
  if (c.verb === "press") {
    const keys = (c.args.keys as string[]) ?? [];
    if (DELETE_COMBOS.some((k) => sameKeys(k, keys))) return { kind: "confirm", why: `deletes: ${keys.join("+")}` };
    if (QUIT_COMBOS.some((k) => contains(k, keys)) && !(ctx.taskQuits && sameKeys(keys, ["cmd", "q"]))) return { kind: "confirm", why: `quits: ${keys.join("+")}` };
    if (SEND_COMBOS.some((k) => sameKeys(k, keys)) || (sameKeys(MAIL_SEND, keys) && (!ctx.app || /^(mail|邮件)$/i.test(ctx.app.trim())))) return { kind: "confirm", why: `sends: ${keys.join("+")}` };
    const del = deletesSelection(keys, ctx.focus ?? []);
    if (del) return { kind: "confirm", why: del };
    if ((sameKeys(keys, ["return"]) || sameKeys(keys, ["space"])) && (ctx.taskRisky || (ctx.focused && RISKY.test(ctx.focused.name)))) {
      return { kind: "confirm", why: `press ${keys.join("+")} (it may send or confirm)` };
    }
    // Return in a chat's message box sends it: Teams' "Type a message" sent "tell person A I'll be late" with no question,
    // the task having no word like "send" (2027-01-01). A search box or an address bar is not a message box.
    if (sameKeys(keys, ["return"]) && ctx.focused && COMPOSER.test(ctx.focused.name) && !(ctx.app && ASSISTANT_APPS.test(ctx.app.trim()))) {
      return { kind: "confirm", why: `press return in "${ctx.focused.name}" (it sends the message)` };
    }
  }
  // Typed text with a line break presses Return mid-text, which can send (freefall: always asks).
  if ((c.verb === "type" || c.verb === "el_type") && hasLineBreak(String(c.args.text ?? "")) && !(ctx.app && DOCUMENT_APPS.test(ctx.app.trim()) && !ctx.taskRisky)) return { kind: "confirm", why: "typed text with a line break (it presses Return, which can send)" };
  if (c.verb === "open" && /^mailto:/i.test(String(c.args.text ?? ""))) return { kind: "allow" }; // a draft only
  // A menu command named like a risky action (Delete, Move to Trash, Send, Quit, Close, Empty Trash) asks.
  if (c.verb === "menu") {
    const last = String(c.args.path ?? "").split(">").pop()!.trim();
    if (RISKY.test(last) && !BACKS_OUT.test(last)) return { kind: "confirm", why: `menu ${c.args.path}` };
    if (/^(empty trash|清倒废纸篓|倒空废纸篓)/i.test(last)) return { kind: "confirm", why: `menu ${c.args.path}` };
    if (/^(quit|退出)/i.test(last) && !ctx.taskQuits) return { kind: "confirm", why: `menu ${c.args.path}` };
  }
  return { kind: "allow" };
}

/** The task itself asks for something that cannot be undone (send, delete, pay …): Return / newline then ask. */
export const taskIsRisky = (task: string) => RISKY.test(task) || TELL.test(task);
