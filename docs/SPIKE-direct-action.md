# Spike S8 — can GPT-Live drive actions without a Codex turn?

> Write-up of these spikes (Chinese, with recordings): [Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md)

**Date:** 2026-12-22 · **Code:** [`spikes/s8-direct-action/`](../spikes/s8-direct-action/) · **Raw results:** `spikes/s8-direct-action/results-*.jsonl`

## Question

Skydive mode through Codex costs about 5 s per step, because every click waits for a full Codex
turn that takes its own screenshot. GPT-Live-1.2 already watches the screen as a video stream.
Can it produce the click itself, and how fast and how precisely?

## Setup

- A synthetic "screen" (1280×800 canvas) sent to Azure `gpt-live-1.2` over WebRTC as the video
  track, at 1280×800 (verified in `outbound-rtp`). Ground truth is known, so each click is scored
  exactly: hit / miss and distance to the key centre. Clicks are drawn on the canvas; the final
  frame of each run was checked by eye.
- **Easy layout:** ten 150×110 keys, digits 0–9. **Hard layout:** thirty 70×44 keys, labels 10–39.
  Positions are reshuffled before every trial; the command is spoken after 2.5 s.
- Commands are synthesised Mandarin speech (“点一下数字七”) injected as the microphone.
- Latency is measured **from the end of the spoken command** to the moment the coordinates are
  available to the app. The click itself is not executed on the real desktop (not included).

## Paths tested

| Path | How the coordinates come out |
|---|---|
| 0. Session-level `tools` | — |
| A. Live says the coordinates | Live answers “坐标 x, y”; the app parses its output transcript |
| B. Responses delegation + `click` | GPT-Live delegates to `gpt-6.3-astra`; the backend calls `click(x, y)` |
| C. Client delegation + own Responses call | On `session.delegation.created` the app calls `gpt-6.3-astra` with the transcript, the current frame and `click`, `tool_choice: required` |

## Results

| Path | Layout | Trials | Hits | Pixel error | Latency median (min–max) |
|---|---|---|---|---|---|
| 0 | — | 1 | rejected: `Unknown parameter: 'session.tools'` | — | — |
| A | easy | 20 | 20 | 0–1 px | **1.69 s** (1.40–2.88) |
| A | hard | 15 | 15 | 0–2 px | **2.13 s** (1.83–2.59) |
| B (effort `low`) | easy | 10 | 9 | 0 px | 7.92 s (6.50–8.82) |
| C, `gpt-6.3-astra` `low` | easy | 10 | 10 | 0 px | 5.65 s (4.80–7.82); backend call 3.6–4.8 s |
| C, `gpt-6.1-terra` `none` | easy | 10 | 9 | 0 px | 4.55 s (4.32–5.68); backend call 2.6–4.3 s |
| C, `gpt-6.1-terra` `low` | easy | 10 | 10 | 0 px | 4.55 s (3.92–5.49) |
| C, `gpt-6.1-terra` `none` | hard | 10 | 10 | 0 px | 4.56 s (3.96–5.44) |

Findings:

1. **GPT-Live cannot call functions itself.** All tools go through delegation; the session rejects
   `tools`.
2. **GPT-Live's own vision is precise enough to click.** Path A hit every key, including 70×44 keys
   among thirty, within 2 px of the centre, about 1.7–2.1 s after the user stops talking.
3. **On Azure, Responses delegation did not receive video frames.** The backend answered
   “未收到画面截帧，无法定位” until the app attached the frame itself (`response.item.create` with an
   `input_image`, then `response.create`). The first backend response still starts before the frame
   arrives and is wasted (~3 s); this is why B is slower than C.
4. **`gpt-6.3-astra` accepts only `low`…`max` effort** (`none` rejected), so the reasoning backend
   floor for one click is about 3.6 s, plus 1.2–3.5 s until the delegation fires.
5. **`gpt-6.1-terra` (the Skydive model) is the faster backend**: about 1 s less than Astra per click,
   and it accepts `none`. But `none` and `low` take the same time, so the remaining ~3 s is image
   input and the service round trip, not reasoning. Terra is still about 2× slower than path A.
6. **One stale answer** in the pilot (not in the tables): asked for the same key twice in a row after a
   reshuffle, Live repeated the previous coordinates instead of looking again. Instructions or a
   per-step reminder must force a fresh look.
