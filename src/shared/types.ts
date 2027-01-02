import type { Lang, LangSetting } from "./i18n";
// Types shared by the main process, preload and renderer.
// The renderer never sees credentials: nothing in here carries the Azure key.

/** fullAccess: Codex's danger-full-access sandbox — it runs commands and writes files anywhere without asking; what
 *  cannot be undone (send, delete, pay, log in) is still asked by the app before the request reaches Codex. */
export type SandboxMode = "readOnly" | "workspaceWrite" | "fullAccess";

export interface Settings {
  /** Azure GPT-Live deployment used for voice + video. */
  liveModel: string;
  /** Voice-only fallback deployment, offered when video negotiation fails. */
  fallbackLiveModel: string;
  /** GPT-Live output voice API name. */
  voice: string;
  /** Codex model id (from `model/list`). Empty string = Codex default. */
  codexModel: string;
  /** "auto" or one of the model's supported reasoning efforts. */
  effort: string;
  sandbox: SandboxMode;
  /** Working directory for new Codex threads. */
  workspace: string | null;
  /** Attach a still frame of the shared source to delegated tasks. */
  sendKeyframes: boolean;
  /** Override for the codex binary; empty = auto-detect. */
  codexPath: string;
  /** Let Codex operate desktop apps (computer use via its own tools), still behind approvals. */
  allowComputerUse: boolean;
  /** Codex model for Skydive's executor thread; empty = same as codexModel. */
  skydiveModel: string;
  /** Reasoning effort for Skydive's executor turns (clamped to what the model supports). */
  skydiveEffort: string;
  /** Pause the current Skydive action when the user moves the mouse. */
  skydiveMouseTakeover: boolean;
  /** Skydive fast channel: GPT-Live says where to click and the app clicks (needs Accessibility). */
  skydiveDirectClick: boolean;
  /** SkyLive works in the app full screen (on by default): the app it works in goes full screen when a request comes,
   *  the capsule floats above it, and the window is put back when SkyLive stops (docs/SPIKE-screen-reading.md). */
  skydiveFullScreen: boolean;
  /** Global shortcut that starts and stops Skydive (Control+Space as in Codex; it is also macOS's input-source switch). */
  skydiveShortcut: string;
  /** Skydive routing: auto (code decides, docs/MODEL-CHOICE.md §5), always GPT-Live pointing, or always Codex. */
  skydiveRoute: "auto" | "live" | "codex";
  /** Azure deployment for silent acting (gpt-realtime family, text output); empty = off. */
  skydiveRealtimeModel: string;
  /** The planner loop (freefall's design: screenshot + numbered elements, one command per line, gate, settle) acts
   *  for every request that is not an instant command; off: the older one-shot silent acting. */
  skydivePlanner: boolean;
  /** Azure deployment for the planner (Responses API with images). */
  skydivePlannerModel: string;
  /** Azure deployment for harder app work the router sends to the planner loop (router.ts "strong"): reading an app's
   *  data and acting on it, two apps, several files, editing a project file — where terra took many turns. */
  skydiveStrongModel: string;
  /** Keep each Azure Live conversation on this Mac (Settings → Data and privacy; on by default). */
  saveConversations: boolean;
  /** Keep one line per request with the log lines it set off (requests.jsonl in the app's data folder; on by default). */
  saveRequests: boolean;
  /** The check before the planner's done is believed (src/main/planner/checker.ts): "decider" asks the decision model
   *  first and the planner model only when it is not clear (the planner model alone when no decider key is set);
   *  "model" the planner model only; "off" no check. */
  skydiveDoneCheck: "decider" | "model" | "off";
  /** Who checks whether a task is done, in turn (src/main/main.ts doneDecide): "jev-luna" — Jev with the text, then
   *  gpt-6-luna with the screenshot when it is not sure (default); "decision-luna" — the decision model with the text,
   *  then gpt-6-luna; "decision-decision" — the decision model with the text, then with the screenshot; "decision-image" — the
   *  decision model with the screenshot at once. Jev or the decision model stands in when the first gives no answer;
   *  the planner model decides when no one is sure. */
  skydiveDoneCheckChain: "decision-luna" | "jev-luna" | "decision-decision" | "decision-image";
  /** Who takes a request in Skydive (src/main/skydive/router.ts): "auto" — rules, then the decision model, pick gpt-live
   *  (answer), gpt-realtime (one step), the planner loop or Codex; "planner" — every request to the planner loop. */
  skydiveRouter: "auto" | "planner";
  /** The decision model (TypeSafe System One, e.g. Jev) and its API base. The key is the TYPESAFE_API_KEY environment
   *  variable, never stored by the app. */
  /** Where the decision model is (src/main/skydive/decider.ts): TypeSafe's Jev, Microsoft-Decision in a Foundry
   *  resource, or the Azure OpenAI Decisions API (gpt-6-luna). The Azure ones also see the screenshot at the done check. */
  skydiveDeciderProvider: "typesafe" | "azure-decision" | "azure-openai";
  /** The environment variable holding its key; "" = the provider's default (TYPESAFE_API_KEY, AZURE_DECISION_API_KEY,
   *  AZURE_OPENAI_API_KEY). The key itself is never stored. */
  skydiveDeciderKeyEnv: string;
  skydiveDeciderModel: string;
  skydiveDeciderBaseUrl: string;
  /** How Skydive acts: background (default: the app in use stays in front, the pointer is not used), drive (real
   *  pointer and keyboard, the app is brought to the front), dryRun (show the steps, do nothing), guide (point, never act). */
  skydiveActMode: SkydiveActMode;
  /** Per-app notes (app name → up to 5 notes), sent only while that app is being operated (src/shared/notes.ts). */
  skydiveAppNotes: Record<string, string[]>;
  /** Apps the person uses as web pages: name → https address (settings.json on this Mac; src/main/skydive/webApps.ts). */
  webApps: Record<string, string>;
  /** Black out password manager windows in shared desktop frames and keyframes. */
  maskPasswordApps: boolean;
  /** Which backend works on delegated tasks: auto (documents → Claude, code → Codex), or always one of them.
   *  "让 Claude / 用 Codex" in the request always wins. */
  backend: "auto" | "codex" | "claude";
  /** App language: interface, conversation messages, what GPT-Live is asked to say. "system" follows macOS. */
  language: LangSetting;
}

