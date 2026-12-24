// Skydive's floating capsule (top-centre, always on top), modelled on the Codex desktop app's
// Skydive control: what it is doing, mic, stop, and approvals without switching windows.
import { useEffect, useState } from "react";
import type { AppState } from "../shared/types";
import { Icon } from "./components/Icon";

const api = window.azureLive;

export function Capsule() {
  const [s, setS] = useState<AppState | null>(null);
  useEffect(() => {
    void api.getState().then(setS);
    return api.onState(setS);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void api.skydive("stop", "capsule-esc");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!s) return null;
  const sky = s.skydive;
  const lastLive = [...s.transcript].reverse().find((t) => t.role === "assistant")?.text.trim();
  const line = sky.phase === "acting" || sky.phase === "starting" || sky.phase === "blocked" || sky.phase === "error" ? sky.message : (lastLive ?? sky.message);
  const approval = s.approvals[0];
  return (
    <div className="capsule-root">
      <div className={`capsule ${sky.phase}`}>
        <div className={`mini-orb ${sky.phase}`} />
        <div className="capsule-text ellipsis" title={line ?? ""}>{line ?? "Skydive"}</div>
        <button className="cap-btn" title="麦克风" onClick={() => void api.skydive("toggleMic")}><Icon name="mic" size={16} /></button>
        <button className="cap-btn" title="打开主窗口" onClick={() => void api.skydive("showMain")}><Icon name="window" size={16} /></button>
        <button className="cap-btn stop" title={`停止 Skydive（${s.settings.skydiveShortcut} 或 Esc）`} onClick={() => void api.skydive("stop", "capsule-button")}><Icon name="stop" size={14} /></button>
      </div>
      {approval && (
        <div className="capsule-approval">
          <div className="ellipsis strong">{approval.title}{approval.risk ? ` · 风险 ${approval.risk}` : ""}</div>
          <div className="row end">
            <button className="cap-pill" onClick={() => void api.respondApproval(approval.requestId, "decline")}>拒绝</button>
            <button className="cap-pill" onClick={() => void api.respondApproval(approval.requestId, "accept")}>允许一次</button>
            {approval.canAllowSession && <button className="cap-pill primary" onClick={() => void api.respondApproval(approval.requestId, "acceptSession")}>本次会话都允许</button>}
          </div>
        </div>
      )}
    </div>
  );
}
