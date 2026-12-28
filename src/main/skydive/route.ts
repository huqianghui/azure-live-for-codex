// Which path a request may take. Everything that can be decided from facts is decided here, in code:
// the mode, how the request arrived, what is being shared, whether the frontmost app exposes an
// accessibility list, the user's setting, and whether the app can click at all. The only judgement
// left to a model is the user's intent, and the model may only pick from `allowed`.
//
//   click       gpt-realtime lists the steps: elements to press (from the accessibility list), text to
//               type, keys; the app performs them on the elements themselves, never by screen position
//   liveCoords  GPT-Live says where to click in the shared frame; the app clicks there
//   codex       hand the request to Codex (files, commands, multi-app or judgement-heavy work)
//   answer      not an action: GPT-Live just answers
//
// Spike data behind the order of preference: docs/MODEL-CHOICE.md (S8, S9, S10b, S10c).
// The act mode (gate.ts) narrows this further: background has no GPT-Live pointing (it needs the real
// pointer), guide never hands work to Codex (Codex would act).
import { modeRules, type ActMode } from "./gate";
import { tr } from "../../shared/i18n";

export type RouteOption = "click" | "liveCoords" | "codex" | "answer";
export type RouteSetting = "auto" | "live" | "codex";

export interface RouteInput {
  /** Skydive mode is on (only Skydive may operate the desktop). */
  skydive: boolean;
  /** How the request arrived: spoken (GPT-Live's input transcript) or typed in the composer. */
  input: "voice" | "text";
  /** What is being shared with GPT-Live. A camera is not a screen. */
  sharing: "none" | "camera" | "window" | "desktop";
  /** Pressable elements with a name in the frontmost app, or null when it could not be read. */
  axElements: number | null;
  /** The focused element accepts typing (a document, a text field): text can be entered without a list. */
  axEditable?: boolean;
  /** The user's Skydive routing setting. */
  setting: RouteSetting;
  /** The app can act by itself: fast click on, executor built, Accessibility granted. */
  canAct: boolean;
  /** A gpt-realtime deployment is configured. */
  realtime: boolean;
  /** Act mode; background when absent. */
  mode?: ActMode;
}

export interface Route {
  allowed: RouteOption[];
  /** Who picks among `allowed`: gpt-realtime (silent tool call), GPT-Live (as today), or nobody (one option). */
  chooser: "realtime" | "live" | "none";
  /** Where the request text comes from. */
  requestFrom: "transcript" | "typed";
  /** Short Chinese reason, for the log and the Skydive capsule. */
  reason: string;
}

/** Fewer named elements than this and the list is not worth trusting (a window with only its title-bar buttons). */
export const MIN_AX_ELEMENTS = 4;

export function route(r: RouteInput): Route {
  const requestFrom = r.input === "voice" ? "transcript" : "typed";
  const done = (allowed: RouteOption[], reason: string, chooser?: Route["chooser"]): Route => ({
    allowed,
    chooser: chooser ?? (allowed.length === 1 ? "none" : "live"),
    requestFrom,
    reason,
  });

  if (!r.skydive) return done(["answer", "codex"], tr("普通模式：Live 回答，需要本机操作时交给 Codex", "Normal mode: Live answers; local work goes to Codex"));
  if (r.setting === "codex" && r.mode !== "guide") return done(["codex"], tr("设置为总是交给 Codex", "Set to always hand to Codex"));

  // No mode given: the behaviour before act modes existed (drive), which the older tests describe.
  const rules = modeRules(r.mode ?? "drive");
  const screen = r.sharing === "window" || r.sharing === "desktop";
  const axOk = (r.axElements !== null && r.axElements >= MIN_AX_ELEMENTS) || Boolean(r.axEditable);
  const coords = r.canAct && screen && rules.liveCoords;
  const codex = (o: RouteOption[]) => (r.mode === "guide" ? o.filter((x) => x !== "codex") : o);

  if (r.mode === "guide" && r.setting === "codex") return done(["answer"], tr("引导模式不交给 Codex：Live 讲解", "Guide mode never hands to Codex: Live explains"));
  if (r.setting === "auto" && r.realtime && r.canAct && axOk) {
    // Named elements: gpt-realtime picks silently. Unnamed visible targets can still go to GPT-Live.
    const allowed: RouteOption[] = codex(coords ? ["click", "liveCoords", "codex", "answer"] : ["click", "codex", "answer"]);
    const why = r.axElements !== null && r.axElements >= MIN_AX_ELEMENTS ? tr("当前应用有辅助功能名单：静默操作", "The app has an accessibility list: acting silently") : tr("焦点在可输入的位置：静默输入", "The focus is where text can go: typing silently");
    return done(allowed, why, "realtime");
  }
  if (coords) {
    const why =
      r.setting === "live" ? tr("设置为由 Live 念坐标", "Set to Live pointing")
      : !r.realtime ? tr("未配置 gpt-realtime：由 Live 念坐标", "No gpt-realtime configured: Live points")
      : tr("当前应用没有可用的辅助功能名单：由 Live 念坐标", "The app has no usable accessibility list: Live points");
    return done(codex(["liveCoords", "codex", "answer"]), why);
  }
  const why =
    !r.canAct ? tr("快速点击未开启或没有辅助功能权限：交给 Codex", "Fast actions are off or Accessibility is not allowed: handed to Codex")
    : screen && !rules.liveCoords ? tr(`${rules.label}模式不动真实指针：交给 Codex`, `${rules.label} mode never uses the real pointer: handed to Codex`)
    : r.sharing === "camera" ? tr("共享的是摄像头，不是屏幕：交给 Codex", "The camera is shared, not the screen: handed to Codex")
    : tr("没有共享屏幕，也没有辅助功能名单：交给 Codex", "No shared screen and no accessibility list: handed to Codex");
  if (r.mode === "guide") return done(["answer"], tr("引导模式：没有可指的元素，由 Live 讲解", "Guide mode: nothing to point at; Live explains"));
  return done(["codex", "answer"], why);
}

