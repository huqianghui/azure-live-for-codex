// The planner's line grammar: one command per line, parsed as soon as its newline arrives.
// Ported from freefall (MIT, github.com/walidboulanouar/freefall): clients/brain/lines/src/commands.rs and keys.rs,
// themselves a port of freefall/commands.py. Same verbs, aliases, quoting, key names and rejection rules for the
// commands this app runs; the drawing verbs (box, pen, ink …) are left out. tests/planner-lines.test.ts checks the
// output against freefall's own recorded cases (third_party/freefall-e2e/fixtures/lines_cases.sample.json).

import { isPrintable, linkError, pyStrip } from "./links";

export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
export interface Command { verb: string; args: Record<string, Json>; raw: string; index: number; source: string | null }
export interface Rejected { rejected: true; raw: string; reason: string; index: number }
export type Parsed = Command | Rejected;
/** The element table the model was shown this turn: items by number. */
export interface Elements { table: Json; items: Record<number, Record<string, Json>> }

export const VERBS = ["move", "click", "double", "drag", "scroll", "type", "press", "hold", "release", "wait", "inspect", "say", "done", "task", "note", "point", "focus", "open", "copy"];
const VERB_ALIASES: Record<string, string> = {
  doubleclick: "double", double_click: "double", dblclick: "double", rightclick: "click", right_click: "click",
  mouse_move: "move", hover: "move", key: "press", hotkey: "press", keypress: "press", sleep: "wait", finish: "done", write: "type",
};
const STRING_VERBS = ["type", "say", "done", "note", "point", "open"];
export const MAX_WAIT_MS = 10_000;
const MIN_COPY_PX = 8;
export const MAX_TYPE_CHARS = 2_000;
const MAX_POINT_CHARS = 200;
const MAX_OPEN_CHARS = 200;
const MAX_ELEMENT_ID = 100_000;
const NAME_KEYS = ["title", "label", "placeholder", "help", "id"];

// ---- keys (keys.rs) ---------------------------------------------------------------------------------------
const KEY_NAMES = ["a", "s", "d", "f", "h", "g", "z", "x", "c", "v", "b", "q", "w", "e", "r", "y", "t", "o", "u", "i", "p", "l", "j", "k", "n", "m",
  "1", "2", "3", "4", "6", "5", "9", "7", "8", "0", "=", "+", "-", "]", "[", "'", ";", "\\", ",", "/", ".", "`",
  "return", "tab", "space", "delete", "escape", "forwarddelete", "home", "end", "pageup", "pagedown", "left", "right", "down", "up", "help", "capslock",
  "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12", "volumeup", "volumedown", "mute",
  "cmd", "shift", "option", "control", "fn", "rightcmd", "rightshift", "rightoption", "rightcontrol"];
const KEY_ALIASES: Record<string, string> = {
  command: "cmd", meta: "cmd", super: "cmd", win: "cmd", "⌘": "cmd", rightwin: "rightcmd", rightalt: "rightoption", rightctrl: "rightcontrol",
  alt: "option", opt: "option", "⌥": "option", ctrl: "control", ctl: "control", "⌃": "control", "⇧": "shift",
  enter: "return", ret: "return", "↩": "return", esc: "escape", backspace: "delete", bksp: "delete", del: "forwarddelete",
  pgup: "pageup", pgdn: "pagedown", page_up: "pageup", page_down: "pagedown", arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down",
  spacebar: "space", minus: "-", equal: "=", equals: "=", comma: ",", period: ".", slash: "/", backslash: "\\", semicolon: ";", quote: "'",
  backtick: "`", grave: "`", plus: "+",
};
export const MODIFIERS = ["shift", "control", "option", "cmd", "fn", "rightshift", "rightcontrol", "rightoption", "rightcmd"];
const isKey = (k: string) => KEY_NAMES.includes(k);
export const isModifier = (k: string) => MODIFIERS.includes(k);
// Python's str.lower() also folds a few letters (the Kelvin sign → k); NFKC covers the ones that matter here.
const lower = (s: string) => s.toLowerCase();
const plen = (s: string) => [...s].length;

