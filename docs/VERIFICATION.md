# Verification record

Each check is marked by what it actually exercised:

- **Mock** — unit test, no network, no Codex (`npm test`).
- **Azure** — a real Azure `gpt-live-1.2` session (Sweden Central resource, name withheld).
- **Codex** — the real `codex app-server` (codex-cli 0.179.0) on the Azure `gpt-6.3-astra` model.
- **Human** — needs the owner at the Mac (permission prompts, real microphone, listening).

## 2026-12-24 — test threads deleted after every run

| Check | Result |
|---|---|
| Leftover test threads in the owner's Codex history (`/private/tmp/alc-testproj` ×10, `/tmp/alc-extra-ws` ×2, Skydive warm-ups and one probe in `/tmp` ×4) | **deleted** with `thread/delete` (stable method): 198 → 182 threads; none outside the test directories touched |
| `deleteTestThreadsOnExit()`: a script makes a thread like the app does (test directory, "Azure Live：" name, one turn), then exits | the thread was listed during the run and **deleted at exit**; total back to 182 |

## 2026-12-24 — act modes, confirmations, instant commands, masks (installed app; test app only)

None of the owner's apps were used: every case runs against `alc-fixture`, which never activates itself.

| Check | Kind | Result |
|---|---|---|
| `scripts/e2e-fixture.mjs` — helper against the test app: background press / type / replace / return / keys / scroll without activation or front change; password field refused; removed element refused; stop mid-action; user input ignored in background; Chinese app names on an English system; open in background; fast instant path | Mock-free, no Azure | **15/15** |
| `scripts/e2e-skydive-modes.mjs` — installed, signed app; real GPT-Live + gpt-realtime-2.1; typed requests: 打开 ALC Fixture (instant, behind), 点一下下一步, 把搜索框改成 freefall, 点发送 → confirmation → 执行, 点删除 → 取消, 在密码框里输入 abc123 (refused, not logged), 往下滚 (instant), dry run (no press, Codex held), guide (overlay marks, no press), password window masked in the outgoing frame and unmasked after it closed | Azure | **11/11**; before the mask case was added, 10/10 in three earlier runs |
| First run of the app test: 7/10 — gpt-realtime pressed the field for "改成" without typing (fixed in the instructions), and a Codex task left running by the test took the next two requests as follow-ups (the test now cancels before and after every case) | Azure | fixed, see above |
| Esc twice, real key events at the HID level, in the installed app: a pending 发送 is cancelled, nothing pressed (`e2e-skydive-modes.mjs`, case 11). The test brings the test app forward first and the key helper refuses unless it is frontmost, so the keys cannot reach a terminal | Azure | **PASS** (12/12 run) |
| Drive mode (`e2e-fixture.mjs --drive`): the test app comes forward; the user's pointer input stops a running action | Mock-free | **17/17** twice. First found that drive mode never brought the app forward (activate() ignored on macOS 14+): fixed with `AXFrontmost` |
| Two background cases once reported "front changed" while the owner was switching between Firefox and cmux during the run | — | noise from real use of the Mac; both pass in the next runs |
| The 31-scenario run on real apps (`e2e-skydive-scenarios.mjs 2`, drive mode as before; 提交订单 now confirmed through the capsule) after the instruction change for "改成" | Azure | **58/60** (before: 147/150). calc-4 r1: stopped as "user took over" — input during the steps in drive mode, either the owner using the Mac or the test's own Esc keys that reset Calculator (the log cannot tell whose). web-1 r1: Safari's test page was not yet in front, the request went to Calculator. Both passed in round 2 |
| Esc twice in any app also stops Skydive's work: the calc setup's two Esc presses triggered `skydive.emergencyStop` (nothing was running) | — | by design, noted for users |
| Look of the capsule confirmation bar and guide marks | Human | needs a look |

## 2026-12-22 — packaged app, `scripts/e2e-live.mjs` (Azure + Codex)

The packaged `Azure Live for Codex.app` was started with `open` (LaunchServices, so no terminal
environment), with a WAV injected as the microphone (`--alc-e2e-audio`) and Chromium's test-pattern
camera. Workspace: a throwaway project in `/tmp` whose `client.js` uses `api-version=2023-05-15`.

| Check | Result |
|---|---|
| App finds `codex`, `~/.codex/config.toml`, the key variable from the login shell; Codex ready | PASS (`/opt/homebrew/bin/codex` 0.179.0) |
| Live session (`gpt-live-1.2`, video) connects | PASS |
| Camera shared into the session | PASS |
| “看看这里的报错，帮我检查当前项目，先不要改代码” transcribed | PASS |
| Exactly one Codex task; the second delegation (follow-up) did not create another | PASS (2 delegations, 1 task) |
| “等一下，先查 API 版本” steered into the running turn | PASS (Codex: “代码里写的是 2023-05-15…”) |
| Keyframe of the shared source attached to the task | PASS (Codex described the test pattern when nothing else was visible) |
| Task completed read-only, Auto effort `medium` | PASS (37 s in the scripted run; ~45 s in the manual run) |
| Result contains the API version | PASS on the manual run; the scripted check first failed because Codex wrote “2023 年 5 月 15 日” — the check was too strict and now accepts both forms |
| Live spoke the conclusion in Chinese | PASS (“查到了：项目现在用的 Azure OpenAI API 版本是二零二三年五月十五日，配置在 client 点 js 第三行…”) |
| Stop sharing → no new frames; audio keeps flowing | PASS (frames 683 → 683; audio bytes increasing) |
| End call → `session.close` / `session.closed: close_requested` | PASS |
| Quit → our app-server child exits; a pre-existing app-server is untouched | PASS |

