// Fixed-size video compositor. GPT-Live receives ONE track whose resolution never changes; switching
// between camera, a window and the desktop only changes what is drawn. Switching the sender between
// tracks of very different sizes left Azure answering from the previous source (verified 2026-12-22:
// window -> desktop kept reporting the window's content). Also the base for picture-in-picture.
export class VideoMixer {
  readonly width: number;
  readonly height: number;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private video: HTMLVideoElement;
  private timer: ReturnType<typeof setInterval> | null = null;
  private out: MediaStreamTrack | null = null;
  private source: MediaStreamTrack | null = null;
  private probe = document.createElement("canvas");
  private lastProbe = 0;
  private darkSince = 0;
  private black = false;
  /** P2: fractions of the source frame drawn black (password manager windows). */
  private masks: { x: number; y: number; w: number; h: number }[] = [];
  /** Called when the drawn source turns (and stays ~3 s) black, or recovers. */
  onBlackChange: ((black: boolean) => void) | null = null;

  constructor(width = 1280, height = 800, private readonly fps = 15) {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext("2d", { alpha: false })!;
    this.video = document.createElement("video");
    this.video.muted = true;
    this.video.playsInline = true;
  }

  /** The constant output track; created on first use. */
  get track(): MediaStreamTrack {
    if (!this.out) this.out = this.canvas.captureStream(this.fps).getVideoTracks()[0]!;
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

  /** RGB of the drawn frame at a point of the source (fractions of the source), or null when nothing is drawn. */
  pixelAt(fx: number, fy: number): number[] | null {
    const v = this.video;
    if (!this.source || !v.videoWidth) return null;
    const scale = Math.min(this.width / v.videoWidth, this.height / v.videoHeight);
    const w = v.videoWidth * scale, h = v.videoHeight * scale;
    const d = this.ctx.getImageData(Math.round((this.width - w) / 2 + fx * w), Math.round((this.height - h) / 2 + fy * h), 1, 1).data;
    return [d[0]!, d[1]!, d[2]!];
  }

  get maskCount(): number {
    return this.masks.length;
  }

  /** Stop drawing; the caller detaches the output track from the sender so no frames are sent. */
  clear(): void {
    this.source = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.video.srcObject = null;
    this.ctx.fillStyle = "#000";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  dispose(): void {
    this.clear();
    this.out?.stop();
    this.out = null;
  }

  private draw(): void {
    const v = this.video;
    this.ctx.fillStyle = "#000";
    this.ctx.fillRect(0, 0, this.width, this.height);
    if (!this.source || v.readyState < 2 || !v.videoWidth) return;
    const scale = Math.min(this.width / v.videoWidth, this.height / v.videoHeight);
    const w = v.videoWidth * scale;
    const h = v.videoHeight * scale;
    const ox = (this.width - w) / 2, oy = (this.height - h) / 2;
    this.ctx.drawImage(v, ox, oy, w, h);
    this.checkBlack(v);
    this.ctx.fillStyle = "#000";
    for (const m of this.masks) this.ctx.fillRect(ox + m.x * w, oy + m.y * h, m.w * w, m.h * h);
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
