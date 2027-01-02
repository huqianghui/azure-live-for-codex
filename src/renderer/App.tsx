// Layout follows the ChatGPT desktop app (sidebar · centred conversation · pill composer with a
// voice orb above it). The Skydive shortcut (a setting, Control+Space by default) toggles Skydive (shown from the setting); Esc twice stops.
import { layoutBadge, layoutName, nextLayout } from "../shared/layout";
import { pickScreen } from "../shared/displays";
import { useEffect, useMemo, useRef, useState } from "react";
import { shortcutSymbols } from "../shared/shortcut";
import { type AppState, type CaptureSource, type Settings, type ShareKind, type TaskView, type ThreadSummary, type ConversationEntry, type ConversationSummary } from "../shared/types";
import { LiveClient } from "./live/LiveClient";
import { Icon } from "./components/Icon";
import { InlineMarkdown } from "./components/InlineMarkdown";
import { previewVoice } from "./live/voicePreview";
import { SettingsPage } from "./Settings";
import { setLang, tr } from "../shared/i18n";

const api = window.azureLive;

const taskText = (st: TaskView["status"]): string => ({
  preparing: tr("准备中", "preparing"),
  running: tr("正在处理", "working"),
  completed: tr("已完成", "done"),
  interrupted: tr("已取消", "cancelled"),
  failed: tr("失败", "failed"),
})[st];

type Share = { kind: ShareKind; label: string | null; track: MediaStreamTrack | null };

