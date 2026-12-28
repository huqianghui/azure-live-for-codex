// 试听: a short audio-only GPT-Live session in the chosen voice that greets once, then closes.
// Separate from the main call; the microphone carries silence (input audio drives the timeline).
import type { RendererApi } from "../../shared/types";
import { tr } from "../../shared/i18n";

export interface PreviewResult {
  ok: boolean;
  error?: string;
  spoken?: string;
  /** ms from start to the first output-transcript words. */
  firstAudioMs?: number;
  /** ms from start until the decoded audio from Live was audible (RMS above 0.01). */
  firstSoundMs?: number;
  /** Highest RMS of the decoded audio (Web Audio analyser on the received track); ~0 means silence. */
  peakRms?: number;
  /** How many 50 ms windows were audible. */
  audibleWindows?: number;
  /** RTP audio bytes received from Live. */
  audioBytes?: number;
}

async function receivedBytes(pc: RTCPeerConnection): Promise<number> {
  let bytes = 0;
  (await pc.getStats()).forEach((r: { type: string; kind?: string; bytesReceived?: number }) => {
    if (r.type === "inbound-rtp" && r.kind === "audio") bytes += r.bytesReceived ?? 0;
  });
  return bytes;
}


export async function previewVoice(api: RendererApi, voice: string, opts: { maxMs?: number; muted?: boolean; closeAfterStart?: boolean } = {}): Promise<PreviewResult> {
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  gain.gain.value = 0.00001;
  const dest = ctx.createMediaStreamDestination();
  osc.connect(gain).connect(dest);
  osc.start();
  const pc = new RTCPeerConnection();
  pc.addTrack(dest.stream.getAudioTracks()[0]!, dest.stream);
  const dc = pc.createDataChannel("oai-events");
  const audio = new Audio();
  audio.autoplay = true;
  audio.muted = Boolean(opts.muted); // the analyser below still measures the received track
  const t0 = performance.now();
  let spoken = "";
  let firstAudioMs: number | undefined;
  let lastDelta = 0;
  let firstSoundMs: number | undefined;
  let peakRms = 0;
  let audibleWindows = 0;
  let meter: ReturnType<typeof setInterval> | undefined;
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
    void audio.play().catch(() => undefined);
    // Measure what was actually decoded. (inbound-rtp totalAudioEnergy stays 0 in this Electron build.)
    if (e.track.kind !== "audio" || meter) return;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    ctx.createMediaStreamSource(new MediaStream([e.track])).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    meter = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      const rms = Math.sqrt(sum / buf.length);
      peakRms = Math.max(peakRms, rms);
      if (rms > 0.01) {
        audibleWindows++;
        firstSoundMs ??= Math.round(performance.now() - t0);
      }
    }, 50);
  };
  dc.onmessage = (m) => {
    try {
      const ev = JSON.parse(String(m.data));
      if (ev.type === "session.output_transcript.delta") {
        spoken += ev.delta;
        lastDelta = performance.now();
        firstAudioMs ??= Math.round(performance.now() - t0);
      }
    } catch {
      /* ignore */
    }
  };
  const cleanup = async () => {
    try {
      if (dc.readyState === "open") dc.send(JSON.stringify({ type: "session.close", event_id: "preview_close" }));
    } catch {
      /* ignore */
    }
    await new Promise((r) => setTimeout(r, 400));
    if (meter) clearInterval(meter);
    pc.close();
    void ctx.close().catch(() => undefined);
    audio.srcObject = null;
  };
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await new Promise<void>((resolve) => {
      if (pc.iceGatheringState === "complete") return resolve();
      const t = setTimeout(resolve, 3000);
      pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && (clearTimeout(t), resolve()));
    });
    const r = await api.createPreviewSession({ sdp: pc.localDescription?.sdp ?? offer.sdp ?? "", voice });
    if (!r.ok || !r.answerSdp) {
      await cleanup();
      return { ok: false, error: r.error ?? tr("创建会话失败", "Could not create the session") };
    }
    await pc.setRemoteDescription({ type: "answer", sdp: r.answerSdp });
    if (opts.closeAfterStart) {
      await cleanup();
      return { ok: true };
    }
    const maxMs = opts.maxMs ?? 15000;
    // Wait until the greeting has been spoken (no new words for 1.5 s) or the time limit.
    while (performance.now() - t0 < maxMs) {
      await new Promise((r) => setTimeout(r, 200));
      if (spoken && performance.now() - lastDelta > 1500) break;
    }
    await new Promise((r) => setTimeout(r, 800)); // let the last audio play out
    const audioBytes = await receivedBytes(pc).catch(() => 0);
    await cleanup();
    return { ok: true, spoken, firstAudioMs, firstSoundMs, peakRms: Math.round(peakRms * 1000) / 1000, audibleWindows, audioBytes };
  } catch (e) {
    await cleanup();
    return { ok: false, error: (e as Error).message };
  }
}
