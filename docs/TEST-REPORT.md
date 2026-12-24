# Test report — 2026-12-24 (build 0.2.3.0, installed app)

Act modes, confirmations, Esc stop, instant commands, masks and the settings page. Everything that operates the desktop
ran against the test app `alc-fixture` unless marked; real Azure (`gpt-live-1.2`, `gpt-realtime-2.1`).

| Suite | What it covers | Result |
|---|---|---|
| `npm test` (*unit*) | gate (risk words, password requests, confirm answers), modes in `route()`, instant grammar, guide marks, notes, masks, Esc detector and stop sequence, shortcut symbols, session-end text, plus everything before | **147/147** |
| `scripts/e2e-fixture.mjs --drive` | helper against the test app: background press / type / replace / return / keys / scroll without activation, password field and stale element refused, stop mid-action, Chinese app names, background open, drive activation and takeover | **17/17** (twice) |
| `scripts/e2e-skydive-modes.mjs` | installed app, typed requests: instant open behind, silent press, replace, 发送 confirmed, 删除 cancelled, password refused and not logged, instant scroll, dry run, Codex held, guide marks, **real Esc ×2**, password window masked in the outgoing frame | **12/12** |
| `scripts/e2e-skydive-scenarios.mjs 2` | S11's 31 scenarios on Calculator, System Settings, Finder, Safari, TextEdit (drive mode; 提交订单 confirmed through the capsule) | **58/60** — two round-1 misses from test timing / input during drive mode, both passed in round 2 |

Still needs a person: the look of the guide marks, a real camera, a real 1Password window.

## Earlier: 2026-12-22 (build 0.2.0.0, installed app `/Applications/Azure Live for Codex.app`)

Everything below ran on the owner's Mac against **real Azure** (`gpt-live-1.2`, `gpt-live-1`,
`gpt-6.1-terra`, `gpt-6.3-astra`, Sweden Central, S0) and the **real Codex** (`codex-cli 0.179.0`,
`@oai/sky` computer use), unless marked *unit*. Microphone input in automated runs is synthesised
speech injected with `--alc-e2e-audio`; the camera is Chromium's test pattern. Details and history:
[`VERIFICATION.md`](VERIFICATION.md).

## Automated suites (final run of the day)

| Suite | What it covers | Result |
|---|---|---|
| `npm test` (*unit*) | delegation bridge, JSON-RPC, env/config discovery, session creation & error mapping (400/401/429), Skydive lease + controller + warm-up, click parsing + frame→screen mapping, inline Markdown | **44/44** |
| `scripts/e2e-live.mjs` | Finder-style launch, voice request → one Codex task, spoken follow-up steered into it, keyframe, read-only answer spoken back, no frames after stop, graceful close, our app-server stopped on quit | **14/14** |
| `scripts/e2e-share.mjs` | window (macOS picker, owner picks) and whole desktop, window → desktop switch, saved-frame colour checks, no frames after stop | **10/10** (with the owner); desktop-only **7/7** unattended |
| `scripts/e2e-computer-use.mjs` | spoken “open Calculator, 12 × 34” → Codex + `@oai/sky` presses keys → 408 spoken | **9/9** at 17:18; see *intermittent* below |
| `scripts/e2e-skydive.mjs` | Control+Space path: lease once, voice + desktop on, warm executor, three spoken steps on Calculator, lease released | **7/7** (11.6 / 13.4 / 9.1 s per step) |
| `scripts/e2e-extra.mjs` | settings persist; app-server SIGKILL → restart → next task works; typed task; cancel (27–35 ms); read-only write refused; voice-only `gpt-live-1`; unknown deployment message; mute keeps audio flowing; resume an earlier thread; Skydive blocked by another agent's lease | **9/10** + item f re-checked by hand after a test-timing fix |
| `scripts/check-voices.mjs` | every listed voice speaks on the deployment: decoded audio audible ≥0.5 s (Web Audio RMS) and a spoken transcript | **30/30** (11 needed a retry after a transient network error; first sound 3.8–13.3 s) |
| Voice 试听 | Marin says the sample line in the installed app | audible after **4.7 s**, peak RMS 0.108 |

## Known issues found today and their state

| Issue | State |
|---|---|
| Codex's computer-use tool sometimes fails to read the screen and Codex computes the answer instead | **Intermittent**: 3 of 5 normal-mode runs pressed the keys; both failures happened while another agent was recording/operating the desktop. Skydive path 3/3 runs fine. Cause not proven. The e2e now fails on any such fallback. |
| Azure S0 limits new live sessions to about 10 per minute | Message “请 N 秒后再试” in the app; scripts pace themselves |
| Mouse-move takeover cannot tell the tool's pointer moves from the user's | Off by default (experimental setting) |
| GPT-Live misread one digit (PURPLE-5830 → “58830”) once | Exact values should come from the keyframe / Codex, not live video alone |
| Fast click channel (Live says “点击 x, y”) | Implemented + unit-tested; **real-desktop run pending the Accessibility grant** for the app |

