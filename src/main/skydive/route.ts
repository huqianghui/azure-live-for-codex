// Which path a request may take. Everything that can be decided from facts is decided here, in code:
// the mode, how the request arrived, what is being shared, whether the frontmost app exposes an
// accessibility list, the user's setting, and whether the app can click at all. The only judgement
// left to a model is the user's intent, and the model may only pick from `allowed`.
//
//   click       gpt-realtime names the elements to press (from the accessibility list); the app presses
//   liveCoords  GPT-Live says where to click in the shared frame; the app clicks there
//   codex       hand the request to Codex (files, commands, multi-app or judgement-heavy work)
//   answer      not an action: GPT-Live just answers
//
// Spike data behind the order of preference: docs/MODEL-CHOICE.md (S8, S9, S10b, S10c).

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
  /** The user's Skydive routing setting. */
  setting: RouteSetting;
  /** The app can act by itself: fast click on, executor built, Accessibility granted. */
  canAct: boolean;
  /** A gpt-realtime deployment is configured. */
  realtime: boolean;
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

  if (!r.skydive) return done(["answer", "codex"], "普通模式：Live 回答，需要本机操作时交给 Codex");
  if (r.setting === "codex") return done(["codex"], "设置为总是交给 Codex");

  const screen = r.sharing === "window" || r.sharing === "desktop";
  const axOk = r.axElements !== null && r.axElements >= MIN_AX_ELEMENTS;
  const coords = r.canAct && screen;

  if (r.setting === "auto" && r.realtime && r.canAct && axOk) {
    // Named elements: gpt-realtime picks silently. Unnamed visible targets can still go to GPT-Live.
    const allowed: RouteOption[] = coords ? ["click", "liveCoords", "codex", "answer"] : ["click", "codex", "answer"];
    return done(allowed, "当前应用有辅助功能名单：静默点击", "realtime");
  }
  if (coords) {
    const why =
      r.setting === "live" ? "设置为由 Live 念坐标"
      : !r.realtime ? "未配置 gpt-realtime：由 Live 念坐标"
      : "当前应用没有可用的辅助功能名单：由 Live 念坐标";
    return done(["liveCoords", "codex", "answer"], why);
  }
  const why =
    !r.canAct ? "快速点击未开启或没有辅助功能权限：交给 Codex"
    : r.sharing === "camera" ? "共享的是摄像头，不是屏幕：交给 Codex"
    : "没有共享屏幕，也没有辅助功能名单：交给 Codex";
  return done(["codex", "answer"], why);
}

// ---- the realtime side: only the allowed options become tools -------------------------------------

const TOOL: Record<Exclude<RouteOption, "answer">, object> = {
  click: {
    type: "function",
    name: "click",
    description: "按顺序按下界面元素。只用于给出的元素名单里有的元素。",
    parameters: {
      type: "object",
      properties: { targets: { type: "array", items: { type: "string" }, description: "元素名，必须取自名单" } },
      required: ["targets"],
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
  description: "不是操作请求（提问、闲聊、确认），由语音助手直接回答。",
  parameters: { type: "object", properties: {} },
};

/** Tools for gpt-realtime for this route; empty unless gpt-realtime is the chooser. */
export function realtimeTools(rt: Route): object[] {
  if (rt.chooser !== "realtime") return [];
  return rt.allowed.map((o) => (o === "answer" ? ANSWER_TOOL : TOOL[o]));
}

export type RealtimeDecision =
  | { kind: "click"; targets: string[] }
  | { kind: "liveCoords"; what: string }
  | { kind: "codex"; reason: string }
  | { kind: "answer" }
  | { kind: "invalid"; why: string };

/** Turn gpt-realtime's tool call into a decision, refusing anything outside the route. */
export function decide(rt: Route, call: { name: string; arguments: string }): RealtimeDecision {
  let args: Record<string, unknown> = {};
  try {
    args = call.arguments ? (JSON.parse(call.arguments) as Record<string, unknown>) : {};
  } catch {
    return { kind: "invalid", why: "参数不是 JSON" };
  }
  const byName: Record<string, RouteOption> = { click: "click", point_visually: "liveCoords", handoff: "codex", not_an_action: "answer" };
  const opt = byName[call.name];
  if (!opt || !rt.allowed.includes(opt)) return { kind: "invalid", why: `不允许的选项：${call.name}` };
  if (opt === "click") {
    const t = Array.isArray(args.targets) ? args.targets.filter((x): x is string => typeof x === "string") : [];
    return t.length ? { kind: "click", targets: t } : { kind: "invalid", why: "没有给出要点的元素" };
  }
  if (opt === "liveCoords") return { kind: "liveCoords", what: String(args.what ?? "") };
  if (opt === "codex") return { kind: "codex", reason: String(args.reason ?? "") };
  return { kind: "answer" };
}

/** Every target must be in the accessibility list; otherwise nothing is pressed. */
export function checkClick(targets: string[], names: string[]): { ok: true } | { ok: false; unknown: string[] } {
  const known = new Set(names);
  const unknown = targets.filter((t) => !known.has(t));
  return unknown.length ? { ok: false, unknown } : { ok: true };
}
