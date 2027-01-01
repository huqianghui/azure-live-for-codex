// Fixed-size video compositor. GPT-Live receives ONE track whose resolution never changes; switching
// between camera, a window and the desktop only changes what is drawn. Switching the sender between
// tracks of very different sizes left Azure answering from the previous source (verified 2026-12-22:
// window -> desktop kept reporting the window's content). Also the base for picture-in-picture.
import { DEFAULT_LAYOUT, type LayoutState } from "../../shared/layout";

type Box = { x: number; y: number; w: number; h: number };

export class VideoMixer {
  readonly width: number;
  readonly height: number;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private video: HTMLVideoElement;
  private timer: ReturnType<typeof setInterval> | null = null;
  private out: MediaStreamTrack | null = null;
  private source: MediaStreamTrack | null = null;
  /** The camera, drawn with the screen by the layout (picture-in-picture, side by side or alone). */
  private cam: MediaStreamTrack | null = null;
  private camVideo: HTMLVideoElement;
  private layout: LayoutState = DEFAULT_LAYOUT;
  private probe = document.createElement("canvas");
  private lastProbe = 0;
  private darkSince = 0;
  private black = false;
  /** P2: fractions of the source frame drawn black (password manager windows). */
  private masks: { x: number; y: number; w: number; h: number }[] = [];
  /** What GPT-Live receives: the picture drawn below, or black while paused. The picture itself (this.canvas) is
   *  what the capsule's preview shows, so the person still sees the real desktop while GPT-Live gets nothing. */
  private outCanvas: HTMLCanvasElement;
  private outCtx: CanvasRenderingContext2D;
  private paused = false;
  /** Called when the drawn source turns (and stays ~3 s) black, or recovers. */
  onBlackChange: ((black: boolean) => void) | null = null;

  constructor(width = 1280, height = 800, private readonly fps = 15) {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext("2d", { alpha: false })!;
    this.outCanvas = document.createElement("canvas");
    this.outCanvas.width = width;
    this.outCanvas.height = height;
    this.outCtx = this.outCanvas.getContext("2d", { alpha: false })!;
    this.video = document.createElement("video");
    this.video.muted = true;
    this.video.playsInline = true;
    this.camVideo = document.createElement("video");
    this.camVideo.muted = true;
    this.camVideo.playsInline = true;
  }

  /** The camera next to the shared screen (null: none). With no screen it is drawn alone. */
  async setCamera(track: MediaStreamTrack | null): Promise<void> {
    this.cam = track;
    this.camVideo.srcObject = track ? new MediaStream([track]) : null;
    if (track) await this.camVideo.play().catch(() => undefined);
    if (!this.timer && (this.source || this.cam)) this.timer = setInterval(() => this.draw(), Math.round(1000 / this.fps));
    this.draw();
  }

  setLayout(l: LayoutState): void {
    this.layout = l;
    this.draw();
  }

  /** The screen fills the whole frame (so a point GPT-Live names in the frame is a point on the screen). */
  get screenFillsFrame(): boolean {
    return Boolean(this.source) && (!this.cam || this.layout.main === "screen" && this.layout.layout !== "side");
  }

  /** The constant output track; created on first use. */
  get track(): MediaStreamTrack {
    if (!this.out) this.out = this.outCanvas.captureStream(this.fps).getVideoTracks()[0]!;
    return this.out;
  }

  /** Draw `source` letterboxed into the fixed frame from now on. */
  async setSource(source: MediaStreamTrack): Promise<void> {
    this.source = source;
    this.darkSince = 0;
    if (this.black) {
      this.black = false;
      this.onBlackChange?.(false);
    }
    this.video.srcObject = new MediaStream([source]);
    await this.video.play().catch(() => undefined);
    // setInterval keeps drawing while the window is in the background (rAF would pause).
    if (!this.timer) this.timer = setInterval(() => this.draw(), Math.round(1000 / this.fps));
    this.draw();
  }

  setMasks(rects: { x: number; y: number; w: number; h: number }[]): void {
    this.masks = rects;
    this.draw();
  }

