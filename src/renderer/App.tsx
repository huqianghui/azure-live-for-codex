import { useEffect, useMemo, useRef, useState } from "react";
import type { AppState, CaptureSource, Settings, ShareKind, TaskView, ThreadSummary } from "../shared/types";
import { LiveClient } from "./live/LiveClient";

const api = window.azureLive;

const STATUS_TEXT: Record<string, string> = {
  idle: "未连接",
  connecting: "连接中",
  connected: "通话中",
  closing: "正在结束",
  error: "出错",
  stopped: "未启动",
  starting: "启动中",
  ready: "就绪",
  restarting: "重启中",
};

const TASK_TEXT: Record<TaskView["status"], string> = {
  preparing: "准备中",
  running: "执行中",
  completed: "已完成",
  interrupted: "已取消",
  failed: "失败",
};

export function App() {
  const [s, setS] = useState<AppState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [share, setShare] = useState<{ kind: ShareKind; label: string | null; track: MediaStreamTrack | null }>({ kind: "none", label: null, track: null });
  const [picker, setPicker] = useState<{ kind: "window" | "screen"; sources: CaptureSource[] } | null>(null);
  const [videoFallback, setVideoFallback] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadSummary[] | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLVideoElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const client = useMemo(
    () =>
      new LiveClient(api, {
        onStatus: (st, detail) => {
          if (st === "error" && detail) setNotice(detail);
        },
        onShare: (kind, label, track) => {
          setShare({ kind, label, track });
          api.shareChanged({ kind, label });
        },
        onMic: setMicOn,
        onError: setNotice,
      }),
    [],
  );

  useEffect(() => {
    (window as unknown as { __alcStats: () => unknown }).__alcStats = () => client.outboundStats();
    void api.getState().then(setS);
    const offState = api.onState(setS);
    const offSend = api.onLiveSend((ev) => client.send(ev));
    const offKey = api.onKeyframeRequest(async (reqId) => api.keyframeResult(reqId, await client.keyframe()));
    return () => {
      offState();
      offSend();
      offKey();
    };
  }, [client]);

  useEffect(() => {
    if (previewRef.current) previewRef.current.srcObject = share.track ? new MediaStream([share.track]) : null;
  }, [share.track]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight });
  }, [s?.transcript.length, s?.transcript[s.transcript.length - 1]?.text]);

  if (!s) return <div className="loading">正在启动…</div>;

  const live = s.live;
  const inCall = live.status === "connected" || live.status === "connecting";
  const model = s.codex.models.find((m) => m.model === (s.settings.codexModel || s.codex.models.find((x) => x.isDefault)?.model));
  const save = (patch: Partial<Settings>) => void api.saveSettings(patch).then((n) => n && setS(n));
  const taskActive = s.task && (s.task.status === "running" || s.task.status === "preparing");

  async function startCall(modelName = s!.settings.liveModel, withVideo = true) {
    setNotice(null);
    setBusy(true);
    const r = await client.start(modelName, withVideo);
    setBusy(false);
    if (!r.ok && r.videoRelated) setVideoFallback(r.error ?? "视频协商失败");
  }

  async function openPicker(kind: "window" | "screen") {
    try {
      const sources = await api.listCaptureSources(kind);
      if (kind === "screen" && sources.length === 1) return void client.shareSource("screen", sources[0]!.id, sources[0]!.name);
      setPicker({ kind, sources });
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  return (
    <div className="app">
      <header className="titlebar">
        <div className="brand">Azure Live for Codex</div>
        <div className="pills">
          <span className={`pill ${live.status}`}>Live · {STATUS_TEXT[live.status]}{live.model ? ` · ${live.model}` : ""}{inCall && !live.withVideo ? " · 纯语音" : ""}</span>
          <span className={`pill ${s.codex.status}`}>Codex · {STATUS_TEXT[s.codex.status]}{s.env.codexVersion ? ` · ${s.env.codexVersion}` : ""}</span>
          {live.usageSeconds > 0 && <span className="pill muted">本次 {fmtDuration(live.usageSeconds)} · 约 ${(live.usageSeconds / 60 * (live.withVideo ? 0.07 : 0.05)).toFixed(2)}</span>}
        </div>
      </header>

      {(s.env.problems.length > 0 || s.codex.error || notice) && (
        <div className="banner">
          {s.env.problems.map((p) => <div key={p}>⚠ {p}</div>)}
          {s.codex.error && <div>⚠ Codex：{s.codex.error}</div>}
          {notice && <div>⚠ {notice} <button className="link" onClick={() => setNotice(null)}>知道了</button></div>}
        </div>
      )}

      <main className="grid">
        <aside className="panel settings">
          <h3>实时模型</h3>
          <label>Live 部署<input value={s.settings.liveModel} disabled={inCall} onChange={(e) => save({ liveModel: e.target.value })} /></label>
          <label>纯语音备用<input value={s.settings.fallbackLiveModel} disabled={inCall} onChange={(e) => save({ fallbackLiveModel: e.target.value })} /></label>
          <label>音色<input value={s.settings.voice} disabled={inCall} onChange={(e) => save({ voice: e.target.value })} /></label>
          <p className="hint">Azure：{s.env.azureHost ?? "未配置"} · 密钥 {s.env.hasAzureKey ? `已读取 ${s.env.azureKeyEnv}` : "缺失"}</p>

          <h3>后台推理（Codex）</h3>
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

          <h3>工作目录与线程</h3>
          <button onClick={() => void api.pickWorkspace()}>{s.settings.workspace ? "更换目录" : "选择目录"}</button>
          <p className="path" title={s.settings.workspace ?? ""}>{s.settings.workspace ?? "尚未选择"}</p>
          {s.settings.workspace && /\/(Documents|Downloads|Desktop)(\/|$)/.test(s.settings.workspace) && (
            <p className="hint">这个目录受 macOS 隐私保护。请通过“更换目录”在对话框里选中它，或在“系统设置 → 隐私与安全性 → 文件与文件夹”里允许本应用，否则 Codex 读不到文件。</p>
          )}
          <p className="hint">线程：{s.codex.threadId ? s.codex.threadId.slice(0, 8) + "…" : "下一个任务时新建"}</p>
          <div className="row">
            <button disabled={!!taskActive} onClick={() => void api.newThread()}>新线程</button>
            <button disabled={!!taskActive || s.codex.status !== "ready"} onClick={() => void api.listThreads().then(setThreads)}>恢复线程…</button>
            <button onClick={() => void api.restartCodex()}>重启 Codex</button>
          </div>
        </aside>

        <section className="panel stage">
          <div className="preview">
            {share.kind === "none" ? (
              <div className="placeholder">{inCall ? "未共享画面。可以共享摄像头、单个窗口或整个桌面。" : "点击“开始通话”后开始实时对话。"}</div>
            ) : (
              <video ref={previewRef} autoPlay muted playsInline />
            )}
            {share.kind !== "none" && <div className="badge rec">● 正在共享：{share.label}</div>}
            {micOn && <div className="badge mic">● 麦克风开启</div>}
          </div>
          <div className="controls">
            {!inCall ? (
              <button className="primary" disabled={busy} onClick={() => void startCall()}>开始通话</button>
            ) : (
              <button className="danger" onClick={() => void client.close("user")}>结束通话</button>
            )}
            <button disabled={!inCall} onClick={() => void client.setMic(!micOn)}>{micOn ? "静音" : "取消静音"}</button>
            <button disabled={!inCall || !live.withVideo} onClick={() => void client.shareCamera()}>摄像头</button>
            <button disabled={!inCall || !live.withVideo} onClick={() => void openPicker("window")}>共享窗口</button>
            <button disabled={!inCall || !live.withVideo} onClick={() => void openPicker("screen")}>共享桌面</button>
            <button disabled={share.kind === "none"} onClick={() => void client.stopShare()}>停止共享</button>
            <button disabled={!inCall} onClick={() => client.interruptSpeech()}>打断播报</button>
          </div>
        </section>

        <section className="panel transcript" ref={transcriptRef}>
          <h3>实时对话</h3>
          {s.transcript.length === 0 && <p className="hint">对话内容会显示在这里。</p>}
          {s.transcript.map((t) => (
            <div key={t.id} className={`line ${t.role}`}>
              {t.role !== "system" && <span className="who">{t.role === "user" ? "你" : "Live"}</span>}
              <span>{t.text}</span>
            </div>
          ))}
        </section>

        <section className="panel task">
          <div className="task-head">
            <h3>Codex 任务</h3>
            {s.task && <span className={`pill ${s.task.status}`}>{TASK_TEXT[s.task.status]}</span>}
            {s.task && <span className="hint">模型 {s.task.model} · 强度 {s.task.effort}{s.task.keyframe ? " · 已附截图" : ""}</span>}
            <span className="spacer" />
            <button className="danger" disabled={!taskActive} onClick={() => void api.cancelTask()}>取消后台任务</button>
          </div>
          {!s.task && <p className="hint">在通话里提出需要读代码、查文件、跑命令的请求，Live 会把它交给 Codex；也可以在下面直接输入文字任务。</p>}
          {s.task && (
            <div className="task-body">
              <div className="request">{s.task.request}</div>
              <ul className="steps">
                {s.task.steps.map((st, i) => (
                  <li key={i} className={`${st.kind} ${st.done ? "done" : "open"}`}>{st.done ? "✓" : "◌"} {st.text}</li>
                ))}
              </ul>
              {s.task.finalText && <pre className="final">{s.task.finalText}</pre>}
            </div>
          )}
          <form className="typed" onSubmit={(e) => { e.preventDefault(); void api.submitText(typed); setTyped(""); }}>
            <input placeholder={taskActive ? "给正在运行的任务补充指令…" : "直接输入文字任务交给 Codex…"} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button type="submit" disabled={!typed.trim()}>{taskActive ? "补充" : "发送"}</button>
          </form>
        </section>
      </main>

      {s.approvals.length > 0 && (
        <div className="modal">
          <div className="dialog">
            <h3>Codex 请求确认</h3>
            <p className="strong">{s.approvals[0]!.title}</p>
            {s.approvals[0]!.detail && <pre>{s.approvals[0]!.detail}</pre>}
            <p className="hint">屏幕上的内容不能代替你的确认。拒绝后 Codex 会继续当前任务的其余部分。</p>
            <div className="row end">
              <button onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "decline")}>拒绝</button>
              <button className="primary" onClick={() => void api.respondApproval(s.approvals[0]!.requestId, "accept")}>允许</button>
            </div>
          </div>
        </div>
      )}

      {picker && (
        <div className="modal" onClick={() => setPicker(null)}>
          <div className="dialog wide" onClick={(e) => e.stopPropagation()}>
            <h3>{picker.kind === "window" ? "选择要共享的窗口" : "选择要共享的屏幕"}</h3>
            {picker.sources.length === 0 && <p className="hint">没有可共享的{picker.kind === "window" ? "窗口" : "屏幕"}。如果是首次使用，请在系统设置里允许屏幕录制。</p>}
            <div className="sources">
              {picker.sources.map((src) => (
                <button key={src.id} className="source" onClick={() => { setPicker(null); void client.shareSource(picker.kind, src.id, src.name); }}>
                  <img src={src.thumbnail} alt="" />
                  <span>{src.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {videoFallback && (
        <div className="modal">
          <div className="dialog">
            <h3>视频会话没能建立</h3>
            <pre>{videoFallback}</pre>
            <p>可以改用纯语音（{s.settings.fallbackLiveModel}）继续，共享画面会不可用。</p>
            <div className="row end">
              <button onClick={() => setVideoFallback(null)}>取消</button>
              <button className="primary" onClick={() => { setVideoFallback(null); void startCall(s.settings.fallbackLiveModel, false); }}>改用纯语音</button>
            </div>
          </div>
        </div>
      )}

      {threads && (
        <div className="modal" onClick={() => setThreads(null)}>
          <div className="dialog wide" onClick={(e) => e.stopPropagation()}>
            <h3>恢复已有 Codex 线程</h3>
            <p className="hint">包括 ChatGPT 桌面版创建的线程。正在别处运行的线程不能恢复，避免两个客户端同时控制。</p>
            <ul className="threads">
              {threads.map((t) => (
                <li key={t.id}>
                  <button onClick={() => void api.resumeThread(t.id).then((r) => { if (!r.ok) setNotice(r.error ?? "恢复失败"); setThreads(null); })}>
                    <strong>{t.name ?? t.id.slice(0, 8)}</strong>
                    <span className="hint">{t.cwd} {t.source ? `· ${t.source}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m} 分 ${s} 秒` : `${s} 秒`;
}
