// WebRTC side of a GPT-Live session. Media goes straight to Azure; the SDP exchange goes through the
// main process (which holds the key). Every data-channel event is forwarded to the main process.
import { DEFAULT_LAYOUT, layoutNote, type LayoutState } from "../../shared/layout";
import type { RendererApi, ShareKind } from "../../shared/types";
import { VideoMixer } from "./VideoMixer";
import { tr } from "../../shared/i18n";

export interface LiveClientEvents {
  onStatus(status: "connecting" | "connected" | "closed" | "error", detail?: string): void;
  onShare(kind: ShareKind, label: string | null, track: MediaStreamTrack | null): void;
  /** The mute button shows the user's own choice only: a call ending is not "muted" (the button flashed red at every
   *  hang-up, and stayed red when the app missed the hang-up, 2026-12-28). */
  onMicMuted(muted: boolean): void;
  /** The screen and the camera together: how they share the picture (the layout button shows it). */
  onLayout?(state: LayoutState, camera: boolean, screen: boolean): void;
  onError(message: string): void;
}

export class LiveClient {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private audioSender: RTCRtpSender | null = null;
  private videoSender: RTCRtpSender | null = null;
  private mic: MediaStream | null = null;
  private silent: { ctx: AudioContext; track: MediaStreamTrack } | null = null;
  private video: MediaStreamTrack | null = null;
  private mixer: VideoMixer | null = null;
  /** P2: password manager windows, as fractions of the shared frame (desktop shares only). */
  private masks: { x: number; y: number; w: number; h: number }[] = [];

  /** GPT-Live gets black frames while on (SkyLive working in an app); the preview keeps the real picture. */
  setPaused(on: boolean): void {
    this.paused = on;
    this.mixer?.setPaused(on);
  }
  private paused = false;
  /** Share of bright pixels sent to GPT-Live and shown in the preview (e2e checks). */
  get brightness(): { sent: number; shown: number } | null { return this.mixer?.brightness() ?? null; }

  setMasks(rects: { x: number; y: number; w: number; h: number }[]): void {
    this.masks = rects;
    this.mixer?.setMasks(this.shareKind === "screen" ? rects : []);
  }

  /** For the e2e test: RGB of the outgoing frame at a point of the source (fractions), or null. */
  framePixel(fx: number, fy: number): number[] | null {
    return this.mixer?.pixelAt(fx, fy) ?? null;
  }

  /** For the e2e test: how many black boxes the outgoing frames carry now. */
  get maskCount(): number {
    return this.mixer?.maskCount ?? 0;
  }
  private shareKind: ShareKind = "none";
  /** The camera, shown with the shared screen (picture-in-picture by default), or alone. */
  private cam: MediaStreamTrack | null = null;
  private layoutState: LayoutState = DEFAULT_LAYOUT;
  private shareLabel: string | null = null;
  /** What is being shared now (none, a window, a screen, the camera). */
  get sharing(): ShareKind { return this.video ? this.shareKind : this.cam ? "camera" : "none"; }
  get layout(): LayoutState { return this.layoutState; }
  get shareName(): string | null { return this.shareLabel; }
  /** The picture GPT-Live receives (the layout drawn), for the preview. */
  /** A small still of that picture (the capsule shows it while SkyLive runs). */
  previewFrame(): string | null { return this.mixer && (this.video || this.cam) ? this.mixer.snapshot() : null; }
  get outputTrack(): MediaStreamTrack | null { return this.mixer && (this.video || this.cam) ? this.mixer.track : null; }
  get cameraOn(): boolean { return Boolean(this.cam); }
  get screenOn(): boolean { return Boolean(this.video); }

  /** How the screen and the camera share the picture; GPT-Live is told what is where. */
  setLayout(s: LayoutState): void {
    this.layoutState = s;
    this.mixer?.setLayout(s);
    this.tellLayout();
    this.ev.onLayout?.(s, Boolean(this.cam), Boolean(this.video));
  }

