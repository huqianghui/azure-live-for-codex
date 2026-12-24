# Azure Live for Codex — Spec

**Status:** v1 (Live Agent mode first) · **Date:** 2026-12-22 · **Repo:** public
**Lineage:** [`docs/planning/requirements-analysis.md`](docs/planning/requirements-analysis.md) →
owner handoff (2026-12-22, kept private) → spikes ([`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md)) → this file.

## 1. Goal

Open one app on the Mac, talk to it in Chinese in real time, show it the camera, one window or the
whole desktop, choose the backend reasoning model, and let the local Codex agent do the work in the
background. The owner's existing Azure deployments and Codex configuration are reused unchanged.

## 2. First acceptance scenario

The user shares an application window and says: “看看这里的报错，帮我检查当前项目，先不要改代码”.
Live keeps talking while Codex inspects the chosen folder read-only. The user says “等一下，先查 API
版本”; the running task receives the extra instruction. The UI shows verified progress, and Live
speaks the conclusion. The user can stop sharing, interrupt speech, or cancel the background task
independently at any time.

## 3. Architecture

```
Renderer (React)                Main process (Node)                         Azure / local
 mic, camera, window/desktop     environment: login-shell env, codex path
 RTCPeerConnection  ──SDP──▶     live: POST /openai/v1/live/sessions  ─────▶ gpt-live-1.2
   audio+video ◀──────────────── media flows directly ───────────────────▶ (WebRTC)
   oai-events data channel ─IPC▶ bridge: delegations → Codex turns
                          ◀IPC─  bridge: thinking/commentary appends
 task panel, approvals           codex: own `codex app-server` child  ─stdio▶ Codex agent ─▶ gpt-6.3-astra
```

- **Same stack as the ChatGPT/Codex desktop app:** Electron + Electron Forge (Vite plugin) +
  TypeScript, React renderer, packaged as `Azure Live for Codex.app`.
- The Azure key never leaves the main process. The renderer runs with `contextIsolation`, no Node
  integration, a sandboxed preload, and a fixed IPC surface (`window.azureLive`).
- Endpoint and key come from `~/.codex/config.toml` (`model_provider` → `base_url`, `env_key`) and the
  login shell environment, so Finder launches work without a terminal.

## 4. Requirements (v1)

| ID | Requirement |
|---|---|
| R1 | Launch from Finder; find `codex`, the Codex config and the key; show a specific message for each missing piece. Quit closes the Live session, media and only our own app-server child. |
| R2 | Live session with `gpt-live-1.2`, client delegation, voice `marin` (configurable). If video negotiation fails, explain why and offer voice-only with the fallback model. |
| R3 | Microphone (always sending; silent track when muted), camera, single window, whole desktop — one video sender, switched with `replaceTrack`, old tracks stopped, system-ended shares handled, denied permissions reported. No frames after sharing stops. |
| R4 | Share changes are told to Live quietly (`session.instructions.append`, “不要播报”). |
| R5 | Codex: `initialize`/`initialized`, `model/list`, new thread by default in the chosen folder, optional resume of an existing thread, restart on crash. |
| R6 | Delegation bridge: transcript-based request, quiet acknowledgement suppression, one task per real request, follow-ups via `turn/steer` with `expectedTurnId`, cancel via `turn/interrupt`, progress via `thinking.append`, result via `commentary.append` (≤ 500 tokens) on the right delegation; four IDs (Live session, delegation, thread, turn) correlated; stale-session events dropped. |
| R7 | Backend model and effort chosen independently of the Live model; Auto picks an effort the model supports; the task panel shows the values actually sent. |
| R8 | Approvals from Codex are shown in the UI (accept/decline); Live is told to ask the user to confirm there. Screen content never authorises anything. |
| R9 | Keyframe: when sharing, a still of the shared source is attached to the delegated Codex turn (configurable). |
| R10 | Interrupt speech without cancelling the task; cancelling a task says that executed actions are not rolled back. |
| R11 | Computer use: spoken requests to operate desktop apps are delegated to Codex, which uses its own computer-use tools (reused, not reimplemented); every tool class needs the user's approval, with an optional “allow for this session”; a setting disables it. |

Next (owner wants the full scope): Live Chat / Live Reasoning modes (Responses delegation),
camera + screen picture-in-picture, Skydive-style top-centre mini panel, circle / text ink on the
overlay (numbered marks exist since 0.2.3.0, with act modes, confirmations and Esc-twice stop:
[`docs/planning/skydive-safety-and-modes.md`](docs/planning/skydive-safety-and-modes.md)), voice choice with the owner, Entra ID auth,
signing/notarisation.

## 5. Owner decisions

- 2026-12-22: native macOS app, same stack as the current ChatGPT desktop app (Electron) — not a web page.
- 2026-12-22: public GitHub repo, same process as AI-interview-vibe-coding; commit and push continuously.
- Open: final voice (source, timbre, speed) — needs the owner's listening check; macOS system TTS is not used.
