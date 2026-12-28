// Skydive's fast channel: GPT-Live reads the shared frame and SAYS where to click (spike S8: 35/35
// hits, 1.7–2.1 s); the app parses that and clicks through the native executor. Pure helpers here.

/** Geometry of the fixed-size frame GPT-Live sees: the shared display letterboxed into it. */
export interface FrameGeometry {
  frameW: number; // 1280
  frameH: number; // 800
  srcW: number; // captured video width (pixels)
  srcH: number;
  display: { x: number; y: number; width: number; height: number }; // the shared display, in screen points
}

/**
 * Find "点击 x, y" (or "click x, y" in English mode) in Live's output (Arabic numerals, comma / space / 、 between). Returns null for
 * anything else, so ordinary speech that happens to contain numbers is not clicked.
 */
export function parseClick(text: string): { x: number; y: number } | null {
  const m = /(?:点击|\bclick(?:\s+at)?)\s*[（(]?\s*(\d{1,4})\s*[,，、 ]\s*(\d{1,4})\s*[)）]?/i.exec(text);
  if (!m) return null;
  return { x: Number(m[1]), y: Number(m[2]) };
}

/** Map a point in GPT-Live's frame to global screen points; null when it falls in the letterbox bars. */
export function frameToScreen(p: { x: number; y: number }, g: FrameGeometry): { x: number; y: number } | null {
  const scale = Math.min(g.frameW / g.srcW, g.frameH / g.srcH);
  const drawnW = g.srcW * scale;
  const drawnH = g.srcH * scale;
  const ox = (g.frameW - drawnW) / 2;
  const oy = (g.frameH - drawnH) / 2;
  const u = (p.x - ox) / drawnW;
  const v = (p.y - oy) / drawnH;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return { x: Math.round(g.display.x + u * g.display.width), y: Math.round(g.display.y + v * g.display.height) };
}

export const DIRECT_CLICK_INSTRUCTIONS =
  "Skydive 快速点击：如果用户只是要点当前共享画面里一眼能看到的某一个按钮、图标或位置，不要委派，" +
  "先看最新的画面，然后只说一句“点击 x, y”——x、y 是这个目标中心在 1280×800 画面里的像素坐标，用阿拉伯数字，原点在左上角——不说别的话。" +
  "每次都要重新看最新画面，不要沿用上一次的坐标。需要多步操作、输入文字，或目标不在画面里时，照常委派给后台。";