  private tellLayout(): void {
    const note = tr(layoutNote(this.layoutState, Boolean(this.cam), Boolean(this.video), true), layoutNote(this.layoutState, Boolean(this.cam), Boolean(this.video), false));
    if (note) this.sendLocal({ type: "session.instructions.append", delegation_id: null, content: `${note}${tr("不要播报这个变化。", " Don't announce this change.")}` });
  }

  /** The camera off, the shared screen (if any) stays. */
  async stopCamera(): Promise<void> {
    const c = this.cam;
    this.cam = null;
    c?.stop();
    if (!this.video) return this.stopShare();
    await this.mixer?.setCamera(null);
    this.ev.onLayout?.(this.layoutState, false, true);
    this.ev.onShare(this.shareKind, this.shareLabel, this.video);
  }
  private audioEl: HTMLAudioElement;
  /** Speakers stay silent for the whole session (E2E runs). */
  private baseMuted = false;
  private unmuteTimer: ReturnType<typeof setTimeout> | null = null;
  private closing = false;
  private eventSeq = 0;
  private micMeter: Meter | null = null;
  private outMeter: Meter | null = null;
  sessionId: string | null = null;
  private lastSessionId: string | null = null;
  micEnabled = false;
  withVideo = false;

  constructor(
    private readonly api: RendererApi,
    private readonly ev: LiveClientEvents,
  ) {
    this.audioEl = new Audio();
    this.audioEl.autoplay = true;
  }

  get connected(): boolean {
    return this.dc?.readyState === "open";
  }

  private starting: Promise<{ ok: boolean; videoRelated?: boolean; error?: string }> | null = null;

  /** Start a session. The microphone is requested here, from the user's click. A second start while one is still
   *  connecting joins it: it used to tear the first one down halfway, leaving a call the app showed as connected with
   *  no microphone (the mute button did nothing) and no audio (2026-12-28). */
  start(model: string, withVideo: boolean): Promise<{ ok: boolean; videoRelated?: boolean; error?: string }> {
    if (this.starting) return this.starting;
    const run = this.startNow(model, withVideo)
      .catch(async (e) => {
        const msg = tr(`语音连接失败：${(e as Error)?.message ?? e}`, `The voice connection failed: ${(e as Error)?.message ?? e}`);
        this.reportError("start", e);
        await this.teardown("connect_failed", true);
        this.ev.onStatus("error", msg);
        return { ok: false, error: msg };
      })
      .finally(() => (this.starting = null));
    this.starting = run;
    return run;
  }

  /** Renderer-side failures go to main.log (they were invisible: a broken call left no trace, 2026-12-28). */
  private reportError(where: string, e: unknown): void {
    this.api.liveEvent(this.sessionId ?? "", { type: "__client_error__", where, message: String((e as Error)?.message ?? e).slice(0, 300) });
  }

