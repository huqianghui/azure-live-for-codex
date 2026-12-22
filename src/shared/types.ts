// Types shared by the main process, preload and renderer.
// The renderer never sees credentials: nothing in here carries the Azure key.

export type SandboxMode = "readOnly" | "workspaceWrite";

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
  /** Pause the current Skydive action when the user moves the mouse. */
  skydiveMouseTakeover: boolean;
}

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
  azureKeyEnv: string;
  hasAzureKey: boolean;
  codexProvider: string | null;
  problems: string[];
}

export type LiveStatus = "idle" | "connecting" | "connected" | "closing" | "error";

export type ShareKind = "none" | "camera" | "window" | "screen";

export interface ShareState {
  kind: ShareKind;
  label: string | null;
}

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
}

export interface AppState {
  env: EnvironmentInfo;
  settings: Settings;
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
  };
  share: ShareState;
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
}

/** The narrow API the preload script exposes on `window.azureLive`. */
export interface RendererApi {
  getState(): Promise<AppState>;
  saveSettings(patch: Partial<Settings>): Promise<AppState>;
  pickWorkspace(): Promise<string | null>;
  createSession(req: { sdp: string; model: string; withVideo: boolean }): Promise<CreateSessionResult>;
  liveEvent(sessionId: string, event: unknown): void;
  liveEnded(sessionId: string, reason: string): void;
  shareChanged(share: ShareState): void;
  listCaptureSources(kind: "window" | "screen"): Promise<CaptureSource[]>;
  selectCaptureSource(id: string): Promise<void>;
  requestMediaAccess(kind: "microphone" | "camera"): Promise<boolean>;
  cancelTask(): Promise<void>;
  submitText(text: string): Promise<void>;
  respondApproval(requestId: string | number, decision: ApprovalDecision): Promise<void>;
  newThread(): Promise<void>;
  listThreads(): Promise<ThreadSummary[]>;
  resumeThread(id: string): Promise<{ ok: boolean; error?: string }>;
  restartCodex(): Promise<void>;
  onState(cb: (s: AppState) => void): () => void;
  onLiveSend(cb: (event: Record<string, unknown>) => void): () => void;
  onKeyframeRequest(cb: (reqId: string) => void): () => void;
  keyframeResult(reqId: string, dataUrl: string | null): void;
  /** Only in E2E runs (`--alc-e2e-audio=<wav>`): audio to send instead of the microphone. */
  e2eAudio(): Promise<Uint8Array | null>;
  /** Global shortcut (Control+Space): the renderer toggles voice. */
  onShortcut(cb: (name: "toggleVoice") => void): () => void;
  /** Skydive: enter / leave; the main window renderer also receives UI commands from the capsule. */
  skydive(cmd: "start" | "stop" | "toggleMic" | "showMain"): Promise<void>;
  onUiCommand(cb: (cmd: UiCommand) => void): () => void;
}

export type UiCommand = { type: "startVoice"; shareDesktop: boolean } | { type: "endVoice" } | { type: "toggleMic" } | { type: "interrupt" };

export const IPC = {
  getState: "app:getState",
  saveSettings: "app:saveSettings",
  pickWorkspace: "app:pickWorkspace",
  createSession: "live:createSession",
  liveEvent: "live:event",
  liveEnded: "live:ended",
  shareChanged: "live:shareChanged",
  listCaptureSources: "media:listSources",
  selectCaptureSource: "media:selectSource",
  requestMediaAccess: "media:requestAccess",
  cancelTask: "task:cancel",
  submitText: "task:submitText",
  respondApproval: "approval:respond",
  newThread: "codex:newThread",
  listThreads: "codex:listThreads",
  resumeThread: "codex:resumeThread",
  restartCodex: "codex:restart",
  state: "state:update",
  liveSend: "live:send",
  keyframeRequest: "live:keyframeRequest",
  keyframeResult: "live:keyframeResult",
  e2eAudio: "e2e:audio",
  shortcut: "ui:shortcut",
  skydive: "skydive:command",
  uiCommand: "ui:command",
} as const;
