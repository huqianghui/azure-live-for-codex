// Window placement that never leaves part of the main window outside its display. Owner, 2026-12-26: both edges of
// the main window were cut off — the window was created 1320 pt wide whatever the display, and macOS lets a window
// stick out past both sides of a narrower one (larger-text scaling, a smaller external display).

export interface Rect { x: number; y: number; width: number; height: number }

export const PREFERRED = { width: 1320, height: 880 };
/** Room left free around a window that had to shrink, so it does not touch the screen edges. */
const MARGIN = 24;

/** The first size: the preferred one, made smaller when the display's usable area is smaller, then centered. */
export function initialBounds(area: Rect, preferred = PREFERRED): Rect {
  const width = Math.min(preferred.width, Math.max(area.width - 2 * MARGIN, Math.min(area.width, 480)));
  const height = Math.min(preferred.height, Math.max(area.height - 2 * MARGIN, Math.min(area.height, 360)));
  return { x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2), width, height };
}

/** `b` moved (and shrunk only if larger than the area) so it lies entirely inside `area`. Unchanged if it fits. */
export function fitInside(b: Rect, area: Rect): Rect {
  const width = Math.min(b.width, area.width), height = Math.min(b.height, area.height);
  const x = Math.min(Math.max(b.x, area.x), area.x + area.width - width);
  const y = Math.min(Math.max(b.y, area.y), area.y + area.height - height);
  return { x, y, width, height };
}

/** The minimum size the window may be given on this display (never larger than the display itself). */
export function minSizeFor(area: Rect, min = { width: 980, height: 640 }): { width: number; height: number } {
  return { width: Math.min(min.width, area.width), height: Math.min(min.height, area.height) };
}

export const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
