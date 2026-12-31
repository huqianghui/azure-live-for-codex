// I1: instant commands — short requests that need no model (docs/planning/skydive-safety-and-modes.md).
// Only a whole utterance that matches counts ("往下滚一点" yes, "往下滚到评论区然后点赞" no: that goes to the
// model as usual). Nothing here can't be undone: closing, quitting, sending and deleting are never instant.
import type { ScrollDir, Step } from "./route";
import { tr } from "../../shared/i18n";

export type Instant =
  | { kind: "steps"; steps: Step[]; label: string; scroll?: { dir: ScrollDir; amount: number } }
  | { kind: "open"; name: string; label: string; front: boolean };

/** The last scroll, so "再来一点" can repeat it within REPEAT_MS. */
export interface LastScroll {
  dir: ScrollDir;
  amount: number;
  at: number;
}
export const REPEAT_MS = 15000;

const FILLER = /^(请|麻烦|帮我|给我|你|就|再帮我)+|(一下|吧|呢|啊|哈|呀|了|谢谢)+$/g;

function clean(text: string): string {
  let t = text.trim().replace(/[。！？!?，,、\s]+/g, "").toLowerCase();
  for (let i = 0; i < 3; i++) t = t.replace(FILLER, "");
  return t;
}

const key = (k: string, mods: string[] = []): Step => (mods.length ? { key: k, mods } : { key: k });

const KEYS: [RegExp, Step, string, string][] = [
  [/^(切换到)?下一个?标签页?$|^(switchto|goto)?(the)?nexttab$/, key("tab", ["ctrl"]), "下一个标签", "next tab"],
  [/^(切换到)?上一个?标签页?$|^(switchto|goto)?(the)?previoustab$/, key("tab", ["ctrl", "shift"]), "上一个标签", "previous tab"],
  [/^新建?(一个)?标签页?$|^开(一个)?新标签页?$|^(open)?(a)?newtab$/, key("t", ["cmd"]), "新建标签", "new tab"],
  [/^放大(一点|一些|点)?$|^zoomin$/, key("=", ["cmd"]), "放大", "zoom in"],
  [/^缩小(一点|一些|点)?$|^zoomout$/, key("-", ["cmd"]), "缩小", "zoom out"],
  [/^(恢复|还原)(原始|实际|默认)?大小$|^实际大小$|^(actualsize|resetzoom)$/, key("0", ["cmd"]), "实际大小", "actual size"],
  [/^刷新(页面|网页)?$|^(refresh|reload)(the)?(page)?$/, key("r", ["cmd"]), "刷新", "refresh"],
  [/^全选(文字|内容|全部)?$|^选中全部(文字|内容)?$|^selectall$/, key("a", ["cmd"]), "全选", "select all"],
  [/^(撤销|撤回上一步)$|^undo(that)?$/, key("z", ["cmd"]), "撤销", "undo"],
  [/^(后退|返回上一页)$|^(goback|back)$/, key("[", ["cmd"]), "后退", "back"],
  [/^前进$|^(goforward|forward)$/, key("]", ["cmd"]), "前进", "forward"],
  [/^(按)?(回车|回车键|enter|return)$|^press(enter|return)$/, key("return"), "回车", "Return"],
  [/^(按)?(esc|escape|退出键)$|^press(esc|escape)$/, key("escape"), "Esc", "Esc"],
  [/^(按)?tab(键)?$|^presstab$/, key("tab"), "Tab", "Tab"],
];

/** Keys that mean something only in one app. PowerPoint's slide show window shows no elements at all, so "下一页"
 *  went to Codex and took a minute without knowing whether it worked (2026-12-26). */
const APP_KEYS: [RegExp, RegExp, Step, string, string][] = [
  [/powerpoint/i, /^(翻到)?(下一?页|下一张(幻灯片|片子)?|下一个幻灯片|往后翻(一页)?|翻页)$|^(goto)?(the)?next(slide|page)$/, key("right"), "下一页", "next slide"],
  [/powerpoint/i, /^(翻到|回到)?(上一?页|上一张(幻灯片|片子)?|上一个幻灯片|往前翻(一页)?)$|^(goto)?(the)?previous(slide|page)$/, key("left"), "上一页", "previous slide"],
  [/powerpoint/i, /^(结束|退出|停止|关掉|关闭)(幻灯片)?(放映|播放|演示)$|^(end|stop|exit)(the)?(slideshow|presentation)$/, key("escape"), "结束放映", "end the slide show"],
];