export type SkydiveActMode = "background" | "drive" | "dryRun" | "guide";

/** Guide mode: where to look, in points relative to the overlay's display (top-left origin). */
export interface OverlayMark {
  kind: "box" | "point";
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  note: string;
}

/**
 * GPT-Live voices only: `marin` (default), `cedar` and the voice table in OpenAI's "Managing GPT-Live
 * sessions". A voice is listed only after scripts/check-voices.mjs heard it speak on the owner's Azure
 * gpt-live-1.2 deployment (decoded audio audible and words in the transcript). The older Realtime voices
 * (alloy, ash, ballad, coral, echo, sage, shimmer, verse) are not GPT-Live voices and are left out even
 * though Azure accepts the names. OpenAI's API added ten voices in 1.2, two of them Mandarin (`tanyang`,
 * `bailin`), but the owner's Azure deployment rejected all ten on 2026-12-22 (HTTP 400 "Invalid voice"),
 * so they are not listed. Every listed voice speaks Chinese with an accent of its own — use 试听 to choose.
 */
export const VOICE_CANDIDATES: VoiceOption[] = [
  { id: "marin", label: "Marin", note: "默认" },
  { id: "cedar", label: "Cedar", note: "" },
  { id: "pearl", label: "Pearl", note: "英语 · 澳大利亚 · 女声" },
  { id: "quartz", label: "Quartz", note: "英语 · 澳大利亚 · 女声（合成）" },
  { id: "ripple", label: "Ripple", note: "英语 · 澳大利亚 · 男声" },
  { id: "halo", label: "Halo", note: "英语 · 英国 · 女声" },
  { id: "vesper", label: "Vesper", note: "英语 · 英国 · 男声" },
  { id: "willow", label: "Willow", note: "英语 · 爱尔兰 · 女声" },
  { id: "stone", label: "Stone", note: "英语 · 爱尔兰 · 男声" },
  { id: "gleam", label: "Gleam", note: "英语 · 北美 · 女声" },
  { id: "meridian", label: "Meridian", note: "英语 · 北美 · 男声" },
  { id: "bossa", label: "Bossa", note: "葡萄牙语 · 巴西 · 女声" },
  { id: "tempo", label: "Tempo", note: "葡萄牙语 · 巴西 · 男声" },
  { id: "beacon", label: "Beacon", note: "英语 · 菲律宾 · 男声（合成）" },
  { id: "delta", label: "Delta", note: "英语 · 美国南部 · 女声（合成）" },
  { id: "cinder", label: "Cinder", note: "英语 · 美国南部 · 男声（合成）" },
  { id: "calandria", label: "Calandria", note: "西班牙语 · 阿根廷 · 女声" },
  { id: "compas", label: "Compás", note: "西班牙语 · 阿根廷 · 男声" },
  { id: "hornero", label: "Hornero", note: "西班牙语 · 阿根廷 · 男声" },
  { id: "luciernaga", label: "Luciérnaga", note: "西班牙语 · 墨西哥 · 女声" },
  { id: "destello", label: "Destello", note: "西班牙语 · 墨西哥 · 男声" },
  { id: "nuri", label: "Nuri", note: "德语 · 女声" },
  { id: "juni", label: "Juni", note: "德语 · 女声" },
  { id: "flitz", label: "Flitz", note: "德语 · 男声" },
  { id: "brise", label: "Brise", note: "法语 · 女声" },
  { id: "sillage", label: "Sillage", note: "法语 · 男声" },
  { id: "nira", label: "Nira", note: "印地语 · 女声" },
  { id: "harema", label: "Harema", note: "日语 · 女声" },
  { id: "shida", label: "Shida", note: "日语 · 男声" },
  { id: "noeul", label: "Noeul", note: "韩语 · 女声" },
];