7. Twice, the first trial right after session start got no response at all (one B run, one C/Terra
   run) — a warm-up issue to handle (for example, a silent first exchange before Skydive is ready).

## What this means for Skydive mode

Path A is about 2× faster than C with Terra, 3× faster than C with Astra, and 2.5–4× faster than the Codex route, with no loss of accuracy
on these layouts. Parsing coordinates out of speech is a workaround, not an interface: a production
version needs a structured channel (for example, Live speaks a fixed short form that the app parses
and suppresses from audio), plus a check that the click landed.

## Not verified

- Real desktop content (small icons, dense text, dark themes) — synthetic keys only.
- Executing the click on the real desktop and confirming the effect; multi-step sequences.
- Whether Azure can forward frames to the Responses backend with some setting not found in the docs.
- Behaviour while the user keeps talking (barge-in during a click).

---

# Spike S9 — the same on the real desktop

**Code:** [`spikes/s9-real-desktop/`](../spikes/s9-real-desktop/) · **Raw results:** `spikes/s9-real-desktop/results-*.jsonl`

## Setup

- The real macOS Calculator (230×408 pt window, 48×48 pt keys). Chrome captures the whole screen;
  the page crops the Calculator window and fits it into the fixed 1280×800 frame sent to
  `gpt-live-1.2` (the app's mixer idea). Model coordinates are mapped back to screen points.
- Spoken step-by-step commands for `7×8=`, `9−4=`, `3+6=` (12 presses per round). Ground truth: the
  key frames and the display, read through System Events after every press.
- **Executor:** `press` performs AXPress on the accessibility element under the model's coordinate.
  Synthetic mouse events (`click`, CGEvent at the HID and session taps) were ignored by Calculator on
  this machine although `CGPreflightPostEventAccess()` was true; `@oai/sky` failed with “native pipe
  startup failed” when started from the terminal (also for the older S5 spike). Not resolved.
- Desktop lease taken with `control.py native-begin` for each run and released afterwards.

## Results

| Path | Presses | Coordinates given | On the right key | Error on hits | Speech end → coordinates | Speech end → press done |
|---|---|---|---|---|---|---|
| Live says coordinates (2 rounds) | 24 | 22 | 21 | ≤ 1.2 pt | median 2.04 s (1.36–2.48) | median 2.16 s (1.49–2.60) |
| Client delegation → `gpt-6.1-terra` `none` (1 round) | 12 | 12 | 10 (one on the key edge, press not taken) | ≤ 0.3 pt, edge hit 18 pt | median 4.64 s (4.04–5.98) | median 4.77 s (4.14–6.12) |

- Round 1 of the Live path: 12/12, all three results correct (56, 5, 9).
- Round 2: the first two calculations correct; in the third, Live twice said it could not see the
  key (“画面里看不到数字3”) and once gave (856, 648) — almost exactly the point Terra gave for its two
  misses (855, 648 and 857, 647), which is outside every key. Two models agreeing on the same wrong
  point suggests the frame itself was off at that moment (Stage Manager is on and moved the
  Calculator when Chrome launched), but the frame was not saved, so this is unverified.
- Terra is as precise as Live when it is right, but about 2.6 s slower per press, and missed 2 of 12
  outright on real frames after 40/40 on synthetic ones.

## Lessons

1. Live's own vision is enough for "press this key" on a real app at ~2 s per step.
2. Save the exact frame sent with every action; without it a miss cannot be explained.
3. Stage Manager moves windows when another app launches; the share must follow the window.
4. A press must be verified against the app state (here: the display), not assumed from coordinates.

---

# Spike S9b — one spoken task, several presses (real Calculator)

`spikes/s9-real-desktop/driver_multi.py multi-open` · results `results-multi-open.jsonl`, frames `multi-open-*-step*.jpg`

Live hears one task (“帮我在计算器上算一百二十三乘四十五，再减去六百七十八”), looks once, and says every
coordinate in order; the app presses them in sequence.

| Task | Presses | Result | Last press after speech end |
|---|---|---|---|
| 7 × 8 | 4 | 56 ✔ | 9.3 s |
| 12 + 34 | 6 | 46 ✔ | 14.7 s |
| 123 × 45 − 678 | 11 | 4,857 ✔ | 27.3 s |

All 21 presses on the right key. The pace (~2.5 s per press) is the pace of **speaking** the
coordinates. The closed-loop variant (`multi-loop`: one coordinate, delegate, app reports the
display, Live looks again) is written but **not run yet**.

# Spike S8b — can GPT-Live output text faster than speech?

1. **No text-only mode.** `output_modalities: ["text"]`, `modalities: ["text"]`, `audio.output: null`
   and `audio.output.enabled: false` are all rejected by session creation. The event reference lists
   only `session.output_audio.delta` and `session.output_transcript.delta` as model output; transcript
   fragments carry `start_ms`/`end_ms` on the session timeline and “reflect audio cadence”.
2. **Not receiving audio does not help.** Five coordinates in one answer, three runs each:

| Audio direction | 5 coordinates arrive (after speech end) | Gap between coordinates | Hits |
|---|---|---|---|
| sendrecv | 1.9 → 13.6 s | 1.9–3.3 s | 10/10 (one run spelled numbers in Chinese words — parser missed it) |
| sendonly | 1.3 → 12.2 s | 1.7–3.4 s | 15/15 |

So with GPT-Live, every action costs the time it takes to **say** it. Shorter utterances (a key name,
or a Set-of-Marks number drawn on the frame) are the only lever; **not tested yet**.

# Spike S10 — gpt-realtime-2.1 with a still frame and a `click` function

`spikes/s10-realtime-image/driver.py` · results `results-*.jsonl`. Same synthetic easy keypad as S8.
Text-only output and a required `click` tool both work on Azure. The frame is sent as an
`input_image` item (no video track).

| Model | Command | Hits | Error | Speech end (or send) → click, median |
|---|---|---|---|---|
| gpt-realtime-2.1 | voice, server VAD 300 ms | 8/10 | 10–198 px | ~2.1 s (VAD ~0.5 s) |
| gpt-realtime-2.1-mini | voice | 3/10 | 8–245 px | ~1.9 s |
| gpt-realtime-2.1 | text | 4/10 | 27–124 px | ~2.3 s |
| *GPT-Live says coordinates (S8)* | voice | 20/20 | 0–1 px | 1.7 s |

The structured output channel does not buy speed (image processing per request eats it) and the
grounding is far weaker than GPT-Live's. Not a replacement for path A.

---

# Spike S9c — closed loop, Set-of-Marks, and a task Live cannot do alone (real Calculator)

`spikes/s9-real-desktop/driver_multi.py <multi-loop|multi-marks|multi-codex>` · results `results-multi-*.jsonl`.
(The first closed-loop run failed because the spike sent `session.commentary.append` with `text`;
the field is `content`. Fixed and re-run.)

| Task (presses) | Coordinates, all at once (S9b) | **Set-of-Marks numbers, all at once** | Coordinates, closed loop |
|---|---|---|---|
| 7 × 8 = (4) | 9.3 s | **4.2 s** | 22.4 s |
| 12 + 34 = (6) | 14.7 s | **5.8 s** | 30.1 s |
| 123 × 45 − 678 = (11) | 27.3 s | **9.8 s** | 54.0 s |

All nine runs ended with the correct result. Times are from the end of speech to the last press.

- **Set-of-Marks** (numbered yellow badges drawn on every button in the frame; Live says `编号 13；编号 14…`):
  first press ~1.8 s after speech, then **~0.78 s per press** — the utterance is short. Caveat: the
  Calculator is a regular 5×4 grid, so Live may partly infer numbers from layout knowledge; an
  irregular app UI is the next check. A system notification covering two keys did not cause errors.
- **Closed loop** (one coordinate, delegate, the app presses and reports the display, Live looks
  again): reliable and self-verifying (Live announces the result) but ~4.5–5 s per press.
- **Live + Codex** (“帮我看一下 price 文件里的单价和数量，在计算器上算出总价”; a file Live cannot see):
  Live delegated at 1.0 s; `codex exec` (read-only, `gpt-6.1-terra`, effort `none`, cold start)
  answered at 37.8 s (36.8 s); Live then pressed AC 3 7 × 1 2 = with marks in 6.5 s; display
  `37 × 12 = 444` ✔. The slow part is the Codex turn, not the GUI. (`codex exec` must get a closed
  stdin; with an open pipe it waited for minutes.)