const SCROLL = /^(往|向)?(下|上|左|右)(滚|翻|滑|拉)(动)?(一点|一些|点|一页|到底|到头|到顶)?$/;
const REPEAT = /^(再来一次|再来一点|再滚一点|再(往下|往上)?滚|继续滚|再来|多一点|还要|again|more|abitmore|alittlemore|scrollmore|keepscrolling)$/;
/** English scrolling after clean(): "scroll down a bit" → "scrolldownabit". */
const SCROLL_EN = /^scroll(down|up|left|right)(alittle|abit|apage|tothebottom|tothetop|alltheway)?$/;
const OPEN = /^(打开|启动|运行|open|launch|start)([\p{L}\p{N} .\-]{1,24})$/u;
/** "打开" followed by a sequence of actions is not an instant command. */
const COMPOUND = /然后|并且|再|接着|之后|里的|里面|中的|文件|文件夹|网址|网站|设置里/;

const DIR: Record<string, ScrollDir> = { 下: "down", 上: "up", 左: "left", 右: "right" };

export function parseInstant(text: string, last: LastScroll | null = null, now = Date.now(), app = ""): Instant | null {
  const t = clean(text);
  if (!t || t.length > 30) return null;
  for (const [a, re, step, zh, en] of APP_KEYS) if (a.test(app) && re.test(t)) return { kind: "steps", steps: [step], label: tr(zh, en) };
  for (const [re, step, zh, en] of KEYS) if (re.test(t)) return { kind: "steps", steps: [step], label: tr(zh, en) };

  const se = SCROLL_EN.exec(t);
  if (se) {
    const dir = se[1] as ScrollDir;
    const amount = /tothe|alltheway/.test(se[2] ?? "") ? 1 : se[2] === "apage" ? 0.25 : se[2] ? 0.07 : 0.15;
    return { kind: "steps", steps: [{ scroll: dir, amount }], label: tr(`向${({ down: "下", up: "上", left: "左", right: "右" } as const)[dir]}滚动`, `scroll ${dir}`), scroll: { dir, amount } };
  }
  const s = SCROLL.exec(t);
  if (s) {
    const dir = DIR[s[2]!]!;
    const amount = s[5] === "到底" || s[5] === "到头" || s[5] === "到顶" ? 1 : s[5] === "一页" ? 0.25 : s[5] ? 0.07 : 0.15;
    return { kind: "steps", steps: [{ scroll: dir, amount }], label: tr(`向${s[2]}滚动`, `scroll ${dir}`), scroll: { dir, amount } };
  }

  if (REPEAT.test(t) && last && now - last.at <= REPEAT_MS) {
    const dir = /往上/.test(t) ? "up" : /往下/.test(t) ? "down" : last.dir;
    const amount = /一点|多一点/.test(t) ? Math.max(0.04, last.amount / 2) : last.amount;
    return { kind: "steps", steps: [{ scroll: dir, amount }], label: tr("再滚一点", "scroll a bit more"), scroll: { dir, amount } };
  }

  // Use the raw text for the name (clean() lower-cases it): "打开 Safari" → "Safari".
  const o = OPEN.exec(t);
  if (o && !COMPOUND.test(o[2]!)) {
    const raw = text.trim().replace(/[。！？!?，,、]+$/g, "");
    const m = /(打开|启动|运行|open|launch|start)\s*(.+)$/i.exec(raw);
    const name = (m?.[2] ?? o[2]!).replace(/(一下|吧|应用|app)$/i, "").replace(/^(the|my)\s+/i, "").replace(/\s+in\s+the\s+background$/i, "").replace(/\s+(app|application)$/i, "").trim();
    // "打开 X" means the person wants to see X: in front. Only "在后台打开" / "in the background" keeps it behind.
    const front = !/后台|background|behind/i.test(text);
    // More after the app's name — "打开 Obsidian，看看昨天的日记", "Open Safari and go to…", "打开 Teams 给 Alex 发消息" — is a
    // request for the model: the rest had become part of the name, the open failed, and only then was it routed
    // (dataset/router/daily.json, 2026-12-30). App names have spaces ("Visual Studio Code"), not a comma or Chinese
    // words after one.
    if (/[，,；;：:]/.test(name) || /\s+and\s+/i.test(name) || /\s\p{Script=Han}/u.test(name)) return null;
    if (name) return { kind: "open", name, label: tr(`打开${name}`, `open ${name}`), front };
  }
  return null;
}