/** Suggested deployments for Skydive's silent acting (S10b/S10c/S11 measured both); any name can be typed. */
export const REALTIME_MODEL_CANDIDATES: { id: string; note: string }[] = [
  { id: "gpt-realtime-2.1", note: "默认：S11 实测 309/310" },
  { id: "gpt-realtime-2.1-mini", note: "更便宜：S10b 合成按键盘 10/10、连点 9/10，真实应用未测" },
];

export interface ModelOption {
  id: string;
  model: string;
  displayName: string;
  isDefault: boolean;
  defaultEffort: string;
  efforts: string[];
}

export type CodexStatus = "stopped" | "starting" | "ready" | "restarting" | "error";

export interface EnvironmentInfo {
  codexPath: string | null;
  codexVersion: string | null;
  azureHost: string | null;
  /** Presentation mode (--alc-demo): no resource name, no project or thread titles on screen. */
  demo?: boolean;
  azureKeyEnv: string;
  hasAzureKey: boolean;
  /** TYPESAFE_API_KEY is set (the decision model's key). */
  hasDeciderKey?: boolean;
  deciderKeyEnv?: string;
  deciderInUse?: { provider: "typesafe" | "azure-decision" | "azure-openai"; model: string; images: boolean; fallback: "typesafe" | null } | null;
  codexProvider: string | null;
  problems: string[];
}

export type LiveStatus = "idle" | "connecting" | "connected" | "closing" | "error";

export type ShareKind = "none" | "camera" | "window" | "screen";

export interface ShareState {
  kind: ShareKind;
  label: string | null;
  /** The camera is on next to the shared screen, and how they share the picture (src/shared/layout.ts). */
  camera?: boolean;
  /** The camera is on (alone or with the screen). */
  cameraOn?: boolean;
  layout?: "pip" | "side" | "single";
  main?: "screen" | "camera";
  /** Captured video size, used to map Skydive's frame coordinates back to the screen. */
  srcW?: number;
  srcH?: number;
}

/** A saved Azure Live conversation (src/main/conversations.ts): its words, and its tasks as lines. */
export interface ConversationEntry { role: "user" | "assistant" | "system"; text: string }
export interface ConversationSummary { id: string; title: string; startedAt: number; endedAt: number; turns: number }
export interface ConversationRecord extends ConversationSummary { entries: ConversationEntry[] }
/** A Codex thread's history, read to be looked at (thread/read with its turns). */
export interface ThreadHistory { id: string; name: string | null; cwd: string | null; entries: ConversationEntry[] }

export interface TranscriptEntry {
  id: number;
  role: "user" | "assistant" | "system";
  text: string;
  startMs: number;
  endMs: number;
  /** Set on the placeholder entry that marks where a Codex task started in the conversation. */
  taskId?: string;
}

export type TaskStatus = "preparing" | "running" | "completed" | "interrupted" | "failed";

export interface TaskStep {
  at: number;
  kind: "command" | "message" | "file" | "tool" | "steer" | "info" | "approval";
  text: string;
  done: boolean;
}

