// Layout follows the ChatGPT desktop app (sidebar · centred conversation · pill composer with a
// voice orb above it). The Skydive shortcut (a setting, Control+Space by default) toggles Skydive (shown from the setting); Esc twice stops.
import { useEffect, useMemo, useRef, useState } from "react";
import { formatNotes, parseNotes } from "../shared/notes";
import { shortcutSymbols } from "../shared/shortcut";
import { REALTIME_MODEL_CANDIDATES, VOICE_CANDIDATES, type AppState, type CaptureSource, type Settings, type ShareKind, type TaskView, type ThreadSummary } from "../shared/types";
import { LiveClient } from "./live/LiveClient";
import { Icon } from "./components/Icon";
import { InlineMarkdown } from "./components/InlineMarkdown";
import { previewVoice } from "./live/voicePreview";

const api = window.azureLive;

const TASK_TEXT: Record<TaskView["status"], string> = {
  preparing: "准备中",
  running: "正在处理",
  completed: "已完成",
  interrupted: "已取消",
  failed: "失败",
};

type Share = { kind: ShareKind; label: string | null; track: MediaStreamTrack | null };

export function App() {
  const [s, setS] = useState<AppState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rtCheck, setRtCheck] = useState<string | null>(null);
  const [rtCustom, setRtCustom] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [share, setShare] = useState<Share>({ kind: "none", label: null, track: null });
  const [picker, setPicker] = useState<{ kind: "window" | "screen"; sources: CaptureSource[] } | null>(null);
  const [videoFallback, setVideoFallback] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<"plus" | "effort" | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [previewing, setPreviewing] = useState<string | null>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const lastEsc = useRef(0);

  const client = useMemo(
    () =>
      new LiveClient(api, {
        onStatus: (st, detail) => {
          if (st === "error" && detail) setToast(detail);
        },
        onShare: (kind, label, track) => {
          setShare({ kind, label, track });
          const st = track?.getSettings();
          api.shareChanged({ kind, label, ...(st?.width && st?.height ? { srcW: st.width, srcH: st.height } : {}) });
        },
        onMic: setMicOn,
        onError: setToast,
      }),
    [],
  );

  const inCall = s?.live.status === "connected" || s?.live.status === "connecting";
  const taskActive = !!s?.task && (s.task.status === "running" || s.task.status === "preparing");

  useEffect(() => {
    // Debug hooks for the E2E scripts (no secrets): media counters and a still of the shared source.
    (window as unknown as { __alcStats: () => unknown }).__alcStats = () => client.outboundStats();
    (window as unknown as { __alcKeyframe: () => unknown }).__alcKeyframe = () => client.keyframe();
    (window as unknown as { __alcAsk: (t: string) => void }).__alcAsk = (t) => client.ask(t);
    // P2 check: the colour of the outgoing frame at a point of the shared source (fractions), and the mask count.
    (window as unknown as { __alcFramePixel: (fx: number, fy: number) => unknown }).__alcFramePixel = (fx, fy) => client.framePixel(fx, fy);
    (window as unknown as { __alcMaskCount: () => number }).__alcMaskCount = () => client.maskCount;
    (window as unknown as { __alcPreviewVoice: (v: string, o?: object) => unknown }).__alcPreviewVoice = (v, o) => previewVoice(api, v, o);
    void api.getState().then(setS);
    const offs = [
      api.onState(setS),
      api.onLiveSend((ev) => client.send(ev)),
      api.onKeyframeRequest(async (reqId) => api.keyframeResult(reqId, await client.keyframe())),
    ];
    return () => offs.forEach((off) => off());
  }, [client]);

  // Recents = Codex threads (shared with the ChatGPT desktop app). Refresh when Codex is ready and
  // after each task finishes.
  const taskStatus = s?.task?.status;
  useEffect(() => {
    if (s?.codex.status === "ready") void api.listThreads().then(setThreads).catch(() => undefined);
  }, [s?.codex.status, taskStatus, s?.codex.threadId]);

  useEffect(() => {
    if (previewRef.current) previewRef.current.srcObject = share.track ? new MediaStream([share.track]) : null;
  }, [share.track]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [s?.transcript.length, s?.transcript[s.transcript.length - 1]?.text, s?.task?.steps.length]);

  // Voice orb follows the loudness of whoever is speaking.
  useEffect(() => {
    if (!inCall) return;
    let raf = 0;
    const tick = () => {
      const { mic, out } = client.levels();
      const lvl = Math.max(mic, out);
      const el = orbRef.current;
      if (el) {
        el.style.setProperty("--lvl", lvl.toFixed(3));
        el.dataset.speaker = out > mic && out > 0.03 ? "live" : mic > 0.03 ? "you" : "idle";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inCall, client]);

  // Commands from the main process (Skydive start/stop, capsule buttons) and Esc twice to stop.
  useEffect(() => {
    const off = api.onUiCommand(async (cmd) => {
      if (cmd.type === "startVoice") {
        if (!client.sessionId) await startCall();
        if (cmd.shareDesktop && client.sessionId) {
          const screens = await api.listCaptureSources("screen").catch((e) => (setToast((e as Error).message), []));
          if (screens[0]) await client.shareSource("screen", screens[0].id, screens[0].name);
        }
      } else if (cmd.type === "endVoice") {
        await client.stopShare();
        await client.close("user");
      } else if (cmd.type === "masks") {
        client.setMasks(cmd.rects);
      } else if (cmd.type === "toggleMic") {
        await client.setMic(!client.micEnabled);
      } else if (cmd.type === "interrupt") {
        client.interruptSpeech();
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const now = Date.now();
      if (now - lastEsc.current < 1000) {
        lastEsc.current = 0;
        if (client.sessionId) client.interruptSpeech();
        void api.cancelTask();
        if (s?.skydive.active) void api.skydive("stop", "main-double-esc");
        setToast("已停止：打断播报并取消后台任务（已执行的操作不会回滚）");
      } else lastEsc.current = now;
      setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      off();
      window.removeEventListener("keydown", onKey);
    };
  });

  if (!s) return <div className="loading">正在启动…</div>;

  const live = s.live;
  const model = s.codex.models.find((m) => m.model === (s.settings.codexModel || s.codex.models.find((x) => x.isDefault)?.model));
  const skyModel = s.codex.models.find((m) => m.model === s.settings.skydiveModel || m.id === s.settings.skydiveModel);
  const save = (patch: Partial<Settings>) => void api.saveSettings(patch).then((n) => n && setS(n));
  const tasks = new Map<string, TaskView>([...s.history, ...(s.task ? [s.task] : [])].map((t) => [t.id, t]));
  const currentThread = threads.find((t) => t.id === s.codex.threadId);
  const title = (currentThread?.name ?? (s.codex.threadId ? "Codex 线程" : "新线程")).replace(/^Azure Live：/, "");

  async function startCall(modelName = s!.settings.liveModel, withVideo = true) {
    setToast(null);
    setBusy(true);
    const r = await client.start(modelName, withVideo);
    setBusy(false);
    if (!r.ok && r.videoRelated) setVideoFallback(r.error ?? "视频协商失败");
  }

  async function openPicker(kind: "window" | "screen") {
    setMenu(null);
    try {
      const sources = await api.listCaptureSources(kind);
      if (kind === "screen" && sources.length === 1) return void client.shareSource("screen", sources[0]!.id, sources[0]!.name);
      setPicker({ kind, sources });
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  function submit() {
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    void api.submitText(text);
  }

  const problems = [...s.env.problems, ...(s.codex.error ? [`Codex：${s.codex.error}`] : [])];

  return (
    <div className={`app ${sidebar ? "" : "no-sidebar"}`}>
      <aside className="sidebar">
        <div className="side-top">
          <button className="icon-btn" title="收起侧栏" onClick={() => setSidebar(false)}><Icon name="sidebar" /></button>
        </div>
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true"><Icon name="waveform" size={16} /></span>
          <span className="brand-name">Azure Live</span>
          <span className="brand-sub">for Codex</span>
        </div>
        <nav className="side-nav">
          <button className="nav-item" disabled={taskActive} onClick={() => void api.newThread()}><Icon name="edit" />新线程</button>
          <button className="nav-item" onClick={() => setSettingsOpen(true)}><Icon name="sliders" />设置</button>
        </nav>

        <div className="side-section row-between">
          <span>项目</span>
          <button className="icon-btn small" title="添加项目（选择工作目录）" onClick={() => void api.pickWorkspace()}><Icon name="plus" size={15} /></button>
        </div>
        {s.settings.workspace && /\/(Documents|Downloads|Desktop)(\/|$)/.test(s.settings.workspace) && (
          <p className="side-hint">当前项目在受 macOS 隐私保护的目录里。请点“+”重新选择一次，或在“系统设置 → 隐私与安全性 → 文件与文件夹”里允许本应用。</p>
        )}
        <div className="recents">
          {projects(threads, s.settings.workspace).map((p) => (
            <div key={p.cwd} className="project">
              <button
                className={`nav-item project-head ${p.cwd === s.settings.workspace ? "current" : ""}`}
                title={p.cwd}
                disabled={taskActive}
                onClick={() => void api.saveSettings({ workspace: p.cwd } as Partial<Settings>).then((n) => n && setS(n))}
              >
                <Icon name="folder" />
                <span className="ellipsis">{p.name}</span>
              </button>
              {p.threads.slice(0, p.cwd === s.settings.workspace ? 8 : 3).map((t) => (
                <button
                  key={t.id}
                  className={`nav-item recent ${t.id === s.codex.threadId ? "active" : ""}`}
                  title={t.name ?? ""}
                  disabled={taskActive}
                  onClick={() => void api.resumeThread(t.id).then((r) => !r.ok && setToast(r.error ?? "恢复失败"))}
                >
                  <span className="ellipsis">{(t.name ?? t.id.slice(0, 8)).replace(/^Azure Live：/, "")}</span>
                  {t.id === s.codex.threadId && taskActive && <span className="spinner" />}
                </button>
              ))}
            </div>
          ))}
          {threads.length === 0 && <p className="side-hint">还没有 Codex 线程。</p>}
        </div>

        <div className="side-footer">
          <button className={`skydive-entry ${s.skydive.active ? "on" : ""}`} title={`Skydive：语音实时操作电脑（${s.settings.skydiveShortcut}）`} onClick={() => void api.skydive(s.skydive.active ? "stop" : "start")}>
            <Icon name="cursor" size={16} />
            <span>Skydive</span>
            <kbd>{shortcutSymbols(s.settings.skydiveShortcut)}</kbd>
          </button>
          <div className="status-row" title={`${s.env.azureHost ?? ""} · Codex ${s.env.codexVersion ?? ""}`}>
            <span className={`dot ${s.codex.status === "ready" ? "ok" : s.codex.status === "error" ? "err" : "warn"}`} />
            <span className="ellipsis">Azure · {s.env.azureHost ? s.env.azureHost.split(".")[0] : "未配置"} · Codex {s.env.codexVersion ?? ""}</span>
          </div>
        </div>
      </aside>

      <section className={`main ${share.kind !== "none" ? "sharing" : ""}`}>
        <header className="topbar">
          {!sidebar && <button className="icon-btn" title="展开侧栏" onClick={() => setSidebar(true)}><Icon name="sidebar" /></button>}
          <div className="title ellipsis">{title}</div>
          {s.settings.workspace && <span className="chip" title={s.settings.workspace}><Icon name="folder" size={13} />{s.settings.workspace.split("/").filter(Boolean).pop()}</span>}
          <div className="spacer" />
          <span className="chip azure" title="实时模型（Azure GPT-Live）">Azure · {s.settings.liveModel}</span>
          {inCall && <span className="usage">{!live.withVideo ? "纯语音 · " : ""}{fmtDuration(live.usageSeconds)} · 约 ${((live.usageSeconds / 60) * (live.withVideo ? 0.07 : 0.05)).toFixed(2)}</span>}
          <button className="icon-btn" title="设置" onClick={() => setSettingsOpen(true)}><Icon name="sliders" /></button>
        </header>

        {problems.length > 0 && (
          <div className="banner">
            {problems.map((p) => <div key={p}>{p}</div>)}
          </div>
        )}

        <div className="scroll" ref={scrollRef}>
          <div className="thread">
            {s.transcript.length === 0 && (
              <div className="empty">
                <h1>有什么可以帮你？</h1>
                <p>点右下角开始语音，边说边共享画面；需要读代码、查文件、跑命令时，Live 会交给 Codex 在后台完成。</p>
              </div>
            )}
            {s.transcript.map((t) => {
              if (t.taskId) {
                const task = tasks.get(t.taskId);
                return task ? <TaskCard key={t.id} task={task} open={expanded[task.id] ?? (task.status === "running" || task.status === "preparing")} onToggle={() => setExpanded((x) => ({ ...x, [task.id]: !(x[task.id] ?? (task.status === "running" || task.status === "preparing")) }))} onCancel={() => void api.cancelTask()} /> : null;
              }
              if (t.role === "system") return <div key={t.id} className="sys">{t.text}</div>;
              if (t.role === "user") return <div key={t.id} className="msg user"><div className="bubble">{t.text.trim()}</div></div>;
              return <div key={t.id} className="msg live"><InlineMarkdown text={t.text.trim()} /></div>;
            })}
          </div>
        </div>

        {share.kind !== "none" && (
          <div className="share-pip">
            <video ref={previewRef} autoPlay muted playsInline />
            <div className="pip-bar">
              <span className="rec-dot" />
              <span className="ellipsis">正在共享：{share.label}</span>
              <button className="link" onClick={() => void client.stopShare()}>停止</button>
            </div>
          </div>
        )}

        <footer className="dock">
          {inCall && (
            <div className="orb-wrap">
              <div className="orb" ref={orbRef} data-speaker="idle" />
            </div>
          )}
          <div className="disclaimer">Live 和 Codex 都可能出错，重要信息请核实。</div>
          <div className="composer">
            <div className="menu-anchor">
              <button className="icon-btn" title="共享画面" disabled={!inCall || !live.withVideo} onClick={() => setMenu(menu === "plus" ? null : "plus")}><Icon name="plus" /></button>
              {menu === "plus" && (
                <div className="menu up">
                  <button onClick={() => { setMenu(null); void client.shareCamera(); }}><Icon name="camera" />摄像头</button>
                  <button onClick={() => { setMenu(null); void client.shareSource("window", "system", "所选窗口"); }}><Icon name="window" />共享窗口</button>
                  <button onClick={() => void openPicker("screen")}><Icon name="monitor" />共享桌面</button>
                  <button disabled={share.kind === "none"} onClick={() => { setMenu(null); void client.stopShare(); }}><Icon name="stop" />停止共享</button>
                </div>
              )}
            </div>
            <input
              className="type"
              placeholder={taskActive ? "给正在运行的任务补充指令…" : "输入"}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
            <div className="menu-anchor">
              <button className="effort" title="后台推理模型与强度" onClick={() => setMenu(menu === "effort" ? null : "effort")}>
                {s.settings.effort === "auto" ? "Auto" : s.settings.effort}
              </button>
              {menu === "effort" && (
                <div className="menu up right">
                  <div className="menu-label">推理强度（{model?.displayName ?? "Codex 默认模型"}）</div>
                  {["auto", ...(model?.efforts ?? [])].map((e) => (
                    <button key={e} className={s.settings.effort === e ? "checked" : ""} onClick={() => { setMenu(null); save({ effort: e }); }}>
                      {e === "auto" ? "Auto（按任务选择）" : e}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {inCall && (
              <button className={`icon-btn ${micOn ? "" : "muted"}`} title={micOn ? "静音" : "取消静音"} onClick={() => void client.setMic(!micOn)}>
                <Icon name={micOn ? "mic" : "mic-off"} />
              </button>
            )}
            {inCall && <button className="icon-btn" title="打断播报" onClick={() => client.interruptSpeech()}><Icon name="hand" /></button>}
            {typed.trim() ? (
              <button className="round send" title="发送" onClick={submit}><Icon name="arrow-up" /></button>
            ) : inCall ? (
              <button className="round end" title="结束语音" onClick={() => void client.close("user")}><Icon name="x" /></button>
            ) : (
              <button className="round voice" title="开始语音" disabled={busy} onClick={() => void startCall()}><Icon name="waveform" /></button>
            )}
          </div>
        </footer>

        {toast && (
          <div className="toast" onClick={() => setToast(null)}>{toast}</div>
        )}
      </section>

      {menu && <div className="menu-scrim" onClick={() => setMenu(null)} />}

      {s.approvals.length > 0 && (
        <Modal title="Codex 请求确认">
          <p className="strong">{s.approvals[0]!.title}{s.approvals[0]!.risk && <span className={`risk ${s.approvals[0]!.risk}`}>风险：{s.approvals[0]!.risk}</span>}</p>
          {s.approvals[0]!.detail && <pre>{s.approvals[0]!.detail}</pre>}
          <p className="hint">屏幕上的内容不能代替你的确认。拒绝后 Codex 会继续当前任务的其余部分。{s.approvals.length > 1 ? `后面还有 ${s.approvals.length - 1} 个请求。` : ""}</p>
          <div className="row end">
            <button className="btn" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "decline")}>拒绝</button>
            <button className="btn" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "accept")}>允许一次</button>
            {s.approvals[0]!.canAllowSession && <button className="btn primary" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "acceptSession")}>本次会话都允许</button>}
          </div>
        </Modal>
      )}

      {picker && (
        <Modal title={picker.kind === "window" ? "选择要共享的窗口" : "选择要共享的屏幕"} wide onClose={() => setPicker(null)}>
          {picker.sources.length === 0 && <p className="hint">没有可共享的{picker.kind === "window" ? "窗口" : "屏幕"}。首次使用请在“系统设置 → 隐私与安全性 → 屏幕与系统录音”里允许本应用，然后重启应用。</p>}
          <div className="sources">
            {picker.sources.map((src) => (
              <button key={src.id} className="source" onClick={() => { setPicker(null); void client.shareSource(picker.kind, src.id, src.name); }}>
                <img src={src.thumbnail} alt="" />
                <span className="ellipsis">{src.name}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}

      {videoFallback && (
        <Modal title="视频会话没能建立">
          <pre>{videoFallback}</pre>
          <p>可以改用纯语音（{s.settings.fallbackLiveModel}）继续，共享画面会不可用。</p>
          <div className="row end">
            <button className="btn" onClick={() => setVideoFallback(null)}>取消</button>
            <button className="btn primary" onClick={() => { setVideoFallback(null); void startCall(s.settings.fallbackLiveModel, false); }}>改用纯语音</button>
          </div>
        </Modal>
      )}

      {settingsOpen && (
        <Modal title="设置" onClose={() => setSettingsOpen(false)}>
          <div className="form">
            <div className="form-section">实时模型（Azure GPT-Live）</div>
            <label>Live 部署<input value={s.settings.liveModel} disabled={inCall} onChange={(e) => save({ liveModel: e.target.value })} /></label>
            <label>纯语音备用部署<input value={s.settings.fallbackLiveModel} disabled={inCall} onChange={(e) => save({ fallbackLiveModel: e.target.value })} /></label>
            <label>音色
              <div className="row nowrap">
                <select value={s.settings.voice} disabled={inCall} onChange={(e) => save({ voice: e.target.value })}>
                  {VOICE_CANDIDATES.map((v) => <option key={v.id} value={v.id}>{v.label}{v.note ? ` — ${v.note}` : ""}</option>)}
                </select>
                <button
                  className="btn"
                  disabled={inCall || previewing !== null}
                  title="用这个音色说一句中文"
                  onClick={async () => {
                    setPreviewing(s.settings.voice);
                    const r = await previewVoice(api, s.settings.voice);
                    setPreviewing(null);
                    if (!r.ok) setToast(`试听失败：${r.error}`);
                  }}
                >{previewing ? "播放中…" : "试听"}</button>
              </div>
            </label>
            <p className="hint">共 {VOICE_CANDIDATES.length} 个音色，都已在你的 Azure 部署上验证可用；OpenAI 在 1.2 新增的普通话音色（tanyang、bailin）Azure 目前还不接受；列出的音色说中文各有口音，试听后选择。通话中不能更换（音色在开始通话时确定）。</p>
            <p className="hint">Endpoint：{s.env.azureHost ?? "未配置"}（来自 ~/.codex/config.toml）· 密钥：{s.env.hasAzureKey ? `已从 ${s.env.azureKeyEnv} 读取` : `缺少 ${s.env.azureKeyEnv}`}</p>

            <div className="form-section">后台推理（Codex）</div>
            <label>推理模型
              <select value={s.settings.codexModel} onChange={(e) => save({ codexModel: e.target.value, effort: "auto" })}>
                <option value="">Codex 默认{s.codex.models.find((m) => m.isDefault) ? `（${s.codex.models.find((m) => m.isDefault)!.displayName}）` : ""}</option>
                {s.codex.models.map((m) => <option key={m.id} value={m.model}>{m.displayName}</option>)}
              </select>
            </label>
            <label>推理强度
              <select value={s.settings.effort} onChange={(e) => save({ effort: e.target.value })}>
                <option value="auto">Auto（按任务选择）</option>
                {(model?.efforts ?? []).map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
            </label>
            <label>权限
              <select value={s.settings.sandbox} onChange={(e) => save({ sandbox: e.target.value as Settings["sandbox"] })}>
                <option value="readOnly">只读检查（不改文件）</option>
                <option value="workspaceWrite">可修改工作目录</option>
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={s.settings.sendKeyframes} onChange={(e) => save({ sendKeyframes: e.target.checked })} />委派时附上当前画面截图</label>
            <label className="check"><input type="checkbox" checked={s.settings.allowComputerUse} onChange={(e) => save({ allowComputerUse: e.target.checked })} />允许 Codex 操作电脑上的应用（computer use，每类操作都需你确认）</label>
            <label>codex 路径（留空自动查找）<input value={s.settings.codexPath} placeholder={s.env.codexPath ?? ""} onChange={(e) => save({ codexPath: e.target.value })} /></label>
            <div className="row">
              <button className="btn" onClick={() => void api.restartCodex()}>重启 Codex</button>
            </div>
            <div className="form-section">Skydive（语音实时操作电脑）</div>
            <label>执行模型（Codex）
              {/* Same list as the normal-mode model: whatever this Codex offers (model/list). */}
              <select value={skyModel?.model ?? model?.model ?? ""} onChange={(e) => save({ skydiveModel: e.target.value })}>
                {s.codex.models.map((m) => <option key={m.id} value={m.model}>{m.displayName}</option>)}
              </select>
            </label>
            {s.settings.skydiveModel && s.codex.models.length > 0 && !skyModel && (
              <p className="hint">当前 Codex 没有 {s.settings.skydiveModel}，Skydive 会改用后台推理模型（{model?.displayName ?? "Codex 默认"}）。</p>
            )}
            <label>执行推理强度
              <select value={s.settings.skydiveEffort} onChange={(e) => save({ skydiveEffort: e.target.value })}>
                {((skyModel ?? model)?.efforts?.length ? (skyModel ?? model)!.efforts : ["low"]).map((e) => <option key={e} value={e}>{e}{e === "low" ? "（默认）" : ""}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={s.settings.skydiveDirectClick} onChange={(e) => save({ skydiveDirectClick: e.target.checked })} />快速操作（需要“辅助功能”权限）：应用直接点击和输入，不经过 Codex</label>
            <label>开始 / 停止 Skydive 的快捷键
              <select value={s.settings.skydiveShortcut} onChange={(e) => save({ skydiveShortcut: e.target.value })}>
                <option value="Control+Space">Control+Space（与 Codex 相同；也是 macOS 切换输入法的快捷键）</option>
                <option value="Control+Option+Command+Space">Control+Option+Command+Space（不和系统默认快捷键冲突；左右修饰键都会触发）</option>
                <option value="Command+Option+Space">Option+Command+Space（会占用访达搜索窗口的快捷键）</option>
                <option value="Control+Option+Space">Control+Option+Space</option>
                <option value="Command+Shift+Space">Command+Shift+Space</option>
              </select>
            </label>
            <label>操作方式
              <select value={s.settings.skydiveActMode ?? "background"} onChange={(e) => save({ skydiveActMode: e.target.value as Settings["skydiveActMode"] })}>
                <option value="background">后台（默认）：在你说的应用里操作，不把它切到前台，不动你的鼠标</option>
                <option value="drive">前台：把应用切到前台，可以用真实的鼠标和键盘（Live 看画面点坐标只在这个模式下可用）</option>
                <option value="dryRun">演练：只显示会做哪些步骤，什么都不执行，也不交给 Codex</option>
                <option value="guide">引导：只在屏幕上标出要点的位置并讲解，从不替你点击或输入</option>
              </select>
            </label>
            <details>
              <summary>哪些内容会发给 Azure</summary>
              <ul className="egress">
                <li>GPT-Live（Azure）：通话时的麦克风声音；共享时的画面（整个桌面、一个窗口或摄像头），共享期间一直在发。</li>
                <li>gpt-realtime（Azure，静默操作）：你的请求文字、当前应用的按钮和输入框名字（不含密码框内容）、该应用的备注。</li>
                <li>Codex（用 Azure 上的模型）：交给后台的请求、开了关键帧时的一张画面截图，以及 Codex 自己读取的文件和界面。</li>
                <li>留在本机：日志不记录输入的文字，只记长度；密码管理器的窗口在发出的画面里被涂黑（下面的选项）。</li>
              </ul>
            </details>
            <label className="check"><input type="checkbox" checked={s.settings.maskPasswordApps ?? true} onChange={(e) => save({ maskPasswordApps: e.target.checked })} />共享整个桌面时，把密码管理器（1Password、Bitwarden、KeePassXC、钥匙串访问、“密码”等）和系统的密码对话框涂黑，不发给 Live 和 Codex</label>
            <label>应用备注（每行一条，“应用名：备注”；只在操作这个应用时发给模型，不能取消确认）
              <textarea rows={3} defaultValue={formatNotes(s.settings.skydiveAppNotes ?? {})} placeholder={"微信：回复要简短\nCalculator：用科学模式"} onBlur={(e) => save({ skydiveAppNotes: parseNotes(e.target.value) })} />
            </label>
            <p className="hint">发送、删除、付款、提交、退出、关闭这类做了撤不回的操作，执行前都会在胶囊上等你确认（30 秒内不确认就取消）；应用从不替你输入密码。</p>
            <label>走哪条路
              <select value={s.settings.skydiveRoute} onChange={(e) => save({ skydiveRoute: e.target.value as Settings["skydiveRoute"] })}>
                <option value="auto">自动（推荐）：有辅助功能名单时静默操作，没有时 Live 看画面指点，复杂的交给 Codex</option>
                <option value="live">总是由 Live 看画面说坐标</option>
                <option value="codex">总是交给 Codex</option>
              </select>
            </label>
            {(() => {
              const cur = s.settings.skydiveRealtimeModel;
              const known = REALTIME_MODEL_CANDIDATES.some((c) => c.id === cur);
              const sel = !cur ? "" : known && !rtCustom ? cur : "__custom__";
              return (
                <>
                  <label>静默操作模型（Azure 部署，gpt-realtime 系列）
                    <select value={sel} onChange={(e) => { setRtCheck(null); const v = e.target.value; if (v === "__custom__") { setRtCustom(true); } else { setRtCustom(false); save({ skydiveRealtimeModel: v }); } }}>
                      {REALTIME_MODEL_CANDIDATES.map((c) => <option key={c.id} value={c.id}>{c.id}（{c.note}）</option>)}
                      <option value="__custom__">自定义部署名…</option>
                      <option value="">关闭（不用静默操作）</option>
                    </select>
                  </label>
                  {sel === "__custom__" && (
                    <label>部署名<input value={cur} placeholder="例如 my-realtime" onChange={(e) => { setRtCheck(null); save({ skydiveRealtimeModel: e.target.value.trim() }); }} /></label>
                  )}
                  {cur && (
                    <div className="row">
                      <button className="btn" onClick={async () => { setRtCheck("正在连接…"); const r = await api.checkRealtime(cur); setRtCheck(r.ok ? `可用（${r.ms} ms 建立会话）` : `不可用：${r.error}`); }}>测试连接</button>
                      {rtCheck && <span className="hint">{rtCheck}</span>}
                    </div>
                  )}
                  <p className="hint">静默操作：读前台应用的辅助功能名单，由这个模型直接给出要按的元素和要输入的文字，用户听不到念坐标。实测见 docs/MODEL-CHOICE.md。</p>
                </>
              );
            })()}
            <label className="check"><input type="checkbox" checked={s.settings.skydiveMouseTakeover} onChange={(e) => save({ skydiveMouseTakeover: e.target.checked })} />移动鼠标时暂停当前操作（实验性：目前分不清是你还是工具在移动指针，可能误停）</label>
            <p className="hint">{s.settings.skydiveShortcut} 开始或停止 Skydive；停止键或 Esc 也能停止。电脑操作经由 Codex 自带的 computer use 完成，每步约 5 秒以上。</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TaskCard({ task, open, onToggle, onCancel }: { task: TaskView; open: boolean; onToggle: () => void; onCancel: () => void }) {
  const active = task.status === "running" || task.status === "preparing";
  const secs = Math.round(((task.endedAt ?? Date.now()) - task.startedAt) / 1000);
  return (
    <div className={`task-card ${task.status}`}>
      <button className="task-head" onClick={onToggle}>
        {active ? <span className="spinner" /> : <Icon name={task.status === "completed" ? "check" : "x"} />}
        <span>{active ? "Codex 正在处理" : `Codex ${TASK_TEXT[task.status]}`} · {secs} 秒</span>
        <span className="task-meta">{task.model} · {task.effort}{task.keyframe ? " · 含截图" : ""}</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </button>
      {open && (
        <div className="task-body">
          <ul className="steps">
            {task.steps.map((st, i) => (
              <li key={i} className={`${st.kind} ${st.done ? "done" : "open"}`}>{st.text}</li>
            ))}
          </ul>
          {active && <button className="btn small danger" onClick={onCancel}>取消后台任务</button>}
        </div>
      )}
      {task.finalText && <div className="task-final"><InlineMarkdown text={task.finalText} /></div>}
      {task.error && !task.finalText && <div className="task-final err">{task.error}</div>}
    </div>
  );
}

function Modal({ title, children, wide, onClose }: { title: string; children: React.ReactNode; wide?: boolean; onClose?: () => void }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className={`dialog ${wide ? "wide" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h3>{title}</h3>
          {onClose && <button className="icon-btn" onClick={onClose}><Icon name="x" /></button>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Group Codex threads by project (working directory), current project first — like Codex. */
function projects(threads: ThreadSummary[], current: string | null): { cwd: string; name: string; threads: ThreadSummary[] }[] {
  const map = new Map<string, ThreadSummary[]>();
  if (current) map.set(current, []);
  for (const t of threads) {
    if (!t.cwd) continue;
    if (!map.has(t.cwd)) map.set(t.cwd, []);
    map.get(t.cwd)!.push(t);
  }
  return [...map.entries()].map(([cwd, list]) => ({ cwd, name: cwd.split("/").filter(Boolean).pop() ?? cwd, threads: list }));
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const r = Math.round(sec % 60);
  return m ? `${m}:${String(r).padStart(2, "0")}` : `${r} 秒`;
}