export function App() {
  const [s, setS] = useState<AppState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // A message goes away by itself after 10 s; it stayed until clicked, and one from a failed share sat there for hours.
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 10000);
    return () => clearTimeout(id);
  }, [toast]);
  const [micMuted, setMicMuted] = useState(false);
  /** The screen and the camera together: the layout button shows (and cycles) how they share the picture. */
  const [layoutView, setLayoutView] = useState<{ layout: string; main: string; both: boolean }>({ layout: "pip", main: "screen", both: false });
  const [share, setShare] = useState<Share>({ kind: "none", label: null, track: null });
  const [picker, setPicker] = useState<{ kind: "window" | "screen"; sources: CaptureSource[] } | null>(null);
  const [videoFallback, setVideoFallback] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  /** Saved Azure Live conversations, and what is being looked at instead of the current one (2026-12-30). */
  const [convs, setConvs] = useState<ConversationSummary[]>([]);
  /** Every group in the sidebar folds (owner, 2026-12-30): conversations, projects, each project's threads; kept. */
  const [folded, setFolded] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem("sideFolded") ?? "{}"); } catch { return {}; } });
  const fold = (key: string) => setFolded((f) => { const n = { ...f, [key]: !f[key] }; try { localStorage.setItem("sideFolded", JSON.stringify(n)); } catch { /* private window */ } return n; });
  const [viewing, setViewing] = useState<null | { kind: "conversation" | "thread"; id: string; title: string; when?: number; entries: ConversationEntry[] | null }>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<"plus" | "effort" | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const previewRef = useRef<HTMLVideoElement>(null);
  /** The end button takes the start button's place: a double click on start used to hang up at once (2026-12-28). */
  const startClickAt = useRef(0);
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
          // Nothing shared any more (stopped, or the call ended): the layout button goes too (it stayed, 2026-12-30).
          if (kind === "none" || !(client.cameraOn && client.screenOn)) setLayoutView((v) => ({ ...v, both: false }));
          const st = track?.getSettings();
          const size = client.sourceSize();
          api.shareChanged({ kind, label, camera: client.cameraOn && client.screenOn, cameraOn: client.cameraOn, layout: client.layout.layout, main: client.layout.main, ...(size.srcW ? size : st?.width && st?.height && kind !== "camera" ? { srcW: st.width, srcH: st.height } : {}) });
        },
        onLayout: (l, camera, screen) => {
          setLayoutView({ ...l, both: camera && screen });
          api.shareChanged({ kind: client.sharing, label: client.shareName, camera: camera && screen, cameraOn: camera, layout: l.layout, main: l.main, ...client.sourceSize() });
        },
        onMicMuted: (m) => { setMicMuted(m); api.liveMic(m); },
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
    // A spoken request in a test call (base64 WAV into the test microphone; scripts/macos-suite/run.mjs, input "voice").
    (window as unknown as { __alcSpeak: (b64: string) => Promise<number> }).__alcSpeak = (b64) => client.speakE2E(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    // P2 check: the colour of the outgoing frame at a point of the shared source (fractions), and the mask count.
    (window as unknown as { __alcFramePixel: (fx: number, fy: number) => unknown }).__alcFramePixel = (fx, fy) => client.framePixel(fx, fy);
    (window as unknown as { __alcMaskCount: () => number }).__alcMaskCount = () => client.maskCount;
    (window as unknown as { __alcBrightness: () => unknown }).__alcBrightness = () => client.brightness;
    (window as unknown as { __alcPreviewVoice: (v: string, o?: object) => unknown }).__alcPreviewVoice = (v, o) => previewVoice(api, v, o);
    // The language in effect comes with every state; set it before React renders that state.
    const take = (st: AppState | null) => { if (st?.lang) setLang(st.lang); setS(st); };
    void api.getState().then(take);
    const offs = [
      api.onState(take),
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
    // The preview shows what GPT-Live receives: with the camera on too, the layout as drawn (2026-12-30).
    const t = layoutView.both ? client.outputTrack : share.track;
    if (previewRef.current) previewRef.current.srcObject = t ? new MediaStream([t]) : null;
  }, [share.track, layoutView.both]);
  // The conversations list: at start, and a moment after a call ends (it is saved then).
  useEffect(() => {
    if (s?.live.status === "connected" || s?.live.status === "connecting") return;
    const t = setTimeout(() => void api.listConversations().then(setConvs).catch(() => undefined), 800);
    return () => clearTimeout(t);
  }, [s?.live.status]);
  // SkyLive: the window is hidden, so the capsule shows the picture GPT-Live receives (a still twice a second).
  useEffect(() => {
    if (!s?.skydive.active || share.kind === "none") { api.previewFrame(null); return; }
    const t = setInterval(() => api.previewFrame(client.previewFrame()), 500);
    return () => { clearInterval(t); api.previewFrame(null); };
  }, [s?.skydive.active, share.kind]);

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
          // The display the capsule is on (SkyLive), else the first one. Nothing to share is said, not skipped: an
          // ad-hoc build had no Screen Recording, the list came back empty and the capsule only showed "nothing
          // shared" (2026-12-31).
          const failed = (why: string) => api.liveEvent(client.sessionId ?? "", { type: "__client_error__", where: "shareDesktop", message: why.slice(0, 300) });
          const screens = await api.listCaptureSources("screen").catch((e) => { failed(`listing screens: ${(e as Error).message}`); setToast((e as Error).message); return []; });
          const pick = pickScreen(screens, cmd.displayId);
          if (!pick) failed(screens.length ? "no screen matches the capsule's display" : "no screen to share");
          else {
            try { await client.shareSource("screen", pick.id, cmd.displayId && pick.displayId === cmd.displayId && cmd.label ? cmd.label : pick.name); }
            catch (e) { failed(`sharing the screen: ${(e as Error).message}`); }
          }
        }
      } else if (cmd.type === "shareDisplay") {
        // Only a shared screen follows the capsule; a shared window or the camera stays as the user chose.
        if (client.sessionId && client.sharing === "screen") {
          const screens = await api.listCaptureSources("screen").catch(() => []);
          const pick = screens.find((x) => x.displayId === cmd.displayId);
          if (pick) await client.shareSource("screen", pick.id, cmd.label || pick.name);
        }
      } else if (cmd.type === "endVoice") {
        await client.stopShare();
        // "suspend": the call on hold while a long backend task runs; SkyLive stays on (main).
        await client.close(cmd.reason ?? "user");
      } else if (cmd.type === "masks") {
        client.setMasks(cmd.rects);
      } else if (cmd.type === "sharePause") {
        client.setPaused(cmd.on);
      } else if (cmd.type === "setLayout") {
        if (client.cameraOn && client.screenOn) client.setLayout({ layout: cmd.layout, main: cmd.main });
      } else if (cmd.type === "cycleLayout") {
        if (client.cameraOn && client.screenOn) client.setLayout(nextLayout(client.layout));
      } else if (cmd.type === "toggleCamera") {
        if (client.cameraOn) await client.stopCamera();
        else if (client.sessionId) await client.shareCamera();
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
        setToast(tr("已停止：打断播报并取消后台任务（已执行的操作不会回滚）", "Stopped: speech interrupted and the background task cancelled (steps already done are not rolled back)"));
      } else lastEsc.current = now;
      setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      off();
      window.removeEventListener("keydown", onKey);
    };
  });

  if (!s) return <div className="loading">{tr("正在启动…", "Starting…")}</div>;

  const live = s.live;
  const model = s.codex.models.find((m) => m.model === (s.settings.codexModel || s.codex.models.find((x) => x.isDefault)?.model));
  const skyModel = s.codex.models.find((m) => m.model === s.settings.skydiveModel || m.id === s.settings.skydiveModel);
  const save = (patch: Partial<Settings>) => void api.saveSettings(patch).then((n) => n && setS(n));
  const tasks = new Map<string, TaskView>([...s.history, ...(s.task ? [s.task] : [])].map((t) => [t.id, t]));
  const currentThread = threads.find((t) => t.id === s.codex.threadId);
  const title = (currentThread?.name ?? (s.codex.threadId ? tr("Codex 线程", "Codex thread") : tr("新线程", "New thread"))).replace(/^Azure Live(：|: )/, "");

  async function startCall(modelName = s!.settings.liveModel, withVideo = true) {
    startClickAt.current = Date.now();
    setToast(null);
    setBusy(true);
    const r = await client.start(modelName, withVideo);
    setBusy(false);
    if (!r.ok && r.videoRelated) setVideoFallback(r.error ?? tr("视频协商失败", "Video negotiation failed"));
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
    <>
    {/* Over the whole window, the app stays mounted underneath: a running call keeps its audio and video. */}
    {settingsOpen && <SettingsPage s={s} save={save} model={model} skyModel={skyModel} inCall={inCall} onClose={() => setSettingsOpen(false)} onToast={setToast} />}
    <div className={`app ${sidebar ? "" : "no-sidebar"}`}>
      <aside className="sidebar">
        <div className="side-top">
          <button className="icon-btn" title={tr("收起侧栏", "Hide sidebar")} onClick={() => setSidebar(false)}><Icon name="sidebar" /></button>
        </div>
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true"><Icon name="waveform" size={16} /></span>
          <span className="brand-name">Azure Live</span>
          <span className="brand-sub">for Codex</span>
        </div>
        <nav className="side-nav">
          <button className="nav-item" disabled={taskActive} onClick={() => void api.newThread()}><Icon name="edit" />{tr("新线程", "New thread")}</button>
          <button className="nav-item" onClick={() => setSettingsOpen(true)}><Icon name="sliders" />{tr("设置", "Settings")}</button>
        </nav>

        {!s.env.demo && convs.length > 0 && (
          <div className="recents conversations">
            <button className="side-section fold-head" onClick={() => fold("conv")} aria-expanded={!folded.conv}>
              <span className={`chev ${folded.conv ? "shut" : ""}`}><Icon name="chevron-down" size={14} /></span><span>{tr("对话", "Conversations")}</span>
              <span className="count">{convs.length}</span>
            </button>
            {!folded.conv && convs.slice(0, 8).map((c) => (
              <button key={c.id} className={`nav-item recent ${viewing?.id === c.id ? "active" : ""}`} title={c.title}
                onClick={() => { setViewing({ kind: "conversation", id: c.id, title: c.title, when: c.startedAt, entries: null }); void api.readConversation(c.id).then((r) => setViewing((v) => (v?.id === c.id ? { ...v, entries: r?.entries ?? [] } : v))); }}>
                <span className="ellipsis">{c.title || tr("（没有文字）", "(no words)")}</span>
                <span className="when">{new Date(c.startedAt).toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}</span>
              </button>
            ))}
          </div>
        )}
        <div className="side-section row-between">
          <button className="fold-head inline" onClick={() => fold("projects")} aria-expanded={!folded.projects}>
            <span className={`chev ${folded.projects ? "shut" : ""}`}><Icon name="chevron-down" size={14} /></span><span>{tr("项目", "Projects")}</span>
          </button>
          <button className="icon-btn small" title={tr("添加项目（选择工作目录）", "Add a project (choose a working folder)")} onClick={() => void api.pickWorkspace()}><Icon name="plus" size={15} /></button>
        </div>
        <div className="recents">
          {/* Presentation mode: the owner's project and thread titles stay off recordings. */}
          {!s.env.demo && !folded.projects && projects(threads, s.settings.workspace).map((p) => (
            <div key={p.cwd} className="project">
              <button
                className={`nav-item project-head ${p.cwd === s.settings.workspace ? "current" : ""}`}
                title={p.cwd}
                disabled={taskActive}
                onClick={() => void api.saveSettings({ workspace: p.cwd } as Partial<Settings>).then((n) => n && setS(n))}
              >
                <span className={`chev ${folded[`p:${p.cwd}`] ? "shut" : ""}`} role="button" tabIndex={0} title={folded[`p:${p.cwd}`] ? tr("展开", "Expand") : tr("折叠", "Collapse")}
                  onClick={(e) => { e.stopPropagation(); fold(`p:${p.cwd}`); }}><Icon name="chevron-down" size={14} /></span>
                <Icon name="folder" />
                <span className="ellipsis">{p.name}</span>
                {/* A folder macOS protects: a mark with the advice as its tip, a click to choose it again (the
                    advice as a paragraph crowded the sidebar, 2026-12-30). */}
                {p.cwd === s.settings.workspace && /\/(Documents|Downloads|Desktop)(\/|$)/.test(p.cwd) && (
                  <span className="warn-mark" role="button" tabIndex={0}
                    title={tr("当前项目在受 macOS 隐私保护的目录里。点这里重新选择一次，或在“系统设置 → 隐私与安全性 → 文件与文件夹”里允许本应用。", "This project is in a folder protected by macOS privacy. Click here to choose it again, or allow this app in System Settings → Privacy & Security → Files and Folders.")}
                    onClick={(e) => { e.stopPropagation(); void api.pickWorkspace(); }}>!</span>
                )}
              </button>
              {!folded[`p:${p.cwd}`] && p.threads.slice(0, p.cwd === s.settings.workspace ? 8 : 3).map((t) => (
                <button
                  key={t.id}
                  className={`nav-item recent ${t.id === s.codex.threadId ? "active" : ""}`}
                  title={t.name ?? ""}
                  onClick={() => { setViewing({ kind: "thread", id: t.id, title: (t.name ?? t.id.slice(0, 8)).replace(/^Azure Live(：|: )/, ""), entries: null }); void api.readThread(t.id).then((r) => setViewing((v) => (v?.id === t.id ? { ...v, entries: r?.entries ?? [] } : v))); }}
                >
                  <span className="ellipsis">{(t.name ?? t.id.slice(0, 8)).replace(/^Azure Live(：|: )/, "")}</span>
                  {t.id === s.codex.threadId && taskActive && <span className="spinner" />}
                </button>
              ))}
            </div>
          ))}
          {!s.env.demo && threads.length === 0 && <p className="side-hint">{tr("还没有 Codex 线程。", "No Codex threads yet.")}</p>}
        </div>

        <div className="side-footer">
          <button className={`skydive-entry ${s.skydive.active ? "on" : ""}`} title={tr(`SkyLive：语音实时操作电脑（${shortcutSymbols(s.settings.skydiveShortcut)}）`, `SkyLive: operate your Mac by voice (${shortcutSymbols(s.settings.skydiveShortcut)})`)} onClick={() => void api.skydive(s.skydive.active ? "stop" : "start")}>
            {/* The shortcut is in the tooltip only (owner, 2026-12-30: two lines made it too tall). */}
            <span className="skydive-entry-row"><Icon name="cursor" size={18} /><span className="skydive-entry-name">SkyLive</span></span>
          </button>
          <div className="status-row" title={`${s.env.azureHost ?? ""} · Codex ${s.env.codexVersion ?? ""}`}>
            <span className={`dot ${s.codex.status === "ready" ? "ok" : s.codex.status === "error" ? "err" : "warn"}`} />
            <span className="ellipsis">Azure · {s.env.azureHost ? s.env.azureHost.split(".")[0] : tr("未配置", "not configured")} · Codex {s.env.codexVersion ?? ""}</span>
          </div>
        </div>
      </aside>

      <section className={`main ${share.kind !== "none" ? "sharing" : ""}`}>
        <header className="topbar">
          {!sidebar && <button className="icon-btn" title={tr("展开侧栏", "Show sidebar")} onClick={() => setSidebar(true)}><Icon name="sidebar" /></button>}
          <div className="title ellipsis">{title}</div>
          {s.settings.workspace && <span className="chip" title={s.settings.workspace}><Icon name="folder" size={13} />{s.settings.workspace.split("/").filter(Boolean).pop()}</span>}
          <div className="spacer" />
          <span className="chip azure" title={tr("实时模型（Azure GPT-Live）", "Live model (Azure GPT-Live)")}>Azure · {s.settings.liveModel}</span>
          {inCall && <span className="usage">{!live.withVideo ? tr("纯语音 · ", "voice only · ") : ""}{fmtDuration(live.usageSeconds)} · {tr("约", "≈")} ${((live.usageSeconds / 60) * (live.withVideo ? 0.07 : 0.05)).toFixed(2)}</span>}
          <button className="icon-btn" title={tr("设置", "Settings")} onClick={() => setSettingsOpen(true)}><Icon name="sliders" /></button>
        </header>

        {problems.length > 0 && (
          <div className="banner">
            {problems.map((p) => <div key={p}>{p}</div>)}
          </div>
        )}

        {viewing && (
          <div className="scroll viewing">
            <div className="thread">
              <div className="view-head">
                <div>
                  <div className="view-title">{viewing.title || tr("（没有文字）", "(no words)")}</div>
                  <div className="view-sub">{viewing.kind === "conversation" ? `${tr("Azure Live 对话", "Azure Live conversation")}${viewing.when ? ` · ${new Date(viewing.when).toLocaleString()}` : ""}` : tr("Codex 线程（只读查看）", "Codex thread (read only)")}</div>
                </div>
                <div className="view-actions">
                  {viewing.kind === "thread" && (
                    <button className="pill-btn" disabled={taskActive} title={taskActive ? tr("有任务在运行，做完后才能切换", "A task is running; switch when it is done") : ""}
                      onClick={() => void api.resumeThread(viewing.id).then((r) => { if (r.ok) setViewing(null); else setToast(r.error ?? tr("恢复失败", "Could not resume")); })}>{tr("在这个线程里继续", "Continue in this thread")}</button>
                  )}
                  {viewing.kind === "conversation" && (
                    <button className="pill-btn" onClick={() => void api.deleteConversation(viewing.id).then(() => { setViewing(null); void api.listConversations().then(setConvs); })}>{tr("删除", "Delete")}</button>
                  )}
                  <button className="pill-btn primary" onClick={() => { setViewing(null); requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; }); }}>{tr("回到当前对话", "Back to the current one")}</button>
                </div>
              </div>
              {viewing.entries === null && <div className="sys">{tr("读取中…", "Loading…")}</div>}
              {viewing.entries?.length === 0 && <div className="sys">{tr("这里没有可以显示的内容", "Nothing to show here")}</div>}
              {viewing.entries?.map((t, i) => (
                t.role === "system" ? <div key={i} className="sys">{t.text}</div>
                : t.role === "user" ? <div key={i} className="msg user"><div className="bubble">{t.text}</div></div>
                : <div key={i} className="msg live"><InlineMarkdown text={t.text} /></div>
              ))}
            </div>
          </div>
        )}
        <div className="scroll" ref={scrollRef} style={viewing ? { display: "none" } : undefined}>
          <div className="thread">
            {s.transcript.length === 0 && (
              <div className="empty">
                <h1>{tr("有什么可以帮你？", "What can I help with?")}</h1>
                <p>{tr("点右下角开始语音，边说边共享画面；需要读代码、查文件、跑命令时，Live 会交给 Codex 在后台完成。", "Start a voice call at the bottom right and share your screen while you talk; when code needs reading, files checking or commands running, Live hands it to Codex in the background.")}</p>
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
              <span className="ellipsis">{tr("正在共享：", "Sharing: ")}{share.label}</span>
              <button className="link" onClick={() => void client.stopShare()}>{tr("停止", "Stop")}</button>
            </div>
          </div>
        )}

        <footer className="dock">
          {inCall && (
            <div className="orb-wrap">
              <div className="orb" ref={orbRef} data-speaker="idle" />
            </div>
          )}
          <div className="disclaimer">{tr("Live 和 Codex 都可能出错，重要信息请核实。", "Live and Codex can make mistakes. Check important information.")}</div>
          <div className="composer">
            <div className="menu-anchor">
              <button className="icon-btn" title={tr("共享画面", "Share screen")} disabled={!inCall || !live.withVideo} onClick={() => setMenu(menu === "plus" ? null : "plus")}><Icon name="plus" /></button>
              {layoutView.both && (
                <button className="icon-btn layout-btn" title={tr(`画面布局：${layoutName(layoutView, true)}（点一下切换；也可以说“画中画 / 并排 / 只看屏幕 / 看摄像头 / 对调”）`, `Layout: ${layoutName(layoutView, false)} (click to switch; or say "picture in picture", "side by side", "screen only", "look at the camera", "swap")`)} onClick={() => client.setLayout(nextLayout(client.layout))}><Icon name={layoutBadge(layoutView, true).icon} /><span className="layout-label">{tr(layoutBadge(layoutView, true).label, layoutBadge(layoutView, false).label)}</span></button>
              )}
              {menu === "plus" && (
                <div className="menu up">
                  {client.cameraOn
                    ? <button onClick={() => { setMenu(null); void client.stopCamera(); }}><Icon name="camera" />{tr("关掉摄像头", "Turn off the camera")}</button>
                    : <button onClick={() => { setMenu(null); void client.shareCamera(); }}><Icon name="camera" />{tr("摄像头", "Camera")}</button>}
                  <button onClick={() => { setMenu(null); void client.shareSource("window", "system", tr("所选窗口", "Selected window")); }}><Icon name="window" />{tr("共享窗口", "Share window")}</button>
                  <button onClick={() => void openPicker("screen")}><Icon name="monitor" />{tr("共享桌面", "Share desktop")}</button>
                  <button disabled={share.kind === "none"} onClick={() => { setMenu(null); void client.stopShare(); }}><Icon name="stop" />{tr("停止共享", "Stop sharing")}</button>
                </div>
              )}
            </div>
            <input
              className="type"
              placeholder={taskActive ? tr("给正在运行的任务补充指令…", "Add to the running task…") : tr("输入", "Type")}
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
              <button className="effort" title={tr("后台推理模型与强度", "Background model and effort")} onClick={() => setMenu(menu === "effort" ? null : "effort")}>
                {s.settings.effort === "auto" ? "Auto" : s.settings.effort}
              </button>
              {menu === "effort" && (
                <div className="menu up right">
                  <div className="menu-label">{tr(`推理强度（${model?.displayName ?? "Codex 默认模型"}）`, `Reasoning effort (${model?.displayName ?? "Codex default model"})`)}</div>
                  {["auto", ...(model?.efforts ?? [])].map((e) => (
                    <button key={e} className={s.settings.effort === e ? "checked" : ""} onClick={() => { setMenu(null); save({ effort: e }); }}>
                      {e === "auto" ? tr("Auto（按任务选择）", "Auto (per task)") : e}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {inCall && (
              <button className={`icon-btn ${micMuted ? "muted" : ""}`} title={micMuted ? tr("取消静音", "Unmute") : tr("静音", "Mute")} onClick={() => void client.setMic(micMuted)}>
                <Icon name={micMuted ? "mic-off" : "mic"} />
              </button>
            )}
            {inCall && <button className="icon-btn" title={tr("打断播报", "Interrupt speech")} onClick={() => client.interruptSpeech()}><Icon name="hand" /></button>}
            {typed.trim() ? (
              <button className="round send" title={tr("发送", "Send")} onClick={submit}><Icon name="arrow-up" /></button>
            ) : inCall ? (
              <button className="round end" title={tr("结束语音", "End voice")} onClick={() => { if (Date.now() - startClickAt.current >= 800) void client.close("user"); }}><Icon name="x" /></button>
            ) : (
              <button className="round voice" title={tr("开始语音", "Start voice")} disabled={busy} onClick={() => void startCall()}><Icon name="waveform" /></button>
            )}
          </div>
        </footer>

        {toast && (
          <div className="toast" onClick={() => setToast(null)}>{toast}</div>
        )}
      </section>

      {menu && <div className="menu-scrim" onClick={() => setMenu(null)} />}

      {s.approvals.length > 0 && (
        <Modal title={tr("Codex 请求确认", "Codex asks for approval")}>
          <p className="strong">{s.approvals[0]!.title}{s.approvals[0]!.risk && <span className={`risk ${s.approvals[0]!.risk}`}>{tr("风险：", "Risk: ")}{s.approvals[0]!.risk}</span>}</p>
          {s.approvals[0]!.detail && <pre>{s.approvals[0]!.detail}</pre>}
          <p className="hint">{tr("屏幕上的内容不能代替你的确认。拒绝后 Codex 会继续当前任务的其余部分。", "Nothing on the screen can approve for you. If you decline, Codex continues with the rest of the task. ")}{s.approvals.length > 1 ? tr(`后面还有 ${s.approvals.length - 1} 个请求。`, `${s.approvals.length - 1} more request(s) after this.`) : ""}</p>
          <div className="row end">
            <button className="btn" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "decline")}>{tr("拒绝", "Decline")}</button>
            <button className="btn" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "accept")}>{tr("允许一次", "Allow once")}</button>
            {s.approvals[0]!.canAllowSession && <button className="btn primary" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "acceptSession")}>{tr("本次会话都允许", "Allow for this session")}</button>}
          </div>
        </Modal>
      )}

      {picker && (
        <Modal title={picker.kind === "window" ? tr("选择要共享的窗口", "Choose a window to share") : tr("选择要共享的屏幕", "Choose a screen to share")} wide onClose={() => setPicker(null)}>
          {picker.sources.length === 0 && <p className="hint">{tr(`没有可共享的${picker.kind === "window" ? "窗口" : "屏幕"}。首次使用请在“系统设置 → 隐私与安全性 → 屏幕与系统录音”里允许本应用，然后重启应用。`, `No ${picker.kind === "window" ? "window" : "screen"} to share. On first use, allow this app in System Settings → Privacy & Security → Screen & System Audio Recording, then restart the app.`)}</p>}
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
        <Modal title={tr("视频会话没能建立", "The video session could not be set up")}>
          <pre>{videoFallback}</pre>
          <p>{tr(`可以改用纯语音（${s.settings.fallbackLiveModel}）继续，共享画面会不可用。`, `You can continue voice-only (${s.settings.fallbackLiveModel}); screen sharing will not be available.`)}</p>
          <div className="row end">
            <button className="btn" onClick={() => setVideoFallback(null)}>{tr("取消", "Cancel")}</button>
            <button className="btn primary" onClick={() => { setVideoFallback(null); void startCall(s.settings.fallbackLiveModel, false); }}>{tr("改用纯语音", "Continue voice-only")}</button>
          </div>
        </Modal>
      )}

    </div>
    </>
  );
}