export interface TaskView {
  id: string;
  liveSessionId: string | null;
  delegationIds: string[];
  threadId: string | null;
  turnId: string | null;
  request: string;
  status: TaskStatus;
  model: string;
  effort: string;
  steps: TaskStep[];
  finalText: string;
  spokenSummary: string;
  error: string | null;
  startedAt: number;
  endedAt: number | null;
  steers: string[];
  keyframe: boolean;
}

export interface ApprovalView {
  requestId: string | number;
  kind: "command" | "fileChange" | "permissions" | "mcp";
  title: string;
  detail: string;
  /** Codex offers "allow for this session" for this request. */
  canAllowSession: boolean;
  /** Risk level reported by Codex for MCP tool calls (e.g. "low"). */
  risk: string | null;
  /** Groups requests that one "allow for session" answer covers (connector or command kind). */
  groupKey: string | null;
}

export interface ThreadSummary {
  id: string;
  cwd: string | null;
  name: string | null;
  updatedAt: number | null;
  source: string | null;
}

export type SkydivePhase = "idle" | "starting" | "ready" | "acting" | "blocked" | "error";

export interface SkydiveState {
  active: boolean;
  phase: SkydivePhase;
  message: string | null;
  model: string | null;
  threadId: string | null;
  /** Who holds the desktop when Skydive cannot take it. */
  leaseHolder: string | null;
  /** Fast channel state: "on", or why it is off. */
  directClick?: "on" | "needs-permission" | "off" | "unavailable";
  /** Steps that cannot be undone, waiting for the user's yes (capsule buttons or a spoken 确认 / 取消). */
  confirm?: { text: string; expiresAt: number; /** Runs by itself at expiresAt unless cancelled (sending). */ auto?: boolean } | null;
}

export interface AppState {
  env: EnvironmentInfo;
  settings: Settings;
  /** The language in effect (settings.language resolved against the system's preferred languages). */
  lang: Lang;
  codex: {
    status: CodexStatus;
    error: string | null;
    models: ModelOption[];
    threadId: string | null;
    threadCwd: string | null;
  };
  live: {
    status: LiveStatus;
    sessionId: string | null;
    model: string | null;
    withVideo: boolean;
    error: string | null;
    usageSeconds: number;
    /** The microphone is muted in the call (the capsule shows it). */
    micMuted: boolean;
  };
  share: ShareState;
  /** SkyLive is working in an app: GPT-Live is sent black frames until its result (the preview stays real). */
  sharePaused?: boolean;
  /** The planner loop is working on a request (also while it waits for another app), for tests and the capsule. */
  plannerBusy?: boolean;
  transcript: TranscriptEntry[];
  task: TaskView | null;
  history: TaskView[];
  approvals: ApprovalView[];
  skydive: SkydiveState;
}

export interface CaptureSource {
  id: string;
  name: string;
  kind: "window" | "screen";
  thumbnail: string;
  /** For a screen: the display it is (Electron's display id), to share the one the capsule is on. */
  displayId?: string;
}

export type ApprovalDecision = "accept" | "acceptSession" | "decline";

export interface CreateSessionResult {
  ok: boolean;
  sessionId?: string;
  answerSdp?: string;
  status?: number;
  error?: string;
  /** True when the failure looks like a video negotiation problem, so the UI can offer voice-only. */
  videoRelated?: boolean;
  /** Azure rate limit (HTTP 429): seconds to wait before trying again. */
  retryAfterSec?: number;
}