  /** While SkyLive works in an app, GPT-Live gets a black frame (it misread the small picture and made up what the
   *  app showed, 2026-12-31); the preview keeps the real picture. */
  setPaused(on: boolean): void {
    if (this.paused === on) return;
    this.paused = on;
    this.draw();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  /** Share of bright pixels in what GPT-Live is sent, and in the picture the preview shows (for the e2e checks). */
  brightness(): { sent: number; shown: number } {
    const part = (c: HTMLCanvasElement) => {
      const g = this.probe.getContext("2d", { willReadFrequently: true })!;
      this.probe.width = 64; this.probe.height = 40;
      g.drawImage(c, 0, 0, 64, 40);
      const d = g.getImageData(0, 0, 64, 40).data;
      let bright = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i]! + d[i + 1]! + d[i + 2]! > 60) bright++;
      return bright / (d.length / 4);
    };
    return { sent: part(this.outCanvas), shown: part(this.canvas) };
  }

  /** RGB of the drawn frame at a point of the source (fractions of the source), or null when nothing is drawn. */
  pixelAt(fx: number, fy: number): number[] | null {
    const v = this.video;
    if (!this.source || !v.videoWidth) return null;
    const scale = Math.min(this.width / v.videoWidth, this.height / v.videoHeight);
    const w = v.videoWidth * scale, h = v.videoHeight * scale;
    const d = this.ctx.getImageData(Math.round((this.width - w) / 2 + fx * w), Math.round((this.height - h) / 2 + fy * h), 1, 1).data;
    return [d[0]!, d[1]!, d[2]!];
  }

  /** A small JPEG of the shared picture, for the capsule's preview (the capsule is another window): the real picture
   *  also while GPT-Live is sent black (paused). */
  snapshot(width = 320): string | null {
    if (!this.source && !this.cam) return null;
    const c = this.probe2 ??= document.createElement("canvas");
    c.width = width;
    c.height = Math.round(width * this.height / this.width);
    c.getContext("2d")!.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.6);
  }
  private probe2: HTMLCanvasElement | null = null;

  get maskCount(): number {
    return this.masks.length;
  }

  /** Stop drawing; the caller detaches the output track from the sender so no frames are sent. */
  clear(): void {
    this.source = null;
    this.cam = null;
    this.camVideo.srcObject = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.video.srcObject = null;
    this.ctx.fillStyle = "#000";
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.outCtx.fillStyle = "#000";
    this.outCtx.fillRect(0, 0, this.width, this.height);
  }

  dispose(): void {
    this.clear();
    this.out?.stop();
    this.out = null;
  }

  private draw(): void {
    this.compose();
    if (this.paused) {
      this.outCtx.fillStyle = "#000";
      this.outCtx.fillRect(0, 0, this.width, this.height);
    } else {
      this.outCtx.drawImage(this.canvas, 0, 0);
    }
  }

  private compose(): void {
    this.ctx.fillStyle = "#000";
    this.ctx.fillRect(0, 0, this.width, this.height);
    const scr = this.source && this.video.readyState >= 2 && this.video.videoWidth ? this.video : null;
    const cam = this.cam && this.camVideo.readyState >= 2 && this.camVideo.videoWidth ? this.camVideo : null;
    if (!scr && !cam) return;
    const W = this.width, H = this.height;
    const full = { x: 0, y: 0, w: W, h: H };
    // Where each goes: one alone fills the frame; together, by the layout.
    let scrBox: Box | null = null, camBox: Box | null = null, inset: "screen" | "camera" | null = null;
    if (scr && !cam) scrBox = full;
    else if (cam && !scr) camBox = full;
    else if (this.layout.layout === "side") { scrBox = { x: 0, y: 0, w: W / 2, h: H }; camBox = { x: W / 2, y: 0, w: W / 2, h: H }; }
    else if (this.layout.layout === "single") { if (this.layout.main === "screen") scrBox = full; else camBox = full; }
    else {
      // Picture-in-picture: the main one fills the frame, the other is a window bottom right, 28 % wide.
      const small = this.layout.main === "screen" ? cam! : scr!;
      const iw = W * 0.28, ih = iw * (small.videoHeight / small.videoWidth);
      const box = { x: W - iw - 16, y: H - ih - 16, w: iw, h: ih };
      if (this.layout.main === "screen") { scrBox = full; camBox = box; inset = "camera"; } else { camBox = full; scrBox = box; inset = "screen"; }
    }
    const paint = (v: HTMLVideoElement, b: Box, masks: boolean) => {
      const scale = Math.min(b.w / v.videoWidth, b.h / v.videoHeight);
      const w = v.videoWidth * scale, h = v.videoHeight * scale;
      const ox = b.x + (b.w - w) / 2, oy = b.y + (b.h - h) / 2;
      this.ctx.drawImage(v, ox, oy, w, h);
      if (masks) {
        this.ctx.fillStyle = "#000";
        for (const m of this.masks) this.ctx.fillRect(ox + m.x * w, oy + m.y * h, m.w * w, m.h * h);
      }
      return { x: ox, y: oy, w, h };
    };
    // The inset last, with a white edge, so it reads as a window over the picture.
    const order: ("screen" | "camera")[] = inset === "screen" ? ["camera", "screen"] : ["screen", "camera"];
    for (const which of order) {
      const v = which === "screen" ? scr : cam, b = which === "screen" ? scrBox : camBox;
      if (!v || !b) continue;
      const drawn = paint(v, b, which === "screen");
      if (which === inset) {
        this.ctx.strokeStyle = "#fff";
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(drawn.x - 1.5, drawn.y - 1.5, drawn.w + 3, drawn.h + 3);
      }
    }
    if (scr) this.checkBlack(scr);
  }

  /** Sample the source about once a second; macOS hands back black frames for windows it cannot
   *  capture (e.g. a window Stage Manager keeps off the current stage). */
  private checkBlack(v: HTMLVideoElement): void {
    const now = performance.now();
    if (now - this.lastProbe < 1000) return;
    this.lastProbe = now;
    this.probe.width = 64;
    this.probe.height = 40;
    const g = this.probe.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(v, 0, 0, 64, 40);
    const d = g.getImageData(0, 0, 64, 40).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]! + d[i + 1]! + d[i + 2]! > 60) bright++;
    const dark = bright / (d.length / 4) < 0.01;
    if (dark && !this.darkSince) this.darkSince = now;
    if (!dark) this.darkSince = 0;
    const black = dark && now - this.darkSince >= 3000;
    if (black !== this.black) {
      this.black = black;
      this.onBlackChange?.(black);
    }
  }
}
