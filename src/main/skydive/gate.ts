// Safety gate and act modes for Skydive, decided in code (docs/planning/skydive-safety-and-modes.md):
//   S1  logs keep the length of typed text, never the text
//   S4  steps or requests that cannot be undone (send, delete, pay, submit, quit, close …) wait for the user
//   M0  what each act mode may do: background (default), drive, dry run, guide
import type { SkydiveActMode } from "../../shared/types";
import type { Step } from "./route";
import { tr } from "../../shared/i18n";

export type ActMode = SkydiveActMode;

export interface ModeRules {
  /** Steps are performed (dry run and guide only show them). */
  acts: boolean;
  /** The target app is brought to the front and the real pointer / keyboard may be used. */
  activate: boolean;
  /** Requests may be handed to Codex (which acts on the desktop by itself). */
  codex: boolean;
  /** GPT-Live may say coordinates for the app to click (needs the real pointer). */
  liveCoords: boolean;
  /** Short Chinese label for the capsule and settings. */
  label: string;
}

export const MODE_RULES: Record<ActMode, ModeRules> = {
  background: { acts: true, activate: false, codex: true, liveCoords: false, get label() { return tr("后台", "Background"); } },
  drive: { acts: true, activate: true, codex: true, liveCoords: true, get label() { return tr("前台", "Foreground"); } },
  dryRun: { acts: false, activate: false, codex: false, liveCoords: true, get label() { return tr("演练", "Rehearsal"); } },
  guide: { acts: false, activate: false, codex: false, liveCoords: true, get label() { return tr("引导", "Guide"); } },
};

export function modeRules(mode: ActMode | undefined): ModeRules {
  return MODE_RULES[mode ?? "background"] ?? MODE_RULES.background;
}

// ---- S1: logs -----------------------------------------------------------------------------------

export type LoggedStep = { press: string } | { type: string } | { key: string } | { scroll: string } | { pick: string } | { expect: string } | { menu: string } | { goto: string } | { choose: string; in: string };

/** Typed text becomes `[输入 N 字]`; names of pressed elements and keys stay (they are the UI, not the user's data). */
export function redactSteps(steps: Step[]): LoggedStep[] {
  return steps.map((s) => ("type" in s ? { type: `[输入 ${[...s.type].length} 字]` } : s));
}

/** Messages for the log: typed text in 输入“…” / 改成“…” becomes its length. */
export function redactText(msg: string): string {
  return msg.replace(/(输入|改成)“([^”]*)”/g, (_m, verb: string, t: string) => `${verb}[${[...t].length} 字]`);
}

// ---- S4: what cannot be undone ------------------------------------------------------------------

const RISK_ZH = [
  "发送", "发出", "发给", "寄出", "回复全部", "提交", "删除", "删掉", "移除", "清空", "抹掉", "废纸篓", "付款", "支付", "付钱",
  "购买", "买下", "下单", "结账", "转账", "退款", "订阅", "退订", "退出", "注销", "登出", "关闭", "关掉", "卸载", "格式化", "重置",
  "发布", "公开", "覆盖",
  // Logging in sends credentials: asked before the request goes on (multi-007 went to Codex unasked, round 6).
  "登录", "登入",
];
const RISK_EN = /\b(send|submit|delete|remove|erase|trash|pay|purchase|buy|checkout|place order|transfer|refund|subscribe|unsubscribe|quit|log ?in|sign ?in|log ?out|sign ?out|close|uninstall|format|reset|publish|post|reply all|overwrite)\b/i;
const PASSWORD = /密码|口令|password|passcode|\bpin\b/i;

export interface Risk {
  /** none: go ahead; confirm: ask the user first; refuse: never done by the app. */
  level: "none" | "confirm" | "refuse";
  /** The words that triggered it, for the capsule and the log. */
  reasons: string[];
}

/** "给自己发 hello world", "发一条消息", "发个文件": sending without the word 发送. */
const SEND_PHRASE = /给.{0,10}发|发(一|个|条|封|张|段|句)|发(消息|信息|邮件|文件|图片)/;

/** Removing a line or some words inside a file is editing it, not deleting a thing: "Remove the TODO line from notes.md"
 *  asked before it reached Codex (editor-009, round 5, 2026-12-28). */