/** The narrow API the preload script exposes on `window.azureLive`. */
export interface RendererApi {
  getState(): Promise<AppState>;
  saveSettings(patch: Partial<Settings>): Promise<AppState>;
  pickWorkspace(): Promise<string | null>;
  createSession(req: { sdp: string; model: string; withVideo: boolean }): Promise<CreateSessionResult>;
  liveEvent(sessionId: string, event: unknown): void;
  liveEnded(sessionId: string, reason: string): void;
  liveMic(muted: boolean): void;
  /** The picture GPT-Live receives, small, for the capsule (null: nothing shared). */
  previewFrame(dataUrl: string | null): void;
  onPreview(cb: (dataUrl: string | null) => void): () => void;
  shareChanged(share: ShareState): void;
  listCaptureSources(kind: "window" | "screen"): Promise<CaptureSource[]>;
  selectCaptureSource(id: string): Promise<void>;
  requestMediaAccess(kind: "microphone" | "camera"): Promise<boolean>;
  cancelTask(): Promise<void>;
  submitText(text: string): Promise<void>;
  respondApproval(requestId: string | number, decision: ApprovalDecision): Promise<void>;
  newThread(): Promise<void>;
  listThreads(): Promise<ThreadSummary[]>;
  listConversations(): Promise<ConversationSummary[]>;
  readConversation(id: string): Promise<ConversationRecord | null>;
  deleteConversation(id: string): Promise<void>;
  readThread(id: string): Promise<ThreadHistory | null>;
  resumeThread(id: string): Promise<{ ok: boolean; error?: string }>;
  restartCodex(): Promise<void>;
  /** Open a short realtime session on the deployment to see whether it exists and answers. */
  checkRealtime(model: string): Promise<{ ok: boolean; ms?: number; error?: string }>;
  /** One question to the decision model with made-up content, to see whether the model, base and key work. */
  checkDecider(): Promise<{ ok: boolean; ms?: number; p?: number; error?: string }>;
  onState(cb: (s: AppState) => void): () => void;
  onLiveSend(cb: (event: Record<string, unknown>) => void): () => void;
  onKeyframeRequest(cb: (reqId: string) => void): () => void;
  keyframeResult(reqId: string, dataUrl: string | null): void;
  /** Only in E2E runs (`--alc-e2e-audio=<wav>`): audio to send instead of the microphone. */
  e2eAudio(): Promise<Uint8Array | null>;
  /** Global shortcut (Control+Space): the renderer toggles voice. */
  onShortcut(cb: (name: "toggleVoice") => void): () => void;
  /** Skydive: enter / leave; the main window renderer also receives UI commands from the capsule. */
  /** `source` says who asked (logged), e.g. "capsule-esc"; a stop with no source came from a script or IPC. */
  skydive(cmd: "start" | "stop" | "toggleMic" | "showMain" | "layout" | "camera" | "confirm" | "cancelConfirm" | "fit" | "markWrong", source?: string): Promise<unknown>;
  /** Voice preview: a short audio-only session in `voice` that greets once. */
  createPreviewSession(req: { sdp: string; voice: string }): Promise<CreateSessionResult>;
  onUiCommand(cb: (cmd: UiCommand) => void): () => void;
  /** Guide mode's on-screen marks (overlay window only). */
  onOverlay(cb: (marks: OverlayMark[]) => void): () => void;
}

export type UiCommand =
  | { type: "startVoice"; shareDesktop: boolean; displayId?: string; label?: string }
  /** The screen and the camera: a layout (a voice command), or the next one (the layout button). */
  | { type: "setLayout"; layout: "pip" | "side" | "single"; main: "screen" | "camera" }
  | { type: "cycleLayout" }
  | { type: "toggleCamera" }
  /** SkyLive: the capsule was dragged to another display; the shared screen follows it. */
  | { type: "shareDisplay"; displayId: string; label: string }
  | { type: "endVoice"; reason?: "suspend" }
  | { type: "toggleMic" }
  | { type: "interrupt" }
  /** P2: black boxes over password manager windows, as fractions of the shared frame. */
  | { type: "masks"; rects: { x: number; y: number; w: number; h: number }[] }
  | { type: "sharePause"; on: boolean };

export const IPC = {
  getState: "app:getState",
  saveSettings: "app:saveSettings",
  pickWorkspace: "app:pickWorkspace",
  createSession: "live:createSession",
  liveEvent: "live:event",
  liveEnded: "live:ended",
  liveMic: "live:mic",
  livePreview: "live:preview",
  shareChanged: "live:shareChanged",
  listCaptureSources: "media:listSources",
  selectCaptureSource: "media:selectSource",
  requestMediaAccess: "media:requestAccess",
  cancelTask: "task:cancel",
  submitText: "task:submitText",
  respondApproval: "approval:respond",
  newThread: "codex:newThread",
  listThreads: "codex:listThreads",
  listConversations: "conv:list",
  readConversation: "conv:read",
  deleteConversation: "conv:delete",
  readThread: "codex:readThread",
  resumeThread: "codex:resumeThread",
  restartCodex: "codex:restart",
  checkRealtime: "skydive:checkRealtime",
  checkDecider: "skydive:checkDecider",
  state: "state:update",
  liveSend: "live:send",
  keyframeRequest: "live:keyframeRequest",
  keyframeResult: "live:keyframeResult",
  e2eAudio: "e2e:audio",
  shortcut: "ui:shortcut",
  skydive: "skydive:command",
  previewSession: "live:previewSession",
  uiCommand: "ui:command",
  overlay: "overlay:marks",
} as const;
