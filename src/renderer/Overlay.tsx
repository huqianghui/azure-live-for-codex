// Guide mode (M3): a transparent, click-through window over the desktop that marks where to look.
// It never takes the focus or a click; marks fade after a few seconds.
import { useEffect, useState } from "react";
import type { OverlayMark } from "../shared/types";

const api = window.azureLive;
const SHOW_MS = 6000;

export function Overlay() {
  const [marks, setMarks] = useState<OverlayMark[]>([]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = api.onOverlay((m) => {
      setMarks(m);
      if (t) clearTimeout(t);
      t = setTimeout(() => setMarks([]), SHOW_MS);
    });
    return () => {
      off();
      if (t) clearTimeout(t);
    };
  }, []);
  return (
    <div className="overlay-root">
      {marks.map((m, i) => (
        <div key={i}>
          <div className={`guide-mark ${m.kind}`} style={{ left: m.x - 6, top: m.y - 6, width: m.w + 12, height: m.h + 12 }} />
          {m.label && <div className="guide-label" style={{ left: m.x - 6, top: m.y - 6 }}>{m.label}</div>}
        </div>
      ))}
    </div>
  );
}
