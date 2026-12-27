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
// Quitting an app and closing a window or tab can lose unsaved work: a chord that contains one asks too (cmd+shift+q).
const CLOSE_COMBOS = [["cmd", "q"], ["cmd", "w"]];
// Send shortcuts: Cmd+Return (Mail, Messages, Slack, Gmail, Outlook), Mail's Cmd+Shift+D.
const SEND_COMBOS = [["cmd", "return"], ["cmd", "shift", "d"]];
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

export function judge(c: Command, el: AxElement | undefined, ctx: { focused?: AxElement; taskRisky: boolean; focus?: Focused[]; app?: string }): Verdict {
  if (c.verb === "el_type" && el?.secure) return { kind: "deny", why: "password field" };
  if (c.verb === "el_press" && el && RISKY.test(el.name) && !BACKS_OUT.test(el.name.trim())) return { kind: "confirm", why: `press "${el.name}"` };
  if (c.verb === "press") {
    const keys = (c.args.keys as string[]) ?? [];
    if (DELETE_COMBOS.some((k) => sameKeys(k, keys))) return { kind: "confirm", why: `deletes: ${keys.join("+")}` };
    if (CLOSE_COMBOS.some((k) => contains(k, keys))) return { kind: "confirm", why: `quits or closes: ${keys.join("+")}` };
    if (SEND_COMBOS.some((k) => sameKeys(k, keys))) return { kind: "confirm", why: `sends: ${keys.join("+")}` };
    const del = deletesSelection(keys, ctx.focus ?? []);
    if (del) return { kind: "confirm", why: del };
    if ((sameKeys(keys, ["return"]) || sameKeys(keys, ["space"])) && (ctx.taskRisky || (ctx.focused && RISKY.test(ctx.focused.name)))) {
      return { kind: "confirm", why: `press ${keys.join("+")} (it may send or confirm)` };
    }
  }
  // Typed text with a line break presses Return mid-text, which can send (freefall: always asks).
  if ((c.verb === "type" || c.verb === "el_type") && hasLineBreak(String(c.args.text ?? "")) && !(ctx.app && DOCUMENT_APPS.test(ctx.app.trim()) && !ctx.taskRisky)) return { kind: "confirm", why: "typed text with a line break (it presses Return, which can send)" };
  if (c.verb === "open" && /^mailto:/i.test(String(c.args.text ?? ""))) return { kind: "allow" }; // a draft only
  // A menu command named like a risky action (Delete, Move to Trash, Send, Quit, Close, Empty Trash) asks.
  if (c.verb === "menu") {
    const last = String(c.args.path ?? "").split(">").pop()!.trim();
    if ((RISKY.test(last) || /^(quit|close|empty trash|退出|关闭|清倒废纸篓)/i.test(last)) && !BACKS_OUT.test(last)) return { kind: "confirm", why: `menu ${c.args.path}` };
  }
  return { kind: "allow" };
}

/** The task itself asks for something that cannot be undone (send, delete, pay …): Return / newline then ask. */
export const taskIsRisky = (task: string) => RISKY.test(task);