  private async startNow(model: string, withVideo: boolean): Promise<{ ok: boolean; videoRelated?: boolean; error?: string }> {
    if (this.pc) await this.close("restart");
    this.closing = false;
    this.withVideo = withVideo;
    this.ev.onStatus("connecting");
    if (!(await this.api.requestMediaAccess("microphone"))) {
      const msg = tr("麦克风权限被拒绝。请在“系统设置 → 隐私与安全性 → 麦克风”里允许 Azure Live for Codex。", "Microphone access was denied. Allow Azure Live for Codex in System Settings → Privacy & Security → Microphone.");
      this.ev.onStatus("error", msg);
      return { ok: false, error: msg };
    }
    try {
      const e2e = await this.api.e2eAudio();
      // E2E runs stay silent on the speakers (other voice apps on the machine would hear them).
      this.baseMuted = Boolean(e2e);
      this.audioEl.muted = this.baseMuted;
      this.mic = e2e ? await wavAsMicrophone(e2e) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const msg = tr(`无法打开麦克风：${(e as Error).message}`, `Could not open the microphone: ${(e as Error).message}`);
      this.ev.onStatus("error", msg);
      return { ok: false, error: msg };
    }
    this.silent = makeSilentTrack();
    const pc = new RTCPeerConnection();
    this.pc = pc;
    this.audioSender = pc.addTrack(this.mic.getAudioTracks()[0]!, this.mic);
    this.micEnabled = true;
    this.ev.onMicMuted(false);
    this.videoSender = withVideo ? pc.addTransceiver("video", { direction: "sendonly" }).sender : null;
    const dc = pc.createDataChannel("oai-events");
    this.dc = dc;
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      this.audioEl.srcObject = stream;
      void this.audioEl.play().catch(() => undefined);
      this.outMeter = makeMeter(stream);
    };
    this.micMeter = makeMeter(this.mic);
    let graceTimer: ReturnType<typeof setTimeout> | null = null;
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      const st = pc.connectionState;
      if (this.sessionId) this.api.liveEvent(this.sessionId, { type: "__connection_state__", state: st });
      if (st === "connected" && graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
      if (st === "failed" && !this.closing) void this.teardown("connection_lost");
      // "disconnected" is often a short network blip that recovers by itself: give it 6 s.
      if (st === "disconnected" && !graceTimer && !this.closing) {
        graceTimer = setTimeout(() => {
          graceTimer = null;
          if (pc === this.pc && pc.connectionState !== "connected" && !this.closing) void this.teardown("connection_lost");
        }, 6000);
      }
    };
    dc.onmessage = (m) => {
      let event: any;
      try {
        event = JSON.parse(String(m.data));
      } catch {
        return;
      }
      if (this.sessionId) this.api.liveEvent(this.sessionId, event);
      if (event.type === "session.started") this.ev.onStatus("connected");
      if (event.type === "session.closed") void this.teardown(String(event.reason ?? "closed"));
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIce(pc, 3000);
    const sdp = pc.localDescription?.sdp ?? offer.sdp ?? "";
    const r = await this.api.createSession({ sdp, model, withVideo });
    if (pc !== this.pc) {
      // Closed while the session was being created (the user hung up): end the new one too, so the app does not
      // show a call nobody is connected to.
      if (r.sessionId) this.api.liveEnded(r.sessionId, "superseded");
      return { ok: false, error: "superseded" };
    }
    if (!r.ok || !r.answerSdp || !r.sessionId) {
      await this.teardown("create_failed", true);
      this.ev.onStatus("error", r.error);
      return { ok: false, videoRelated: r.videoRelated, error: r.error };
    }
    this.sessionId = r.sessionId;
    this.lastSessionId = r.sessionId;
    await pc.setRemoteDescription({ type: "answer", sdp: r.answerSdp });
    // The app shows the call as connected once the session exists; if the media never connects, end it instead of
    // leaving a silent call on screen.
    setTimeout(() => {
      if (pc === this.pc && pc.connectionState !== "connected" && !this.closing) {
        this.reportError("connect_timeout", pc.connectionState);
        void this.teardown("connect_timeout");
      }
    }, 20000);
    return { ok: true };
  }

  send(event: Record<string, unknown>): void {
    if (event.type === "__app_quit__") {
      void this.close("app_quit");
      return;
    }
    if (this.dc?.readyState === "open") this.dc.send(JSON.stringify(event));
  }

  /** E2E/debug: ask Live something without speaking (an application instruction). */
  /** Tests only: play a WAV into the test microphone, as if the person said it; resolves when it has been played,
   *  with its length in ms. Only a call started with --alc-e2e-audio has one; never the real microphone. */
  async speakE2E(bytes: Uint8Array): Promise<number> {
    const m = e2eMic;
    if (!m || !this.baseMuted) throw new Error("not a test call (--alc-e2e-audio)");
    const buf = await m.ctx.decodeAudioData(bytes.slice().buffer);
    const src = m.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(m.dest);
    await new Promise<void>((r) => { src.onended = () => r(); src.start(); });
    return Math.round(buf.duration * 1000);
  }

