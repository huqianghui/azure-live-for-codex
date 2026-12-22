// WebRTC side of a GPT-Live session. Media goes straight to Azure; the SDP exchange goes through the
// main process (which holds the key). Every data-channel event is forwarded to the main process.
import type { RendererApi, ShareKind } from "../../shared/types";

export interface LiveClientEvents {
  onStatus(status: "connecting" | "connected" | "closed" | "error", detail?: string): void;
  onShare(kind: ShareKind, label: string | null, track: MediaStreamTrack | null): void;
  onMic(enabled: boolean): void;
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
  private shareKind: ShareKind = "none";
  private audioEl: HTMLAudioElement;
  private closing = false;
  private eventSeq = 0;
  private micMeter: Meter | null = null;
  private outMeter: Meter | null = null;
  sessionId: string | null = null;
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

  /** Start a session. The microphone is requested here, from the user's click. */
  async start(model: string, withVideo: boolean): Promise<{ ok: boolean; videoRelated?: boolean; error?: string }> {
    if (this.pc) await this.close("restart");
    this.closing = false;
    this.withVideo = withVideo;
    this.ev.onStatus("connecting");
    if (!(await this.api.requestMediaAccess("microphone"))) {
      const msg = "麦克风权限被拒绝。请在“系统设置 → 隐私与安全性 → 麦克风”里允许 Azure Live for Codex。";
      this.ev.onStatus("error", msg);
      return { ok: false, error: msg };
    }
    try {
      const e2e = await this.api.e2eAudio();
      // E2E runs stay silent on the speakers (other voice apps on the machine would hear them).
      this.audioEl.muted = Boolean(e2e);
      this.mic = e2e ? await wavAsMicrophone(e2e) : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const msg = `无法打开麦克风：${(e as Error).message}`;
      this.ev.onStatus("error", msg);
      return { ok: false, error: msg };
    }
    this.silent = makeSilentTrack();
    const pc = new RTCPeerConnection();
    this.pc = pc;
    this.audioSender = pc.addTrack(this.mic.getAudioTracks()[0]!, this.mic);
    this.micEnabled = true;
    this.ev.onMic(true);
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
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        if (!this.closing) void this.teardown(pc.connectionState === "failed" ? "connection_lost" : "disconnected");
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
    if (!r.ok || !r.answerSdp || !r.sessionId) {
      await this.teardown("create_failed", true);
      this.ev.onStatus("error", r.error);
      return { ok: false, videoRelated: r.videoRelated, error: r.error };
    }
    this.sessionId = r.sessionId;
    await pc.setRemoteDescription({ type: "answer", sdp: r.answerSdp });
    return { ok: true };
  }

  send(event: Record<string, unknown>): void {
    if (event.type === "__app_quit__") {
      void this.close("app_quit");
      return;
    }
    if (this.dc?.readyState === "open") this.dc.send(JSON.stringify(event));
  }

  private sendLocal(event: Record<string, unknown>): void {
    this.send({ event_id: `ui_${++this.eventSeq}`, ...event });
  }

  /** Mute keeps an audio track sending (silence): the session timeline is driven by input audio. */
  async setMic(enabled: boolean): Promise<void> {
    if (!this.audioSender || !this.mic || !this.silent) return;
    const micTrack = this.mic.getAudioTracks()[0] ?? null;
    await this.audioSender.replaceTrack(enabled ? micTrack : this.silent.track);
    this.sendLocal({ type: enabled ? "session.input_audio.unmute" : "session.input_audio.mute" });
    this.micEnabled = enabled;
    this.ev.onMic(enabled);
  }

  async shareCamera(): Promise<void> {
    if (!this.requireVideo()) return;
    if (!(await this.api.requestMediaAccess("camera"))) {
      this.ev.onError("摄像头权限被拒绝。请在“系统设置 → 隐私与安全性 → 摄像头”里允许本应用。可以继续语音对话。");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15 } }, audio: false });
      const track = s.getVideoTracks()[0]!;
      await this.useVideo(track, "camera", track.label || "摄像头");
    } catch (e) {
      this.ev.onError(`无法打开摄像头：${(e as Error).message}`);
    }
  }

  /** Share a window or the whole screen chosen in our picker (sourceId from desktopCapturer). */
  async shareSource(kind: "window" | "screen", sourceId: string, label: string): Promise<void> {
    if (!this.requireVideo()) return;
    try {
      await this.api.selectCaptureSource(sourceId);
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false });
      const track = s.getVideoTracks()[0]!;
      await this.useVideo(track, kind, label);
    } catch (e) {
      this.ev.onError(`无法共享${kind === "window" ? "窗口" : "桌面"}：${(e as Error).message}。如果是首次使用，请在“系统设置 → 隐私与安全性 → 屏幕与系统录音”里允许本应用并重启。`);
    }
  }

  async stopShare(): Promise<void> {
    const old = this.video;
    this.video = null;
    this.shareKind = "none";
    await this.videoSender?.replaceTrack(null).catch(() => undefined);
    old?.stop();
    this.ev.onShare("none", null, null);
  }

  private requireVideo(): boolean {
    // A sender can take a track as soon as the session exists; the data channel may still be opening.
    if (!this.pc || !this.sessionId) {
      this.ev.onError("请先开始通话，再共享画面。");
      return false;
    }
    if (!this.videoSender) {
      this.ev.onError("当前是纯语音会话，不能共享画面。结束后用支持视频的模型重新开始。");
      return false;
    }
    return true;
  }

  private async useVideo(track: MediaStreamTrack, kind: ShareKind, label: string): Promise<void> {
    const old = this.video;
    await this.videoSender!.replaceTrack(track);
    this.video = track;
    this.shareKind = kind;
    old?.stop();
    track.addEventListener("ended", () => {
      // The user stopped sharing from the system (or the window closed).
      if (this.video === track) void this.stopShare();
    });
    this.ev.onShare(kind, label, track);
  }

  /** Still frame of the shared source as a JPEG data URL, for delegated Codex tasks. */
  async keyframe(): Promise<string | null> {
    const track = this.video;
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
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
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
  async outboundStats(): Promise<{ videoTrack: string | null; framesSent: number; videoBytes: number; audioBytes: number }> {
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
    return { videoTrack: this.videoSender?.track?.readyState ?? null, framesSent, videoBytes, audioBytes };
  }

  /** Stop the assistant's current speech without touching background work. */
  interruptSpeech(): void {
    this.sendLocal({ type: "session.instructions.append", delegation_id: null, content: "用户刚刚打断了你。立即停止当前的播报，不要重复刚才的话，安静等待用户继续。后台任务不受影响。" });
    const wasMuted = this.audioEl.muted;
    this.audioEl.muted = true;
    setTimeout(() => (this.audioEl.muted = wasMuted), 1200);
  }

  /** Graceful close: session.close, wait for session.closed, then release media. */
  async close(reason = "user"): Promise<void> {
    if (!this.pc) return;
    this.closing = true;
    if (this.dc?.readyState === "open") {
      const closed = new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 3000);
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
    this.ev.onMic(false);
    if (this.shareKind !== "none") {
      this.shareKind = "none";
      this.ev.onShare("none", null, null);
    }
    if (sid) this.api.liveEnded(sid, reason);
    if (!silentStatus) this.ev.onStatus("closed", reason);
  }
}

/** E2E only: play a WAV file into a MediaStream that stands in for the microphone. */
async function wavAsMicrophone(bytes: Uint8Array): Promise<MediaStream> {
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(bytes.slice().buffer);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const dest = ctx.createMediaStreamDestination();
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