Also exercised by hand in the same build (Azure + Codex):

| Check | Result |
|---|---|
| Approval prompt → **Allow** | Command re-ran; Live said “请在应用界面确认…” before |
| Approval prompt → **Decline** | Codex finished without the command and Live reported it honestly (“授权也没通过…没有改任何文件”) |
| Typed task → **取消后台任务** | `turn/completed: interrupted` 268 ms after the click; spoken: “取消前已经执行的操作不会自动回滚” |

### Final scripted run on the release build: **14/14 PASS**

`node scripts/e2e-live.mjs` on the 0.2.0.0 build: task completed in 33 s (Auto → `medium`), result
“client.js 第 3 行使用的 API 版本是 2023-05-15”, spoken back in Chinese; frames 625 → 625 after
stopping the share while audio kept flowing; 45 s billed.

### Redesigned UI, same scripted run: **14/14 PASS**

On the ChatGPT-style UI (buttons found by their titles). This run also triggered the **MCP
confirmation path live**: Codex asked twice to use the Tavily MCP server, the approval dialog
appeared, Live said “后台要用 Tavily 工具查询资料，请在应用界面上选择允许或拒绝”, and after 允许 the
lookup succeeded. Task 56 s; frames 979 → 979 after stopping the share; 69 s billed.

### Found and fixed during these runs

1. **Share buttons said “请先开始通话”** right after connecting: the main process reports
   “connected” when the HTTP session is created, before the data channel opens. Sharing now only
   needs the peer connection and session id.
2. **No speech reached Azure with Chromium's `--use-file-for-fake-audio-capture`** in this Electron
   build (silent even from `/tmp`). Replaced with the app's own `--alc-e2e-audio` switch.
3. **MCP confirmations were silently refused.** In one run Codex called the Tavily MCP server and
   reported “官方文档查询未获授权”: the app answered `mcpServer/elicitation/request` with “not
   supported”. Form-mode confirmations now appear in the approval dialog; URL / device-verification
   modes are declined with a note in the task steps. *Verified live in the redesigned-UI run (Tavily, twice).*
4. **An injected clip that ends in pure digital silence stops RTP audio** in Chromium, unlike a real
   microphone. The E2E audio source now keeps a tiny noise floor, the same as the app's mute track.
5. **A workspace under `~/Downloads` was unreadable for Codex** when the app had not been granted
   that folder (macOS privacy). Picking the folder in the app's dialog grants access; the UI now
   says so for Documents/Downloads/Desktop paths.

## 2026-12-22 — Skydive by voice (installed app; real Azure + real Codex + @oai/sky)

`scripts/e2e-skydive.mjs`: start Skydive, then three spoken steps on Calculator. **Final run 7/7**:

| Spoken | Result | Request → answer |
|---|---|---|
| 帮我在计算器里先按 AC 清零 | “已经按下 AC 清零了” | 14.7 s |
| 再算一下九乘以九 | pressed 9 × 9 =, “九乘以九等于八十一” | 10.2 s |
| 现在计算器显示的是多少 | read the app state, “计算器现在显示八十一” | 6.5 s |

Warm-up 17.9 s; one approval for the whole session (reading app state, answered 本次会话都允许); the
app held one desktop lease (`azure-live-skydive-<pid>`) and released it on stop. Model comparison on
the same steps (spike S6): **gpt-6.1-terra** 4.8–11.8 s per step and read the display correctly;
gpt-6.3-astra 13.8–16.6 s and misread the display once → terra is the default.

Found and fixed on the way (each confirmed in `~/Library/Logs/Azure Live for Codex/main.log`):