  ask(content: string): void {
    this.sendLocal({ type: "session.instructions.append", delegation_id: null, content });
  }

  private sendLocal(event: Record<string, unknown>): void {
    this.send({ event_id: `ui_${++this.eventSeq}`, ...event });
  }

  /** Mute keeps an audio track sending (silence): the session timeline is driven by input audio. */
  async setMic(enabled: boolean): Promise<void> {
    if (!this.audioSender || !this.mic || !this.silent) {
      this.reportError("setMic", "no call media");
      this.ev.onError(tr("语音连接已经断开，请结束这次语音再重新开始。", "The voice connection is gone. End this call and start again."));
      return;
    }
    const micTrack = this.mic.getAudioTracks()[0] ?? null;
    try {
      await this.audioSender.replaceTrack(enabled ? micTrack : this.silent.track);
    } catch (e) {
      this.reportError("setMic", e);
      this.ev.onError(tr(`切换麦克风失败：${(e as Error).message}`, `Could not switch the microphone: ${(e as Error).message}`));
      return;
    }
    this.sendLocal({ type: enabled ? "session.input_audio.unmute" : "session.input_audio.mute" });
    this.micEnabled = enabled;
    this.ev.onMicMuted(!enabled);
  }

  async shareCamera(): Promise<void> {
    if (!this.requireVideo()) return;
    if (!(await this.api.requestMediaAccess("camera"))) {
      this.ev.onError(tr("摄像头权限被拒绝。请在“系统设置 → 隐私与安全性 → 摄像头”里允许本应用。可以继续语音对话。", "Camera access was denied. Allow this app in System Settings → Privacy & Security → Camera. The voice conversation can go on."));
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15 } }, audio: false });
      const track = s.getVideoTracks()[0]!;
      // The camera joins the shared screen (picture-in-picture by default) instead of replacing it (2026-12-30).
      this.cam?.stop();
      this.cam = track;
      await this.ensureMixer();
      await this.mixer!.setCamera(track);
      if (this.video) this.setLayout(DEFAULT_LAYOUT);
      track.addEventListener("ended", () => { if (this.cam === track) void this.stopCamera(); });
      if (!this.video) this.ev.onShare("camera", track.label || tr("摄像头", "Camera"), track);
      else this.ev.onLayout?.(this.layoutState, true, true);
    } catch (e) {
      this.ev.onError(tr(`无法打开摄像头：${(e as Error).message}`, `Could not open the camera: ${(e as Error).message}`));
    }
  }

  /** Share a window or the whole screen chosen in our picker (sourceId from desktopCapturer). */
  async shareSource(kind: "window" | "screen", sourceId: string, label: string): Promise<void> {
    if (!this.requireVideo()) return;
    try {
      // "Could not start video source" when the previous capture has not let go yet (Skydive started and stopped
      // again and again in the suite, 2026-12-29): ask once more after a second before telling the user.
      const capture = async () => {
        await this.api.selectCaptureSource(sourceId);
        return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false });
      };
      let s: MediaStream;
      try {
        s = await capture();
      } catch (first) {
        this.reportError(`share-${kind}`, first);
        await new Promise((r) => setTimeout(r, 1000));
        s = await capture();
      }
      const track = s.getVideoTracks()[0]!;
      // With the system picker the user may pick a window or a display; report what was chosen.
      const surface = (track.getSettings() as { displaySurface?: string }).displaySurface;
      const actualKind = surface === "monitor" ? "screen" : surface === "window" ? "window" : kind;
      const actualLabel = sourceId === "system" ? (track.label && !/^(screen|window):/.test(track.label) ? track.label : actualKind === "window" ? tr("所选窗口", "Selected window") : tr("整个桌面", "Whole desktop")) : label;
      await this.useVideo(track, actualKind, actualLabel);
    } catch (e) {
      this.reportError(`share-${kind}-retry`, e);
      this.ev.onError(tr(`无法共享${kind === "window" ? "窗口" : "桌面"}：${(e as Error).message}。如果是首次使用，请在“系统设置 → 隐私与安全性 → 屏幕与系统录音”里允许本应用并重启。`, `Could not share the ${kind === "window" ? "window" : "desktop"}: ${(e as Error).message}. On first use, allow this app in System Settings → Privacy & Security → Screen & System Audio Recording and restart it.`));
    }
  }

  async stopShare(): Promise<void> {
    const old = this.video;
    this.video = null;
    this.shareKind = "none";
    this.cam?.stop();
    this.cam = null;
    this.layoutState = DEFAULT_LAYOUT;
    await this.videoSender?.replaceTrack(null).catch(() => undefined);
    this.mixer?.clear();
    old?.stop();
    this.ev.onShare("none", null, null);
  }

  private requireVideo(): boolean {
    // A sender can take a track as soon as the session exists; the data channel may still be opening.
    if (!this.pc || !this.sessionId) {
      this.ev.onError(tr("请先开始通话，再共享画面。", "Start a call before sharing the screen."));
      return false;
    }
    if (!this.videoSender) {
      this.ev.onError(tr("当前是纯语音会话，不能共享画面。结束后用支持视频的模型重新开始。", "This is a voice-only session and can't share the screen. End it and start again with a model that supports video."));
      return false;
    }
    return true;
  }

  /** The mixer exists and the sender carries its fixed-size track. */
  private async ensureMixer(): Promise<void> {
    if (!this.mixer) {
      this.mixer = new VideoMixer();
      this.mixer.onBlackChange = (black) => {
        if (black) {
          this.ev.onError(tr("共享的画面是黑的：系统没有给出这个窗口的内容。请确认所选窗口在屏幕上可见（开着台前调度时要把它放到当前舞台），或改为共享整个桌面。", "The shared picture is black: the system gave no content for this window. Make sure the window is visible on screen (with Stage Manager, put it on the current stage), or share the whole desktop."));
          this.sendLocal({ type: "session.instructions.append", delegation_id: null, content: tr("当前共享的画面是全黑的，你看不到任何内容。用户问到画面时，如实说画面是黑的、看不到，不要猜测。不要播报这个变化。", "The shared picture is completely black; you can't see anything. If the user asks about the screen, say plainly that it is black and you can't see it; don't guess. Don't announce this change.") });
        } else {
          this.sendLocal({ type: "session.instructions.append", delegation_id: null, content: tr("共享画面已恢复，可以根据新画面回答。不要播报这个变化。", "The shared picture is back; you can answer from it again. Don't announce this change.") });
        }
      };
    }
    if (this.videoSender!.track !== this.mixer.track) {
      await this.videoSender!.replaceTrack(this.mixer.track);
      // Screens carry small text: keep resolution and drop frame rate under constrained bandwidth
      // (the encoder otherwise starts around 480x300).
      try {
        const p = this.videoSender!.getParameters();
        p.degradationPreference = "maintain-resolution";
        if (p.encodings?.[0]) p.encodings[0].maxBitrate = 2_500_000;
        await this.videoSender!.setParameters(p);
      } catch {
        /* best effort */
      }
      this.mixer.track.contentHint = "detail";
    }
  }

  private async useVideo(track: MediaStreamTrack, kind: ShareKind, label: string): Promise<void> {
    const old = this.video;
    // The sender always carries the mixer's fixed-size track; only the drawn source changes.
    await this.ensureMixer();
    await this.mixer!.setSource(track);
    this.mixer!.setMasks(kind === "screen" ? this.masks : []);
    this.mixer!.setPaused(this.paused);
    this.mixer!.setLayout(this.layoutState);
    this.shareLabel = label;
    this.video = track;
    this.shareKind = kind;
    old?.stop();
    track.addEventListener("ended", () => {
      // The user stopped sharing from the system (or the window closed).
      if (this.video === track) void this.stopShare();
    });
    this.ev.onShare(kind, label, track);
    if (this.cam) { this.tellLayout(); this.ev.onLayout?.(this.layoutState, true, true); }
  }

  /** Captured size of the current source (for mapping frame coordinates back to the screen). None while the screen
   *  does not fill the frame (side by side, or the camera as the main picture): a point there is not on the screen. */
  sourceSize(): { srcW?: number; srcH?: number } {
    if (this.mixer && !this.mixer.screenFillsFrame) return {};
    const st = this.video?.getSettings();
    return st?.width && st?.height ? { srcW: st.width, srcH: st.height } : {};
  }

  /** Still frame of the shared source as a JPEG data URL, for delegated Codex tasks. */
  async keyframe(): Promise<string | null> {
    const track = this.video ?? this.cam;
    if (!track || track.readyState !== "live") return null;
    const v = document.createElement("video");
    v.muted = true;
    v.srcObject = new MediaStream([track]);
    try {
      await v.play();
      await new Promise((r) => (v.readyState >= 2 ? r(null) : v.addEventListener("loadeddata", () => r(null), { once: true })));
      const scale = Math.min(1, 1920 / (v.videoWidth || 1920));
      const c = document.createElement("canvas");
      c.width = Math.round((v.videoWidth || 1280) * scale);
      c.height = Math.round((v.videoHeight || 720) * scale);
      const g = c.getContext("2d")!;
      g.drawImage(v, 0, 0, c.width, c.height);
      g.fillStyle = "#000";
      for (const m of this.shareKind === "screen" ? this.masks : []) g.fillRect(m.x * c.width, m.y * c.height, m.w * c.width, m.h * c.height);
      return c.toDataURL("image/jpeg", 0.85);
    } catch {
      return null;
    } finally {
      v.pause();
      v.srcObject = null;
    }
  }

  /** Current loudness (0..1) of the user's mic and of Live's voice, for the voice orb. */
  levels(): { mic: number; out: number } {
    return { mic: this.micEnabled ? (this.micMeter?.read() ?? 0) : 0, out: this.outMeter?.read() ?? 0 };
  }

  /** Outbound media counters (no secrets); used by the E2E checks and handy when debugging. */
  async outboundStats(): Promise<{ videoTrack: string | null; framesSent: number; videoBytes: number; audioBytes: number; frameWidth: number; frameHeight: number }> {
    let framesSent = 0;
    let videoBytes = 0;
    let audioBytes = 0;
    const stats = await this.pc?.getStats();
    stats?.forEach((r: any) => {
      if (r.type === "outbound-rtp" && r.kind === "video") {
        framesSent = r.framesSent ?? r.framesEncoded ?? 0;
        videoBytes = r.bytesSent ?? 0;
      }
      if (r.type === "outbound-rtp" && r.kind === "audio") audioBytes = r.bytesSent ?? 0;
    });
    let frameWidth = 0;
    let frameHeight = 0;
    stats?.forEach((r: any) => {
      if (r.type === "outbound-rtp" && r.kind === "video") {
        frameWidth = r.frameWidth ?? 0;
        frameHeight = r.frameHeight ?? 0;
      }
    });
    return { videoTrack: this.videoSender?.track?.readyState ?? null, framesSent, videoBytes, audioBytes, frameWidth, frameHeight };
  }

  /** Stop the assistant's current speech without touching background work. */
  interruptSpeech(): void {
    this.sendLocal({ type: "session.instructions.append", delegation_id: null, content: tr("用户刚刚打断了你。立即停止当前的播报，不要重复刚才的话，安静等待用户继续。后台任务不受影响。", "The user just interrupted you. Stop speaking now, don't repeat what you said, and wait quietly for the user. Background tasks are not affected.") });
    // Restore to the session's own mute state, never to the state read here: a second interrupt
    // inside the 1.2 s window used to read muted=true and leave the speakers silent for good.
    if (this.unmuteTimer) clearTimeout(this.unmuteTimer);
    this.audioEl.muted = true;
    this.unmuteTimer = setTimeout(() => {
      this.unmuteTimer = null;
      this.audioEl.muted = this.baseMuted;
    }, 1200);
  }

  /** Graceful close: session.close, wait for session.closed, then release media. */
  async close(reason = "user"): Promise<void> {
    if (!this.pc) {
      // Nothing left here, but the app may still show a call (its media was already gone): end it there too.
      this.api.liveEnded(this.lastSessionId ?? "", reason);
      return;
    }
    this.closing = true;
    if (this.dc?.readyState === "open") {
      const closed = new Promise<void>((resolve) => {
        // The service can take a few seconds to confirm while context is still being injected
        // (it reported context_injection_incomplete); 3 s was too short once in e2e-live.
        const t = setTimeout(resolve, 8000);
        this.dc!.addEventListener("message", (m) => {
          try {
            if (JSON.parse(String(m.data)).type === "session.closed") {
              clearTimeout(t);
              resolve();
            }
          } catch {
            /* ignore */
          }
        });
      });
      this.sendLocal({ type: "session.close" });
      await closed;
    }
    await this.teardown(reason);
  }

  private async teardown(reason: string, silentStatus = false): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    this.pc = null;
    const sid = this.sessionId;
    this.sessionId = null;
    try {
      this.dc?.close();
    } catch {
      /* ignore */
    }
    pc.close();
    this.mic?.getTracks().forEach((t) => t.stop());
    this.video?.stop();
    this.silent?.track.stop();
    void this.silent?.ctx.close().catch(() => undefined);
    this.mixer?.dispose();
    this.mixer = null;
    this.micMeter?.close();
    this.outMeter?.close();
    this.micMeter = null;
    this.outMeter = null;
    this.mic = null;
    this.video = null;
    this.silent = null;
    this.audioSender = null;
    this.videoSender = null;
    this.dc = null;
    this.audioEl.srcObject = null;
    this.micEnabled = false;
    this.ev.onMicMuted(false);
    if (this.shareKind !== "none") {
      this.shareKind = "none";
      this.ev.onShare("none", null, null);
    }
    // Hung up before the session existed: the app still shows "connecting" and must hear about it too (the end button
    // did nothing until the session was created, 2026-12-28).
    if (sid) this.api.liveEnded(sid, reason);
    else if (reason === "user") this.api.liveEnded("", reason);
    if (!silentStatus) this.ev.onStatus("closed", reason);
  }
}

