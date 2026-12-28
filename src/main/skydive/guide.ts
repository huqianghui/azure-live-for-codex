// M3: guide mode marks — where each step would act, numbered, for the click-through overlay.
import type { OverlayMark } from "../../shared/types";
import type { AxList } from "./realtimeAct";
import type { Step } from "./route";
import { tr } from "../../shared/i18n";

export interface Rect { x: number; y: number; width: number; height: number }

/** Up to `max` marks for pressed elements that have a position, relative to `display` (global points). */
export function guideMarks(steps: Step[], list: AxList, display: Rect, max = 3): OverlayMark[] {
  const out: OverlayMark[] = [];
  steps.forEach((s, i) => {
    if (!("press" in s) || out.length >= max) return;
    const el = list.elements.find((e) => e.name === s.press);
    if (!el || !el.w || !el.h || el.x === undefined || el.y === undefined) return;
    const next = steps[i + 1];
    const then = next && "type" in next ? tr("，在这里输入", ", then type here") : "";
    out.push({ kind: "box", x: el.x - display.x, y: el.y - display.y, w: el.w, h: el.h, label: `${out.length + 1}. ${tr(`点「${s.press}」`, `click "${s.press}"`)}${then}` });
  });
  return out;
}

/** A point GPT-Live named, as a small ring. */
export function guidePoint(x: number, y: number, display: Rect, label = tr("这里", "here")): OverlayMark {
  const r = 18;
  return { kind: "point", x: x - display.x - r, y: y - display.y - r, w: 2 * r, h: 2 * r, label };
}
