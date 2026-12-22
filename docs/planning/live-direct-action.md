# Live direct action — owner requirements, test cases, implementation handoff

**Date:** 2026-12-22 · **Evidence:** [`../SPIKE-direct-action.md`](../SPIKE-direct-action.md) (S8, S8b, S9, S9b, S10)

## 1. Owner requirements (2026-12-22)

1. **Extreme speed and experience.** The Skydive-style mode must feel immediate; every hop that adds
   seconds has to justify itself.
2. **Use the owner's own Azure models**: `gpt-live-1.2` for seeing, hearing and talking; reasoning
   models chosen independently. For a reasoning backend on screen actions, `gpt-6.1-terra` (the
   Skydive model) is the reference, not `gpt-6.3-astra`.
3. **Complex tasks stay with Codex.** Anything that needs files, a terminal, tools (MCP, web) or
   multi-step reasoning over the project goes to the Codex agent, as today. Live handling simple GUI
   steps must not take that path away.
4. **Measure before building.** Every option is tested with ground truth (synthetic frames, then the
   real desktop) and recorded; only what tests well is implemented.
5. The app changes are made in this repository's own sessions, from this handoff.

## 2. Test cases and status

| ID | Case | Status | Result (short) |
|---|---|---|---|
| S8-0 | Session-level `tools` on GPT-Live | done | rejected: `Unknown parameter: 'session.tools'` |
| S8-A | Live says coordinates, synthetic easy / hard keypad | done | 20/20, 15/15; 0–2 px; 1.7 / 2.1 s |
| S8-B | Responses delegation + `click` (Astra `low`) | done | 9/10; 7.9 s; Azure did not forward frames, app had to attach one |
| S8-C | Client delegation + own Responses call, Astra / Terra | done | Astra 5.7 s, Terra 4.6 s, 0 px; Terra `none` ≈ `low` |
| S8b-1 | Text-only output on GPT-Live (4 config spellings) | done | all rejected; output is audio + timed transcript |
| S8b-2 | `sendonly` audio to speed up the transcript | done | no change; ~2–3 s per spoken coordinate |
| S9-A | Real Calculator, Live says coordinates, per key | done | 21/24 on the right key, ≤1.2 pt; 2.2 s to press done |
| S9-T | Real Calculator, Terra `none`, per key | done | 10/12 (one edge hit not taken); 4.8 s |
| S9b-open | Real Calculator, one spoken task, Live lists all coordinates | done | 3/3 tasks, 21/21 presses, up to 11 presses in 27 s |
| S9b-loop | Same, one coordinate per turn, app reports the display back | done | 3/3 correct, self-verifying; ~4.5–5 s per press (2× slower than all-at-once) |
| S9-SoM | Set-of-Marks: numbered marks on the frame, Live says only the number | done | 3/3 correct; 4.2 / 5.8 / 9.8 s for 4 / 6 / 11 presses, ~0.78 s per press — **fastest** |
| S9-hybrid | File value via Codex, then Live presses the keys | done | 444 ✔; Codex 36.8 s (cold `codex exec`), Live presses 6.5 s |
| S9-name | Live says a key name, app resolves it in the accessibility tree | **not built** | unverified |
| S10 | `gpt-realtime-2.1` / `-mini`, still frame + `click`, text only | done | 8/10 and 3/10, 10–245 px, ~2 s — worse grounding, no faster |
| C-1 | Complex task through Codex (read-only project check, steer, MCP lookup) | done earlier | 33–56 s per task (`VERIFICATION.md`) — the reference for section 3.3 |

Open issues found while testing: synthetic mouse events were ignored by Calculator (AXPress worked);
`@oai/sky` would not start from the terminal; Stage Manager moved the Calculator when Chrome
launched; two models once agreed on the same wrong point and the frame was not saved.

## 3. Implementation handoff

### 3.1 Build now (tested well)

**Fast path in Skydive mode: Live points, the app acts — by mark number first.**

- **Set-of-Marks is the default pointing channel** (S9-SoM: ~3× faster than spoken coordinates).
  Draw small numbered badges on actionable elements (from the accessibility tree) into the video
  mixer only, never on the user's screen; Live answers `编号 N；编号 M…`. Fall back to coordinates
  for targets without an accessibility element.
- Offer **closed-loop mode** (report the app state back after each press) for tasks where a wrong
  press is costly; it is 2× slower but verifies itself.

- Live gets the shared screen through the existing 1280×800 mixer, and instructions to answer a
  pointing request with a fixed short form (`坐标 x, y`; for several steps, a `;`-separated list).
- The app parses the **output transcript** (also Chinese numerals: one run said “六百五十”), maps frame
  coordinates to screen points through the mixer's crop/scale, and performs the action on the element
  under that point (AXPress first; mouse events as fallback per app).
- **Verify every action** against the app state (accessibility value / a fresh frame); report a miss
  instead of continuing blindly.
- **Save the exact frame** sent at each action with the coordinates, for diagnosis.
- Keep the spoken coordinates out of the user's ear (mute or duck Live's audio while it is reading
  out coordinates), since the transcript is the only output channel.
- Warm the session before the first action (two first trials after session start got no response).
- Re-look guard: instruct Live to look again at every request (it once repeated old coordinates for
  a repeated request after the layout changed).

### 3.2 Keep as is

- Codex path for everything else (section 1, item 3). When a request needs files, commands, tools or
  planning beyond pointing, Live delegates exactly as now.
- Terra is the backend when a pointing step needs judgement Live cannot give; it is ~2× slower than
  Live on the same frame and was not more accurate in these tests. Not on the default path.

### 3.3 Do not build yet

- `gpt-realtime-2.1` as the pointer (S10: weaker grounding, no speed gain).
- Responses delegation for clicks (S8-B: slowest, frames not forwarded on Azure).
- Key-name pointing (S9-name) until tested; Set-of-Marks on an irregular app UI still to check.

## 4. Next tests (need the desktop, ~4 min each)

1. S9b-loop: closed loop per step, three Calculator tasks.
2. Set-of-Marks vs coordinates, same tasks: time per press and hit rate.
3. A GUI task Live should **not** finish alone (for example, reading a value from one app and entering
   it in another after a calculation), to mark where the Codex path takes over.