1. **Contradictory executor instructions** (“sky is already loaded” vs. the warm-up's import): the
   model skipped the import, and the app marked the failed warm-up as ready. Every code block now
   starts with `globalThis.sky ??= …`, and the warm-up must report 就绪.
2. **GPT-Live answered app questions itself** (computed 9 × 9, or said Calculator was not in the
   picture — Stage Manager kept it off stage). In Skydive the app now routes every settled utterance
   to the executor itself; a late delegation for the same words is merged.
3. **A transient WebRTC `disconnected` ended the session.** It now gets a 6 s grace period.
4. **Mouse takeover fired on the tool's own pointer moves.** Moves during tool calls are ignored, but
   moves between calls still could not be told apart from the user's — the feature is **off by
   default** (experimental setting) until there is a reliable signal.
5. Desktop held by another agent: the capsule names the holder and nothing starts (verified while a
   stale lease from another session was held; that lease was released with the owner's approval).

## 2026-12-22 — window and desktop sharing (installed, signed app; Screen Recording granted)

`scripts/e2e-share.mjs`. Targets are local Safari pages with a coloured code word; each step saves
the frame actually sent (`__alcKeyframe`) and checks the share of target-coloured pixels, so a pass
proves the content was in the picture rather than trusting the model's answer.

**Final run: 10/10.** Window picked by the owner in the macOS picker → frame 11.2 % purple, Live:
“PURPLE-58830” (one extra digit — see below); switch to the whole desktop → frame 10.5 % orange,
1280×800, Live: “ORANGE-2417”; stop → frames 130 → 130; 31 s billed.

What these runs found and fixed:

1. **Stage Manager hides windows from `desktopCapturer`** (it lists on-screen windows only; the
   owner's Mac has Stage Manager on). “共享窗口” now opens the **macOS content picker**
   (`useSystemPicker`); “共享桌面” keeps the one-click path.
2. **Switching window → desktop left Live describing the old window.** The sender switched between
   tracks of very different sizes. A fixed-size **video mixer** (1280×800 canvas) now feeds one
   constant track; switching only changes what is drawn. Same test before/after: stale → correct.
3. **The encoder started at 480×300** for screen content; `maintain-resolution` + `contentHint:
   detail` + 2.5 Mbps cap → 1280×800.
4. **A window the system cannot capture arrives as black frames**, and once Live **invented a code**
   (“avp-7K9Q”) from a black frame. The mixer now detects ~3 s of black, tells the user, and tells
   Live quietly that the picture is black; Live's instructions forbid guessing unreadable content.
5. **Privacy permissions were lost on every rebuild** because the app was ad-hoc signed. It is now
   signed with a fixed local identity (`scripts/setup-signing.sh`); grants survive rebuilds.
6. Test-harness mistakes (not product bugs), recorded so they are not repeated: TextEdit came up with
   its Open panel instead of a document; an early “pass” was the model reading a page that the saved
   frame showed was not on screen — hence the pixel check; question timing fixed in the audio clip
   depended on how long a person took in the picker — questions are now sent when each share is ready.

Still open: the extra digit in “PURPLE-58830”. Exact numbers should not rely on live video alone —
delegated tasks get a full-resolution keyframe.

## 2026-12-22 — computer use (Codex's own tools, reused)

Codex threads started by **our** `codex app-server` can operate the Mac with Codex's built-in
computer-use tooling: the `node_repl` / `cua_repl` MCP servers loading `@oai/sky` (the service behind
Skydive), installed with the ChatGPT desktop app's “Codex Computer Use.app”. Nothing is reimplemented.

| Run | How | Result |
|---|---|---|
| S4-1 | `spikes/s4-codex-computer-use.mjs`, read-only “which app is in front?”, approvals **declined** | Codex stopped at the owner's own UI-lease rule (`jev-runtime/control.py native-begin`) — correct |
| S4-2 | same, approvals **accepted** | `sky.list_apps()` + `sky.get_app_state()` → front app and window title reported correctly |
| S4-3 | “open Calculator, click 12 × 34” | **Clicked 1 2 × 3 4 =, read 408** (61 s); 8 MCP confirmations, one per tool call |
| S4-4 | “AC, then 56 + 78”, MCP answers carry `_meta: { persist: "session" }` | **134**; only **1** MCP confirmation for the whole task |
| App-1 | packaged app, spoken request | Codex refused: our prompt said “do not create any files” and the tool needs temp files. Prompt now restricts only project files |
| App-2 | packaged app, spoken request, 本次会话都允许 | **Opened Calculator, clicked the keys, 四百零八**, spoken back; 3 approval prompts (1 computer use, 2 from the owner's lease rule) |
| App-3 | same | Codex reported a **screen-capture failure in the computer-use service**, did not click, and said the answer was computed directly. The scripted check passed on the number alone — it now also fails when Codex reports a fallback |

Open question (unverified): App-3's capture failure may be macOS attributing Screen Recording to the
responsible process — our unsigned app, which has not been granted it — while the terminal-run spikes
inherit the terminal's permission. To check once the owner grants Screen Recording to the app.

## Earlier spikes

See [`SPIKE-live-and-codex.md`](SPIKE-live-and-codex.md) (S1 Azure, S3 Codex).

## Not yet verified (needs the owner)

| Item | Why |
|---|---|
| Real microphone, barge-in while Live speaks, “打断播报” | Needs a person talking; echo cancellation and full-duplex feel are listening checks |
| Real camera | Camera permission prompt |
| Voice choice (`marin` by default) | The 1.2 Mandarin voices `tanyang`/`bailin` (and the other eight new API voices) are rejected by Azure as of 2026-12-22; timbre/speed need the owner's ears |
| Computer use reliability from the app | One of two real attempts hit a screen-capture failure; re-test after granting Screen Recording |
| Network loss / reconnect mid-task | Simulated in unit tests (stale session routing); not yet on a real network drop |