export function normalizeKey(name: string): string | null {
  let k = lower(pyStrip(name)).normalize("NFKC");
  if (!k) return null;
  if (plen(k) === 1 && isKey(k)) return k;
  k = KEY_ALIASES[k] ?? k;
  return isKey(k) ? k : null;
}

/** "cmd+shift+t" → ["cmd", "shift", "t"]; null if any key is unknown. */
export function parseCombo(combo: string): string[] | null {
  const text = pyStrip(combo);
  if (text === "+") return null;
  const joined = text.replace(/ /g, "");
  let parts = joined.split("+");
  if (parts[parts.length - 1] === "" && text.endsWith("++")) { parts = parts.slice(0, Math.max(0, parts.length - 2)); parts.push("+"); }
  const keys: string[] = [];
  for (const p of parts) { if (!p) return null; const k = normalizeKey(p); if (!k) return null; keys.push(k); }
  return keys.length ? keys : null;
}

// ---- quoting ------------------------------------------------------------------------------------------------
export function quote(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t")}"`;
}
function quoted(s: string): boolean {
  const c = [...s];
  return c.length >= 2 && (c[0] === '"' || c[0] === "'") && c[c.length - 1] === c[0];
}
export function unquote(text: string): string {
  const s = pyStrip(text);
  if (!quoted(s)) return s;
  const inner = [...s].slice(1, -1);
  let out = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (ch === "\\" && i + 1 < inner.length) {
      const n = inner[i + 1]!;
      out += n === "n" ? "\n" : n === "t" ? "\t" : n === '"' ? '"' : n === "'" ? "'" : n === "\\" ? "\\" : "\\" + n;
      i++;
      continue;
    }
    out += ch;
  }
  return out;
}
function unterminatedQuote(text: string): boolean {
  const s = [...pyStrip(text)];
  if (!s.length || !(s[0] === '"' || s[0] === "'")) return false;
  for (let i = 1; i < s.length; i++) {
    if (s[i] === "\\") { i++; continue; }
    if (s[i] === s[0]) return false;
  }
  return true;
}
function clean(line: string): string {
  let s = line.replace(/[“”„]/g, '"').replace(/[‘’]/g, "'");
  s = pyStrip(s);
  s = s.replace(new RegExp(`^${WS}*(?:[-*•>]+${WS}*|\\p{Nd}+[.)]${WS}+|\`+)?`, "u"), "");
  s = pyStrip(s.replace(/`+$/, ""));
  // click(10, 20) / click 10,20 -> click 10 20
  const m = new RegExp(`^([A-Za-z_]+)\\((.*)\\)${WS}*;?$`, "su").exec(s);
  return m ? `${m[1]} ${m[2]}` : s;
}
// Python's re: \s and \d are Unicode (U+001C–U+001F and U+0085 are spaces; Arabic-Indic digits are digits).
const WS = "[\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const SEP = new RegExp(`(?:${WS}|,)+`, "u");
const NUM = /^-?\p{Nd}+(?:\.\p{Nd}+)?$/u;
const NUM_START = /^-?\p{Nd}+(?:\.\p{Nd}+)?/u;
/** Unicode decimal digits as ASCII (Python's float() and int() accept them). */
function asciiDigits(t: string): string {
  return [...t].map((c) => {
    if (!/\p{Nd}/u.test(c)) return c;
    const cp = c.codePointAt(0)!;
    let back = 0;
    while (back < 60 && /\p{Nd}/u.test(String.fromCodePoint(cp - back - 1))) back++;
    return String(back % 10);
  }).join("");
}
/** Python's round(): half to even. */
function pyRound(v: number): number {
  const f = Math.floor(v), d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
function number(t: string): number | null {
  if (!NUM.test(t)) return null;
  const v = Number(asciiDigits(t));
  if (!Number.isFinite(v) || v < -(2 ** 31) || v > 2 ** 31 - 1) return null;
  return pyRound(v);
}
function nums(tokens: string[], n: number): number[] | null {
  if (tokens.length < n) return null;
  const out: number[] = [];
  for (const t of tokens.slice(0, n)) { const v = number(t); if (v === null) return null; out.push(v); }
  return out;
}

export function elementName(el: Record<string, Json>): string {
  for (const k of NAME_KEYS) { const v = el[k]; if (typeof v === "string" && pyStrip(v)) return pyStrip(v); }
  return "";
}
const firstUpper = (w: string) => /^[A-Z]/.test(w);
const rej = (raw: string, reason: string, index: number): Rejected => ({ rejected: true, raw, reason, index });
const cmd = (verb: string, args: Record<string, Json>, raw: string, index: number, source: string | null = null): Command => ({ verb, args, raw, index, source });

function elementLine(verb: string, verbRaw: string, verbWord: string, rest: string, raw: string, index: number, elements: Elements | null): Parsed | null {
  const m = /^#(\p{Nd}{1,6})(?![\p{L}\p{N}_])([\s\S]*)$/u.exec(rest);
  if (!m) return firstUpper(verbWord) ? null : rej(raw, `${verb} needs #N (an element id from the table)`, index);
  const n = Number(asciiDigits(m[1]!));
  let tail = pyStrip(m[2] ?? "");
  if (n < 1 || n > MAX_ELEMENT_ID) return rej(raw, `no element #${n} in the table`, index);
  let text: string | null = null;
  let kind: string;
  if (verb === "point") return rej(raw, "point is not supported here", index);
  if (verb === "press" || verb === "click") {
    if (verbRaw === "rightclick" || verbRaw === "right_click" || tail) return rej(raw, "press #N takes no options; use coordinates for right or multiple clicks", index);
    kind = "el_press";
  } else if (verb === "focus") {
    if (tail) return rej(raw, "focus #N takes no options", index);
    kind = "el_focus";
  } else {
    if (tail.startsWith(":")) tail = pyStrip(tail.slice(1));
    if (!quoted(tail)) return rej(raw, 'type #N needs quoted text: type #N "text"', index);
    const t = unquote(tail);
    if (!t) return rej(raw, "type needs text", index);
    if (plen(t) > MAX_TYPE_CHARS) return rej(raw, `type text longer than ${MAX_TYPE_CHARS} chars`, index);
    text = t;
    kind = "el_type";
  }
  if (!elements) return rej(raw, "no element table this turn; use coordinates", index);
  const el = elements.items[n];
  if (!el || typeof el !== "object") return rej(raw, `no element #${n} in the table`, index);
  if (kind !== "el_focus" && el.enabled === false) return rej(raw, `element #${n} is disabled`, index);
  const args: Record<string, Json> = { el: n, element: el, table: elements.table };
  let line: string;
  if (text !== null) { line = `type #${n} ${quote(text)}`; args.text = text; }
  else line = `${kind === "el_focus" ? "focus" : "press"} #${n}`;
  return cmd(kind, args, line, index, raw !== line ? raw : null);
}

/** Parse one line: null for blank lines and prose. `elements`: the table the model was shown this turn. */
export function parseLine(line: string, width: number | null, height: number | null, index: number, elements: Elements | null): Parsed | null {
  const s = clean(line);
  if (!s || s.startsWith("#") || s.startsWith("//")) return null;
  const vm = /^([A-Za-z_]+)(?![\p{L}\p{N}_])([\s\S]*)$/u.exec(s);
  if (!vm) return null;
  const verbWord = vm[1]!;
  const verbRaw = verbWord.toLowerCase();
  const verb = VERB_ALIASES[verbRaw] ?? verbRaw;
  let rest = pyStrip(vm[2] ?? "");
  if (!VERBS.includes(verb)) return null;
  const raw = s;
  const inBounds = (x: number, y: number) => (width !== null && height !== null ? x >= 0 && x < width && y >= 0 && y < height : x >= 0 && y >= 0);

  if (verb === "focus" || (["press", "click", "type", "point"].includes(verb) && rest.startsWith("#"))) return elementLine(verb, verbRaw, verbWord, rest, raw, index, elements);
  if (verb === "point") return null;

  if (STRING_VERBS.includes(verb)) {
    if (!quoted(rest) && firstUpper(verbWord)) return null; // "Type the query into…" is prose
    if (rest.startsWith(":")) rest = pyStrip(rest.slice(1));
    if (unterminatedQuote(rest)) return rej(raw, "unterminated quoted string", index);
    const t = unquote(rest);
    if (verb === "type" && !t) return rej(raw, "type needs text", index);
    if (verb === "type" && plen(t) > MAX_TYPE_CHARS) return rej(raw, `type text longer than ${MAX_TYPE_CHARS} chars`, index);
    if (verb === "open") {
      if (!(pyStrip(t) && plen(t) <= MAX_OPEN_CHARS && isPrintable(t))) return rej(raw, `open needs an app, folder or link (1-${MAX_OPEN_CHARS} printable chars)`, index);
      const why = linkError(t);
      if (why) return rej(raw, why, index);
    }
    if (verb === "point" && !(pyStrip(t) && plen(t) <= MAX_POINT_CHARS)) return rej(raw, "point needs one short instruction", index);
    return cmd(verb, { text: t }, raw, index);
  }

  const tokens = rest.split(SEP).filter(Boolean);
  const firstIsNum = tokens.length > 0 && NUM_START.test(tokens[0]!);
  switch (verb) {
    case "move":
    case "double": {
      const xy = nums(tokens, 2);
      if (!xy) return firstIsNum ? rej(raw, `${verb} needs X Y`, index) : null;
      if (!inBounds(xy[0]!, xy[1]!)) return rej(raw, `point ${xy[0]},${xy[1]} outside screenshot`, index);
      return cmd(verb, { x: xy[0]!, y: xy[1]! }, raw, index);
    }
    case "click": {
      const xy = nums(tokens, 2);
      if (!xy) return firstIsNum ? rej(raw, "click needs X Y", index) : null;
      if (!inBounds(xy[0]!, xy[1]!)) return rej(raw, `point ${xy[0]},${xy[1]} outside screenshot`, index);
      let button = verbRaw === "rightclick" || verbRaw === "right_click" ? "right" : "left";
      let count = 1;
      for (const t of tokens.slice(2)) {
        const tl = t.toLowerCase();
        if (["left", "right", "middle"].includes(tl)) button = tl;
        else if (/^x[1-3]$/.test(tl)) count = Number(tl.slice(1));
        else return rej(raw, `unknown click option '${t}'`, index);
      }
      return cmd("click", { x: xy[0]!, y: xy[1]!, button, count }, raw, index);
    }
    case "drag": {
      const v = nums(tokens, 4);
      if (!v) return rej(raw, "drag needs X1 Y1 X2 Y2", index);
      if (!(inBounds(v[0]!, v[1]!) && inBounds(v[2]!, v[3]!))) return rej(raw, "drag point outside screenshot", index);
      return cmd("drag", { x1: v[0]!, y1: v[1]!, x2: v[2]!, y2: v[3]! }, raw, index);
    }
    case "scroll": {
      const v = nums(tokens, 4);
      if (!v) return rej(raw, "scroll needs X Y DX DY", index);
      if (!inBounds(v[0]!, v[1]!)) return rej(raw, "scroll point outside screenshot", index);
      return cmd("scroll", { x: v[0]!, y: v[1]!, dx: v[2]!, dy: v[3]! }, raw, index);
    }
    case "inspect": {
      const v = nums(tokens, 4);
      if (!v) return rej(raw, "inspect needs X Y W H", index);
      if (v[2]! <= 0 || v[3]! <= 0) return rej(raw, "inspect needs positive W H", index);
      return cmd("inspect", { x: v[0]!, y: v[1]!, w: v[2]!, h: v[3]! }, raw, index);
    }
    case "copy": {
      const v = nums(tokens, 4);
      if (!v) return rej(raw, "copy needs X Y W H", index);
      if (v[2]! < MIN_COPY_PX || v[3]! < MIN_COPY_PX) return rej(raw, `copy needs W and H of at least ${MIN_COPY_PX}`, index);
      if (!inBounds(v[0]!, v[1]!)) return rej(raw, "copy region starts outside screenshot", index);
      return cmd("copy", { x: v[0]!, y: v[1]!, w: v[2]!, h: v[3]! }, raw, index);
    }
    case "press": {
      if (!tokens.length) return rej(raw, "press needs KEY[+KEY]", index);
      const keys = rest.includes("+") ? parseCombo(rest.replace(/ /g, "")) : parseCombo(tokens[0]!);
      return keys ? cmd("press", { keys }, raw, index) : rej(raw, `unknown key in '${rest}'`, index);
    }
    case "hold":
    case "release": {
      if (!tokens.length) return rej(raw, `${verb} needs KEY`, index);
      if (tokens[0]!.toLowerCase() === "mouse") {
        const button = (tokens[1] ?? "left").toLowerCase();
        if (!["left", "right", "middle"].includes(button)) return rej(raw, `unknown mouse button '${tokens[1]}'`, index);
        return cmd(verb, { key: "mouse", button, modifier: false }, raw, index);
      }
      const k = normalizeKey(tokens[0]!);
      if (k) return cmd(verb, { key: k, modifier: isModifier(k) }, raw, index);
      if (verb === "release" && tokens[0]!.toLowerCase() === "all") return cmd("release", { key: "all" }, raw, index);
      return rej(raw, `unknown key '${tokens[0]}'`, index);
    }
    case "wait": {
      const v = nums(tokens, 1);
      if (!v) return rej(raw, "wait needs MS", index);
      if (v[0]! < 0 || v[0]! > MAX_WAIT_MS) return rej(raw, `wait must be 0-${MAX_WAIT_MS} ms`, index);
      return cmd("wait", { ms: v[0]! }, raw, index);
    }
    case "task": {
      const sp = rest.indexOf(" ");
      const sub = (sp < 0 ? rest : rest.slice(0, sp)).toLowerCase();
      const tail = sp < 0 ? "" : rest.slice(sp + 1);
      if (sub === "add") {
        if (unterminatedQuote(tail)) return rej(raw, "unterminated quoted string", index);
        const t = unquote(tail);
        return t ? cmd("task", { op: "add", text: t }, raw, index) : rej(raw, "task add needs text", index);
      }
      if (sub === "activate" || sub === "done") {
        const tid = pyStrip(tail).replace(/^"+|"+$/g, "");
        if (!/^[0-9]{1,18}$/.test(tid)) return rej(raw, `task ${sub} needs a numeric ID`, index);
        return cmd("task", { op: sub, id: Number(tid) }, raw, index);
      }
      return rej(raw, "task needs add|activate|done", index);
    }
  }
  return null;
}

/** Feeds streamed model text and returns each complete line's command as soon as its newline arrives. */
export class LineParser {
  private buf = "";
  private index = 0;
  constructor(private ctx: { width: number | null; height: number | null; elements: Elements | null }) {}
  feed(chunk: string): Parsed[] {
    this.buf += chunk;
    const out: Parsed[] = [];
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      const p = parseLine(line, this.ctx.width, this.ctx.height, this.index, this.ctx.elements);
      if (p) { out.push(p); this.index++; }
    }
    return out;
  }
  flush(): Parsed[] {
    const rest = this.buf;
    this.buf = "";
    if (!pyStrip(rest)) return [];
    const p = parseLine(rest, this.ctx.width, this.ctx.height, this.index, this.ctx.elements);
    if (p) this.index++;
    return p ? [p] : [];
  }
}