// ---- the realtime side: only the allowed options become tools -------------------------------------

const TOOL: Record<Exclude<RouteOption, "answer">, object> = {
  click: {
    type: "function",
    name: "act",
    description: "按顺序操作界面：按下名单里的元素、在当前焦点输入文字、按回车等按键。只用于名单里有的元素。",
    parameters: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          description: "依次执行的步骤",
          items: {
            type: "object",
            properties: {
              press: { type: "string", description: "要按下的元素名，必须取自名单" },
              type: { type: "string", description: "要输入的文字" },
              replace: { type: "boolean", description: "和 type 一起用：true 表示先清空输入框原有内容再输入（“改成”“换成”）" },
              menu: { type: "string", description: "执行一条菜单命令，路径必须原样取自菜单命令名单（如 Insert > Table...）" },
              pick: { type: "string", description: "在刚输入的搜索框下方弹出的建议里，点名字是这个的一项（找名单里没有的人）" },
              choose: { type: "string", description: "在下拉框里选这一项（如 金额、Largest to Smallest），和 in 一起用" },
              in: { type: "string", description: "和 choose 一起用：下拉框的名字，必须取自名单（AXPopUpButton / AXComboBox）" },
              goto: { type: "string", description: "仅 Excel：跳到单元格或选中区域，填地址（如 A2、B4、A1:B3），应用会用 Go To 一步做完" },
              key: { type: "string", enum: ["return", "tab", "escape"] },
            },
          },
        },
      },
      required: ["steps"],
    },
  },
  liveCoords: {
    type: "function",
    name: "point_visually",
    description: "要点的东西名单里没有（例如“那个蓝色按钮”），需要看画面才能找到。",
    parameters: { type: "object", properties: { what: { type: "string", description: "用户要点的东西" } }, required: ["what"] },
  },
  codex: {
    type: "function",
    name: "handoff",
    description: "需要读文件、跑命令、跨多个应用，或者要先判断再操作的请求。",
    parameters: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"] },
  },
};
const ANSWER_TOOL = {
  type: "function",
  name: "not_an_action",
  description: "不是操作请求（提问、闲聊、确认），由语音助手直接回答。用户问的是这个应用里的内容（几点、在哪、有几个、谁发的、写的是什么），而答案就在名单的文字里：把答案写在 reply 里。",
  parameters: { type: "object", properties: { reply: { type: "string", description: "从名单文字里找到的答案，用用户的语言，一两句话；不是关于应用内容的问题就不填" } } },
};

/** Tools for gpt-realtime for this route; empty unless gpt-realtime is the chooser. */
export function realtimeTools(rt: Route): object[] {
  if (rt.chooser !== "realtime") return [];
  return rt.allowed.map((o) => (o === "answer" ? ANSWER_TOOL : TOOL[o]));
}