## Left for the owner (cannot be automated)

1. Real microphone: talk, interrupt Live mid-sentence (full duplex feel, echo).
2. Real camera.
3. Voice choice (30 GPT-Live voices, 试听 in Settings). The 8 older Realtime voices were dropped: not GPT-Live voices.
4. Grant **Accessibility** to Azure Live for Codex once, so the fast click channel can be measured.
5. Overall feel of Skydive (capsule, Control+Space, Esc).

## Model-choice spikes (direct to Azure, not through the app) — 2026-12-23

| Spike | What | Result |
|---|---|---|
| S10b | `gpt-realtime-2.1` on a synthetic keypad: Set-of-Marks letters, element names, three keys in one call | 10/10 each; mini 10/10 and 9/10 |
| S10c | `gpt-realtime-2.1` names Calculator keys from the accessibility tree (S9's recordings) | key sequences 21/21 correct; 19/21 pressed (Calculator window closed mid-test twice) |
| S11 | the app's `route()` + silent acting on Calculator, System Settings, Finder, a Safari page, TextEdit, this Electron app, plus 7 routing requests; 5 rounds × spoken / typed | **309/310**; speech end → done 1.2–2.1 s (median) |
| S11 controls | GPT-Live speaking mark numbers / coordinates on Calculator (5 rounds); Codex + terra + `@oai/sky` (5 rounds) | 15/15 and 15/15 (5.0–11.6 s and 9.2–26.0 s); 25/30 (8.6–13.6 s per step; TextEdit 0/5) |

Details and the decision: [`MODEL-CHOICE.md`](MODEL-CHOICE.md).

## Silent acting in the installed app (0.2.1.0) — 2026-12-23

| Script | What | Result |
|---|---|---|
| `scripts/e2e-skydive-act.mjs` | Skydive on, Calculator in front, one recording with 4 requests (two calculations, a question, a project question) | **10/10 × 4** (`gpt-realtime-2.1` ×3, `-mini` ×1); last word → keys pressed 1.6–2.0 s (4 keys), 2.7–3.1 s (13 keys) |
| `scripts/e2e-live.mjs` | normal-mode regression after the bridge change | **14/14** (the test project is now recreated if `/tmp` was cleaned) |
| hit-test guard | a Finder sidebar row covered by a TextEdit window, then pressed | nothing clicked on TextEdit; but the fallback reported success without navigating (see MODEL-CHOICE §7.3) |
| Codex path `node_repl` | root cause: a missing working directory stops `node_repl` from starting (2/2 vs 2/2, only the cwd changed); fixed in 0.2.1.1 | installed app, workspace set to a missing directory: warm-up 就绪 |

## Typed requests, post-action check and cleanup (0.2.2.0) — 2026-12-23

| Script | Result |
|---|---|
| `scripts/e2e-skydive-scenarios.mjs 5` (S11's 31 scenarios typed into the installed app) | **147/150**; misses: Finder ×2 (handed off / asked Live to point), "亮度调一半" ×1 (opened the Displays pane only) |
| `scripts/e2e-skydive-cleanup.mjs` | **5/5**: Calculator used as a means was closed by the executor itself; Calculator the user asked for was kept (`kept: ["计算器"]`) |
| `scripts/e2e-skydive-act.mjs` | 10/10 |
| `scripts/e2e-live.mjs` | 14/14 |
| Desktop after the whole run | same apps running as before, no Finder windows, temp files removed |
| Direct clicks only into the app in use | unit-tested only; real-machine check pending |

## Final round (0.2.2.1) — 2026-12-24, installed app

| Script | Result |
|---|---|
| `scripts/e2e-skydive-scenarios.mjs 5` | **150/150** |
| `scripts/e2e-skydive-act.mjs` (twice) | **10/10, 10/10** (a split request is merged or reclaimed, not lost) |
| `scripts/e2e-skydive-cleanup.mjs` | **5/5** (Calculator used as a means closed by the executor itself; Calculator the user asked for kept) |
| click guard (route group × 5) | **35/35**; 4 points on desktop widgets refused ("not on Calculator") |
| `scripts/e2e-live.mjs` | **14/14** |
| Desktop after each run | same apps, the user's own Finder window kept (by id), temp files removed |