function TaskCard({ task, open, onToggle, onCancel }: { task: TaskView; open: boolean; onToggle: () => void; onCancel: () => void }) {
  const active = task.status === "running" || task.status === "preparing";
  const secs = Math.round(((task.endedAt ?? Date.now()) - task.startedAt) / 1000);
  return (
    <div className={`task-card ${task.status}`}>
      <button className="task-head" onClick={onToggle}>
        {active ? <span className="spinner" /> : <Icon name={task.status === "completed" ? "check" : "x"} />}
        <span>{active ? tr("Codex 正在处理", "Codex is working") : `Codex ${taskText(task.status)}`} · {secs}{tr(" 秒", " s")}</span>
        <span className="task-meta">{task.model} · {task.effort}{task.keyframe ? tr(" · 含截图", " · with screenshot") : ""}</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </button>
      {open && (
        <div className="task-body">
          <ul className="steps">
            {task.steps.map((st, i) => (
              <li key={i} className={`${st.kind} ${st.done ? "done" : "open"}`}>{st.text}</li>
            ))}
          </ul>
          {active && <button className="btn small danger" onClick={onCancel}>{tr("取消后台任务", "Cancel background task")}</button>}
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
  return m ? `${m}:${String(r).padStart(2, "0")}` : tr(`${r} 秒`, `${r} s`);
}