export type ScrollDir = "up" | "down" | "left" | "right";
/** One step for the helper's axact. The model may only produce press / type / return-tab-escape; the
 *  instant commands (instant.ts) add keys with modifiers and scrolling. */
export type Step =
  | { press: string }
  | { type: string; replace?: boolean }
  | { key: string; mods?: string[] }
  | { scroll: ScrollDir; amount?: number }
  /** Click the entry naming this in the suggestion list under the box just typed in (Teams' people search). */
  | { pick: string }
  /** A check, not an action: the window must now show this name (added by the app after every pick). */
  | { expect: string }
  /** A menu command by its path ("Insert > Table..."), taken from the app's own menu bar. */
  | { menu: string }
  /** Excel only: go to a cell or select a range (Edit > Find > Go To..., address, Return — done by the helper). */
  | { goto: string }
  /** Choose an entry of a pop-up button / combo box from the list (Excel's Sort dialog: column, order). */
  | { choose: string; in: string };

export type RealtimeDecision =
  | { kind: "click"; steps: Step[] }
  | { kind: "liveCoords"; what: string }
  | { kind: "codex"; reason: string }
  | { kind: "answer"; reply?: string }
  | { kind: "invalid"; why: string };

/** Turn gpt-realtime's tool call into a decision, refusing anything outside the route. */
export function decide(rt: Route, call: { name: string; arguments: string }): RealtimeDecision {
  let args: Record<string, unknown> = {};
  try {
    args = call.arguments ? (JSON.parse(call.arguments) as Record<string, unknown>) : {};
  } catch {
    return { kind: "invalid", why: tr("参数不是 JSON", "arguments are not JSON") };
  }
  const byName: Record<string, RouteOption> = { act: "click", point_visually: "liveCoords", handoff: "codex", not_an_action: "answer" };
  const opt = byName[call.name];
  if (!opt || !rt.allowed.includes(opt)) return { kind: "invalid", why: tr(`不允许的选项：${call.name}`, `option not allowed: ${call.name}`) };
  if (opt === "click") {
    const raw = Array.isArray(args.steps) ? (args.steps as Record<string, unknown>[]) : [];
    const steps: Step[] = [];
    for (const x of raw) {
      if (typeof x?.press === "string" && x.press) steps.push({ press: x.press });
      else if (typeof x?.type === "string" && x.type) steps.push(x.replace === true ? { type: x.type, replace: true } : { type: x.type });
      else if (x?.key === "return" || x?.key === "tab" || x?.key === "escape") steps.push({ key: x.key });
      // A pick is always followed by a check that the window now shows that name: nothing is typed into a chat
      // the app did not verify (Teams 2026-12-24).
      else if (typeof x?.pick === "string" && x.pick) steps.push({ pick: x.pick }, { expect: x.pick });
      else if (typeof x?.menu === "string" && x.menu) steps.push({ menu: x.menu });
      else if (typeof x?.goto === "string" && x.goto.trim()) steps.push({ goto: x.goto.trim() });
      else if (typeof x?.choose === "string" && x.choose && typeof x?.in === "string" && x.in) steps.push({ choose: x.choose, in: x.in });
      else return { kind: "invalid", why: tr("步骤格式不对", "malformed steps") };
    }
    return steps.length ? { kind: "click", steps } : { kind: "invalid", why: tr("没有给出步骤", "no steps given") };
  }
  if (opt === "liveCoords") return { kind: "liveCoords", what: String(args.what ?? "") };
  if (opt === "codex") return { kind: "codex", reason: String(args.reason ?? "") };
  const reply = typeof args.reply === "string" ? args.reply.trim() : "";
  return reply ? { kind: "answer", reply } : { kind: "answer" };
}

/** Every element to press must be in the accessibility list, every menu command in the menu list; else no step runs. */
export function checkClick(steps: Step[], names: string[], menus: string[] = []): { ok: true } | { ok: false; unknown: string[] } {
  const known = new Set(names), menu = new Set(menus);
  const unknown = steps.flatMap((s) => ("press" in s && !known.has(s.press) ? [s.press] : "choose" in s && !known.has(s.in) ? [s.in] : "menu" in s && !menu.has(s.menu) ? [s.menu] : []));
  return unknown.length ? { ok: false, unknown } : { ok: true };
}
