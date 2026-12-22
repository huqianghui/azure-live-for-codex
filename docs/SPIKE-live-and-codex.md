# Spike results: Azure GPT-Live and Codex App Server

**Date:** 2026-12-22 · **Machine:** macOS 27.3, codex-cli 0.179.0 · **Azure:** Sweden Central resource
(name withheld), deployments `gpt-live-1.2`, `gpt-6.3-astra` (Codex provider `azure`, Responses API)

Raw logs stayed local (`.scratch/`). Scripts: [`spikes/`](../spikes).

## S3 — Codex App Server over stdio (real Codex, real Azure model)

Script: `spikes/s3-codex-app-server.mjs`, against a throwaway read-only project.

| Step | Result |
|---|---|
| `initialize` → `initialized` | OK in ~0.9 s; returns `codexHome`, platform |
| `model/list` | `gpt-6.3-astra` default, efforts `low/medium/high/xhigh/max/ultra/persistent`; other GPT-6.x models listed |
| `thread/list` | Returns threads created by the ChatGPT desktop app / IDE (`source: vscode`) — the store is shared |
| `thread/start {cwd, approvalPolicy: on-request, sandbox: read-only}` | OK; `provider: azure`, `model: gpt-6.3-astra`, sandbox `readOnly` |
| `turn/start {effort: low, sandboxPolicy: readOnly}` | Turn runs shell commands read-only and answers in ~20 s |
| `turn/steer {expectedTurnId}` during the first command | Accepted (`{turnId}` echoed); the final answer included the steered requirement |
| `turn/interrupt` during the first command | `{}` immediately, then `turn/completed` with `status: interrupted` within ~40 ms |

Notes:
- Assistant text arrives as `item/completed` `agentMessage` items with `phase` (`commentary` for
  progress narration). Providers may omit `phase`, so the bridge treats non-commentary text as the
  answer and falls back to the last message.
- `thread/settings/update`, `thread/realtime/*`, `clientManagedHandoffs`, `backendReasoningStatus`
  exist only with `generate-json-schema --experimental`. The app does not use them; model and effort
  are set per turn with `turn/start`.
- Another `codex app-server` was already running on the machine (started from a shell). The app
  must manage only its own child process.

## S1 — Azure GPT-Live over WebRTC (real Azure)

Script: `spikes/s1-live-server.mjs` + `spikes/s1-live-page.html` (throwaway harness; the product is
the Electron app). Video came from a canvas showing a code word, so the check needs no screen
permission and is repeatable.

| Check | Result |
|---|---|
| `POST {base}/openai/v1/live/sessions` with `api-key` header, `delegation: {type: client}` | **201 in ~1.9 s**, `session.id = live_…` |
| SDP offer with audio + send-only H.264 video + `oai-events` data channel | Answer contains `m=video` accepting video; `session.started` on the data channel |
| Video frames | Outbound H.264 bytes increase (`getStats`) |
| Session **without** any audio packets | Ended after 15 s: `context_injection_incomplete`, then `session.closed reason: expired` |
| Same with a continuous (silent) audio track | Stays up |
| “Say the code you see” via `session.instructions.append` | Spoke **“BLUE-4821”**, first transcript ~1.0 s after the request |
| Code changed on screen, asked again | Spoke the **new** code (“GREEN-七三九零”) |
| `instructions.append` telling the model to delegate | **No delegation event** — the model only *said* it had handed off. Delegation comes from real user turns |
| Spoken request (8.3 s Chinese utterance fed into the audio track) | `session.delegation.created` **~1.5 s after speech ended**; full input transcript already present |
| Empty `session.thinking.append` right after the delegation, with `acknowledgement_delay_ms: 800` | No automatic spoken acknowledgement |
| A second delegation 0.3 s into a follow-up utterance, **before** its transcript | Arrived with no new text → must not start a task (bridge links it to the running task) |
| `session.commentary.append` with the result on the original delegation id | Spoken in Chinese: “看过了，client.js 里的 API 版本是 2023 年 5 月 15 日，已经过时…” |
| `session.close` | `session.closed reason: close_requested` with final usage (96 s, 35 s) |

### Consequences for the design

1. Keep an audio track sending at all times; when the user mutes, swap in a silent track and send
   `session.input_audio.mute` rather than removing audio.
2. The bridge waits for the transcript to settle (0.6 s quiet, max 3 s) before reading the request,
   and treats delegations with no new text as part of the running task.
3. GPT-Live can claim a hand-off that never happened; the UI shows the real task state, and the
   instructions forbid stating results before the app returns them.
4. OpenAI's 1.2 changelog adds ten API voices, two of them Mandarin (`tanyang`, `bailin`). Azure rejected all ten
   on 2026-12-22 (HTTP 400 "Invalid voice", `scripts/check-voices.mjs`). The default `marin` speaks Chinese.
   Final voice choice is open (needs the owner's listening check).