/** E2E only: play a WAV file into a MediaStream that stands in for the microphone. */
/** The test microphone of the current call (--alc-e2e-audio), so a test can speak into it mid-call (speakE2E). */
let e2eMic: { ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null = null;

async function wavAsMicrophone(bytes: Uint8Array): Promise<MediaStream> {
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(bytes.slice().buffer);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const dest = ctx.createMediaStreamDestination();
  e2eMic = { ctx, dest };
  src.connect(dest);
  src.start();
  // Like a real microphone's noise floor: never pure digital zero after the clip ends.
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  gain.gain.value = 0.00001;
  osc.connect(gain).connect(dest);
  osc.start();
  return dest.stream;
}

interface Meter {
  read(): number;
  close(): void;
}

function makeMeter(stream: MediaStream): Meter {
  const ctx = new AudioContext();
  const an = ctx.createAnalyser();
  an.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  return {
    read() {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      return Math.min(1, Math.sqrt(sum / buf.length) * 6);
    },
    close() {
      void ctx.close().catch(() => undefined);
    },
  };
}

function makeSilentTrack(): { ctx: AudioContext; track: MediaStreamTrack } {
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  gain.gain.value = 0.00001;
  const dest = ctx.createMediaStreamDestination();
  osc.connect(gain).connect(dest);
  osc.start();
  return { ctx, track: dest.stream.getAudioTracks()[0]! };
}

function waitForIce(pc: RTCPeerConnection, maxMs: number): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, maxMs);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(t);
        resolve();
      }
    });
  });
}
