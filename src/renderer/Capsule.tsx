// Skydive's floating capsule (top-centre, always on top), modelled on the Codex desktop app's
// Skydive control: what it is doing, mic, stop, and approvals without switching windows.
import { layoutBadge, layoutName } from "../shared/layout";
import { useEffect, useRef, useState } from "react";
import type { AppState } from "../shared/types";
import { Icon } from "./components/Icon";
import { setLang, tr } from "../shared/i18n";

const api = window.azureLive;

/** A long description: two lines, then "…"; a click shows all of it (the buttons below never move out of reach). */
function Detail({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`cap-detail strong ${open ? "open" : ""}`} title={open ? tr("点一下收起", "Click to collapse") : tr("点一下看全文", "Click to see it all")} onClick={() => setOpen(!open)}>
      {text}
    </div>
  );
}

/** Steps that cannot be undone: 执行 or 取消, with the seconds left (time out = cancelled, never run). */
function ConfirmBar({ text, expiresAt, auto }: { text: string; expiresAt: number; auto: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  return (
    <div className="capsule-approval confirm">
      <Detail text={`${auto ? tr("马上执行：", "Running now: ") : tr("要执行吗？", "Run this? ")}${text}`} />
      <div className="cap-actions">
        <span className="hint">{auto ? tr(`${left} 秒后执行 · 说“取消”就停`, `Runs in ${left} s · say "cancel" to stop`) : tr(`${left} 秒后自动取消 · 也可以说“确认”或“取消”`, `Cancels in ${left} s · or say "confirm" or "cancel"`)}</span>
        <button className="cap-pill" onClick={() => void api.skydive("cancelConfirm")}>{tr("取消", "Cancel")}</button>
        <button className="cap-pill primary" onClick={() => void api.skydive("confirm")}>{auto ? tr("立即执行", "Run now") : tr("执行", "Run")}</button>
      </div>
    </div>
  );
}

export function Capsule() {
  const [s, setS] = useState<AppState | null>(null);
  const [marked, setMarked] = useState(false);
  // The picture GPT-Live receives, sent by the main window while SkyLive runs; shown below, or folded away.
  const [preview, setPreview] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(() => { try { return localStorage.getItem("capPreview") !== "0"; } catch { return true; } });
  useEffect(() => api.onPreview((d) => setPreview(d)), []);
  useEffect(() => {
    const take = (st: AppState | null) => { if (st?.lang) setLang(st.lang); setS(st); };
    void api.getState().then(take);
    return api.onState(take);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void api.skydive("stop", "capsule-esc");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // The window is as tall as what it shows: the main process sizes it from this (it was fixed at 76 / 196 pt and
  // cut off the 执行 / 允许 buttons whenever the text wrapped or a confirmation and an approval came together).
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const report = () => void api.skydive("fit", String(Math.ceil(el.getBoundingClientRect().height)));
    const ro = new ResizeObserver(report);
    ro.observe(el);
    report();
    return () => ro.disconnect();
  }, [s !== null]);
  if (!s) return null;
  const sky = s.skydive;
  const lastLive = [...s.transcript].reverse().find((t) => t.role === "assistant")?.text.trim();
  const confirm = sky.confirm;
  // A pending confirmation wins: the user must see that the app is waiting for them, not that it is busy.
  const line = confirm ? tr("等你确认", "Waiting for you to confirm") : sky.phase === "acting" || sky.phase === "starting" || sky.phase === "blocked" || sky.phase === "error" ? sky.message : (lastLive ?? sky.message);
  const approval = s.approvals[0];
  const lay = { layout: s.share.layout ?? "pip", main: s.share.main ?? "screen" };

  return (
    <div className="capsule-root" ref={root}>
      {/* One look tells what is on and what each button does (owner, 2026-12-30): a status row, a row of labelled
          controls whose look shows their state, and the picture GPT-Live receives. */}
      <div className={`capsule ${sky.phase}`}>
        <div className="cap-top">
          <div className={`mini-orb ${sky.phase}`} />
          <div className="capsule-text ellipsis" title={line ?? ""}>{line ?? "SkyLive"}</div>
          <button className="cap-btn stop" title={tr(`停止 SkyLive（${s.settings.skydiveShortcut} 或 Esc）`, `Stop SkyLive (${s.settings.skydiveShortcut} or Esc)`)} onClick={() => void api.skydive("stop", "capsule-button")}><Icon name="stop" size={14} /></button>
        </div>
        <div className="cap-controls">
          <button className={`cap-chip ${s.live.micMuted ? "off-red" : "on"}`} title={s.live.micMuted ? tr("麦克风已静音：点一下恢复", "Microphone muted: click to unmute") : tr("麦克风开着：点一下静音", "Microphone on: click to mute")} onClick={() => void api.skydive("toggleMic")}>
            <Icon name={s.live.micMuted ? "mic-off" : "mic"} size={14} />{s.live.micMuted ? tr("已静音", "Muted") : tr("麦克风", "Mic")}
          </button>
          <button className={`cap-chip ${s.share.cameraOn ? "on" : ""}`} title={s.share.cameraOn ? tr("摄像头开着：点一下关掉", "Camera on: click to turn it off") : tr("摄像头关着：点一下打开（和屏幕一起画中画）", "Camera off: click to turn it on (picture-in-picture with the screen)")} onClick={() => void api.skydive("camera")}>
            <Icon name={s.share.cameraOn ? "camera" : "camera-off"} size={14} />{s.share.cameraOn ? tr("摄像头 开", "Camera on") : tr("摄像头 关", "Camera off")}
          </button>
          <span className={`cap-chip static ${s.share.kind !== "none" ? "on" : ""}`} title={tr("GPT-Live 现在看到的", "What GPT-Live sees now")}>
            <Icon name="monitor" size={14} />{shareText(s)}
          </span>
          {s.share.camera && (
            <button className="cap-chip on" title={tr(`画面布局：${layoutName(lay, true)}（点一下换下一种；也可以说“并排 / 对调 / 只看屏幕”）`, `Layout: ${layoutName(lay, false)} (click for the next; or say "side by side", "swap", "screen only")`)} onClick={() => void api.skydive("layout")}>
              <Icon name={layoutBadge(lay, true).icon} size={14} />{tr(layoutBadge(lay, true).label, layoutBadge(lay, false).label)}
            </button>
          )}
          <button className="cap-chip" title={tr("打开 / 收起 Azure Live 主窗口", "Show / hide the Azure Live window")} onClick={() => void api.skydive("showMain")}>
            <Icon name="window" size={14} />{tr("主窗口", "Window")}
          </button>
          {s.settings.saveRequests !== false && (
            <button className={`cap-chip ${marked ? "on" : ""}`} title={tr("刚才这个请求做得不对：记下来，之后整理成测试题", "The last request went wrong: note it, to become a test case later")} onClick={() => void api.skydive("markWrong").then((ok) => { if (ok) { setMarked(true); setTimeout(() => setMarked(false), 2500); } })}>
              <Icon name="x" size={14} />{marked ? tr("已记下", "Noted") : tr("不对", "Not right")}
            </button>
          )}
        </div>
      </div>
      {preview && (
        <div className="cap-preview">
          <div className="cap-preview-head">
            {s.sharePaused
              ? <span className="cap-paused">{tr("应用在操作：这段时间画面不发给 GPT-Live", "The app is at work: GPT-Live is not sent the picture meanwhile")}</span>
              : <span>{tr("GPT-Live 正在看：", "GPT-Live sees: ")}{shareText(s)}{s.share.camera ? tr(`（${layoutBadge(lay, true).label}）`, ` (${layoutBadge(lay, false).label})`) : ""}</span>}
            <button className="link" onClick={() => setShowPreview((v) => { try { localStorage.setItem("capPreview", v ? "0" : "1"); } catch { /* private window */ } return !v; })}>{showPreview ? tr("收起", "Hide") : tr("展开", "Show")}</button>
          </div>
          {showPreview && <img src={preview} alt="" className={s.sharePaused ? "paused" : ""} />}
        </div>
      )}
      {confirm && <ConfirmBar text={confirm.text} expiresAt={confirm.expiresAt} auto={Boolean(confirm.auto)} />}
      {approval && (
        <div className="capsule-approval">
          <Detail text={`${approval.title}${approval.risk ? tr(` · 风险 ${approval.risk}`, ` · risk ${approval.risk}`) : ""}`} />
          {s.approvals.length > 1 && <span className="hint">{tr(`还有 ${s.approvals.length - 1} 个待处理`, `${s.approvals.length - 1} more waiting`)}</span>}
          <div className="cap-actions">
            <button className="cap-pill" onClick={() => void api.respondApproval(approval.requestId, "decline")}>{tr("拒绝", "Decline")}</button>
            <button className="cap-pill" onClick={() => void api.respondApproval(approval.requestId, "accept")}>{tr("允许一次", "Allow once")}</button>
            {approval.canAllowSession && <button className="cap-pill primary" onClick={() => void api.respondApproval(approval.requestId, "acceptSession")}>{tr("本次会话都允许", "Allow for this session")}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** What GPT-Live sees, in a few words: "屏幕 + 摄像头", "屏幕", "窗口", "摄像头", "没有共享". */
function shareText(s: AppState): string {
  const k = s.share.kind;
  const named = k === "screen" && s.share.label && !/^(Entire screen|整个桌面|Screen|屏幕)$/i.test(s.share.label) ? s.share.label : null;
  const base = k === "screen" ? named ?? tr("屏幕", "Screen") : k === "window" ? tr("窗口", "Window") : k === "camera" ? tr("摄像头", "Camera") : tr("没有共享画面", "Nothing shared");
  return s.share.camera ? tr(`${base} + 摄像头`, `${base} + camera`) : base;
}
