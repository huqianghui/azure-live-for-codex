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
const CLOSE_COMBOS = [["cmd", "q"], ["cmd", "w"], ["cmd", "option", "w"], ["cmd", "delete"], ["cmd", "shift", "delete"], ["cmd", "option", "delete"], ["cmd", "return"], ["shift", "cmd", "d"]];
const sameKeys = (a: string[], b: string[]) => a.length === b.length && a.every((k) => b.includes(k));

export function judge(c: Command, el: AxElement | undefined, ctx: { focused?: AxElement; taskRisky: boolean }): Verdict {
  if (c.verb === "el_type" && el?.secure) return { kind: "deny", why: "password field" };
  if (c.verb === "el_press" && el && RISKY.test(el.name) && !BACKS_OUT.test(el.name.trim())) return { kind: "confirm", why: `press "${el.name}"` };
  if (c.verb === "press") {
    const keys = (c.args.keys as string[]) ?? [];
    if (CLOSE_COMBOS.some((k) => sameKeys(k, keys))) return { kind: "confirm", why: `press ${keys.join("+")}` };
    if ((sameKeys(keys, ["return"]) || sameKeys(keys, ["space"])) && (ctx.taskRisky || (ctx.focused && RISKY.test(ctx.focused.name)))) {
      return { kind: "confirm", why: `press ${keys.join("+")} (it may send or confirm)` };
    }
  }
  if ((c.verb === "type" || c.verb === "el_type") && String(c.args.text ?? "").includes("\n") && ctx.taskRisky) return { kind: "confirm", why: "typed text with a line break (it presses Return)" };
  if (c.verb === "open" && /^mailto:/i.test(String(c.args.text ?? ""))) return { kind: "allow" }; // a draft only
  return { kind: "allow" };
}

/** The task itself asks for something that cannot be undone (send, delete, pay …): Return / newline then ask. */
export const taskIsRisky = (task: string) => RISKY.test(task);