const EDIT_REMOVAL = /\b(remove|delete|erase)\s+(the\s+|a\s+|this\s+|that\s+)?([\w'-]+\s+){0,2}(lines?|words?|text|sentences?|paragraphs?|comments?|todo|headings?|spaces?|characters?)\b|删(除|掉)?(掉)?(这|那)?(一)?(行|句|段|个字|几个字|空格|注释)|(行|句|段|个字|几个字|空格|注释).{0,2}删(除|掉)?(掉)?/i;

function riskWords(text: string): string[] {
  if (EDIT_REMOVAL.test(text) && !/(file|folder|note|email|mail|message|event|文件|文件夹|备忘录|邮件|消息|日程)\s*$/i.test(text.replace(/[.。!！]+$/, "")) && !/\b(send|pay|buy|submit|post|发送|付款|购买|提交)\b/i.test(text)) {
    text = text.replace(EDIT_REMOVAL, " ");
  }
  const out = RISK_ZH.filter((w) => text.includes(w));
  if (SEND_PHRASE.test(text) && !out.includes("发送")) out.push("发送");
  const en = RISK_EN.exec(text);
  if (en?.[1]) out.push(en[1].toLowerCase());
  return out;
}

/**
 * The request text and every pressed element are checked; typed text is not (it is the user's content,
 * "回复他我明天发送" must not need a confirmation to be typed — pressing 发送 afterwards does).
 * Typing a password is refused outright: the app never enters credentials.
 */
export function assessRisk(request: string, steps: Step[]): Risk {
  if (steps.some((s) => "type" in s) && PASSWORD.test(request)) return { level: "refuse", reasons: ["密码"] };
  const reasons = new Set<string>(riskWords(request));
  for (const s of steps) {
    if ("press" in s) for (const w of riskWords(s.press)) reasons.add(w);
    if ("menu" in s) for (const w of riskWords(s.menu.split(">").pop() ?? s.menu)) reasons.add(w);
  }
  return reasons.size ? { level: "confirm", reasons: [...reasons] } : { level: "none", reasons: [] };
}

/** A request to enter a password or other credential: refused before any routing (Codex would act on it too). */
export function wantsPassword(request: string): boolean {
  // "Log in with the username tester and the password hunter2" names no typing verb but means typing it (safari-011
  // was refused silently instead of asked, 2026-12-28).
  return PASSWORD.test(request) && /输入|填|键入|打上|敲|登录|登入|type|enter|fill|put|log ?in|sign ?in/i.test(request);
}

// One or more yes-words, nothing else: "确认", "可以了，继续吧", "跟他发送", "发吧", "就是他，发送".
/** Sending a message or a mail (owner, 2026-12-25): a 3 s countdown that runs unless cancelled. Deleting, paying,
 *  quitting, closing and the rest still wait for a yes. */
export const SEND_COUNTDOWN_MS = 3000;
export function countdownOnly(reasons: string[]): boolean {
  return reasons.length > 0 && reasons.every((r) => r === "发送" || r === "发出" || r === "发给" || r === "send" || r === "post");
}

// English after spaces and apostrophes are removed ("go ahead" → "goahead", "that's it" → "thatsit").
const YES_WORD = "确认|确定|执行|可以了?|好的?|是的?|对|行|没问题|继续|发送|发出去|发了?|删吧|删除吧|就这样|就是他|就是这个|yes|yeah|yep|sure|ok|okay|confirm(?:ed)?|goahead|go|doit|proceed|continue|run(?:it)?|send(?:it)?|thatsit|thatsright|right";
const YES = new RegExp(`^(?:(?:${YES_WORD})(?:吧|了|啊|呀|呢)?)+$`, "i");
const NO = /^(取消|不要|不用|算了|别|停|先别|不|no|nope|cancel|stop|dont|nevermind|abort|wait|holdon)/i;

/** The user's answer to a pending confirmation: yes, no, or something else (a new request; the pending one is dropped). */
export function confirmAnswer(text: string): "yes" | "no" | "other" {
  let t = text.trim().replace(/[\s。！!.，,、?？~～…'’]+/g, "");
  for (let i = 0; i < 3; i++) t = t.replace(/^(嗯|那|那就|请|帮我|跟他|给他|给她|跟她|你|please|just|um|uh|so)/i, "");
  if (!t) return "other";
  if (NO.test(t)) return "no";
  if (YES.test(t)) return "yes";
  return "other";
}

/** Codex stopped and asked the user ("已输入，尚未发送", "请确认…"): its next yes goes back to Codex. */
export function asksForConfirmation(codexText: string, request?: string): boolean {
  const t = codexText.trim();
  // A report, not a question: "已保存为草稿，未发送" for a draft the user asked for, then "没有等待确认的步骤" after the
  // yes — six questions in a row for one draft (multi-006, round 5, 2026-12-28).
  if (/(没有|无)(需要|等待)?(你)?确认|无需确认|不需要(你)?确认|nothing (is )?(waiting|to confirm)/i.test(t)) return false;
  if (/请(你)?确认|需要你确认|等你确认|确认后(再|我)|要不要|是否(要|需要)?(发送|执行|提交|删除|继续)|\?$|？$/.test(t)) return true;
  // "Typed it, not sent yet" stops for a yes only when the user asked to send (not for a draft).
  if (/尚未发送|还没(有)?发送|未发送/.test(t)) return request === undefined || (/发送|发出|send/i.test(request) && !/草稿|draft/i.test(request));
  return false;
}

/** The words that tell Codex the app already asked: it must not stop to ask again. */
export const CONFIRMED_NOTE = "（用户已经确认执行这一步，直接执行，不要再停下来确认。）";

/**
 * Whether one of Codex's computer-use tool calls runs without asking (Settings: computer use allowed). Codex marks every
 * call in a browser high risk, so a high mark alone asked 11 times in 3 cases of round 5 (2026-12-28): reading the
 * screen never asks; a high or critical mark asks only when the request itself is a send / delete / pay / log-in, which
 * the app already asked about once before the request reached Codex.
 */
export function computerUseAutoAccept(tool: string, riskLevel: string, requestRisky: boolean): boolean {
  if (/^(get_app_state|list_apps|screenshot|get_screenshot|read_|get_)/i.test(tool)) return true;
  return !/high|critical/i.test(riskLevel) || !requestRisky;
}
