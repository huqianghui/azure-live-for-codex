// Skydive's floating capsule (top-centre, always on top), modelled on the Codex desktop app's
// Skydive control: what it is doing, mic, stop, and approvals without switching windows.
import { useEffect, useRef, useState } from "react";
import type { AppState } from "../shared/types";
import { Icon } from "./components/Icon";
import { setLang, tr } from "../shared/i18n";

const api = window.azureLive;

/** A long description: two lines, then "…"; a click shows all of it (the buttons below never move out of reach). */
function Detail({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`cap-detail strong ${open ? "open" : ""}`} title={open ? "点一下收起" : "点一下看全文"} onClick={() => setOpen(!open)}>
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
      <Detail text={`${auto ? "马上执行：" : "要执行吗？"}${text}`} />
      <div className="cap-actions">
        <span className="hint">{auto ? `${left} 秒后执行 · 说“取消”就停` : `${left} 秒后自动取消 · 也可以说“确认”或“取消”`}</span>
        <button className="cap-pill" onClick={() => void api.skydive("cancelConfirm")}>取消</button>
        <button className="cap-pill primary" onClick={() => void api.skydive("confirm")}>{auto ? "立即执行" : "执行"}</button>
      </div>
    </div>
  );
}

export function Capsule() {
  const [s, setS] = useState<AppState | null>(null);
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
  const line = confirm ? "等你确认" : sky.phase === "acting" || sky.phase === "starting" || sky.phase === "blocked" || sky.phase === "error" ? sky.message : (lastLive ?? sky.message);
  const approval = s.approvals[0];

  return (
    <div className="capsule-root" ref={root}>
      <div className={`capsule ${sky.phase}`}>
        <div className={`mini-orb ${sky.phase}`} />
        <div className="capsule-text ellipsis" title={line ?? ""}>{line ?? "Skydive"}</div>
        {s.share.kind !== "none" && (
          <span className="cap-tag" title="正在发给 Azure 上的 GPT-Live（设置里有完整说明）">{s.share.kind === "camera" ? "摄像头" : "屏幕"} → Azure</span>
        )}
        <span className="cap-tag mode" title="操作方式（在设置里改）">{({ background: "后台", drive: "前台", dryRun: "演练", guide: "引导" } as const)[s.settings.skydiveActMode ?? "background"]}</span>
        <button className="cap-btn" title="麦克风" onClick={() => void api.skydive("toggleMic")}><Icon name="mic" size={16} /></button>
        <button className="cap-btn" title="打开主窗口" onClick={() => void api.skydive("showMain")}><Icon name="window" size={16} /></button>
        <button className="cap-btn stop" title={`停止 Skydive（${s.settings.skydiveShortcut} 或 Esc）`} onClick={() => void api.skydive("stop", "capsule-button")}><Icon name="stop" size={14} /></button>
      </div>
      {confirm && <ConfirmBar text={confirm.text} expiresAt={confirm.expiresAt} auto={Boolean(confirm.auto)} />}
      {approval && (
        <div className="capsule-approval">
          <Detail text={`${approval.title}${approval.risk ? ` · 风险 ${approval.risk}` : ""}`} />
          {s.approvals.length > 1 && <span className="hint">还有 {s.approvals.length - 1} 个待处理</span>}
          <div className="cap-actions">
            <button className="cap-pill" onClick={() => void api.respondApproval(approval.requestId, "decline")}>拒绝</button>
            <button className="cap-pill" onClick={() => void api.respondApproval(approval.requestId, "accept")}>允许一次</button>
            {approval.canAllowSession && <button className="cap-pill primary" onClick={() => void api.respondApproval(approval.requestId, "acceptSession")}>本次会话都允许</button>}
          </div>
        </div>
      )}
    </div>
  );
}
