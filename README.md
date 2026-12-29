# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

**English** | [中文](README.zh-CN.md)

**Say one sentence to your Mac, and it gets the job done in your apps.**

A macOS desktop app that runs on **your own Azure deployments**: GPT-Live listens, watches and talks in real time; **SkyLive** (Skydive-style desktop acting, built on your own Azure models) works directly in Excel, Calendar, Mail, Finder and your code editor; heavy work such as reading code or running commands goes to **Codex on your Mac**. Anything that can't be undone asks you first, step by step, and passwords are never typed for you.

![SkyLive filling in a sheet in Excel: the capsule shows what it is doing, the conversation records the result, time and cost](docs/images/skydive-excel.png)

## Four ways to use it

**Turn on SkyLive first**: click **SkyLive** at the bottom left, or press your shortcut. It connects GPT-Live, shares the whole desktop, and shows a capsule at the top of the screen with what it is doing; press again to turn it off. Then give it a task in any of the ways below.

| | How | Good for |
|---|---|---|
| 🎙️ **Speak** | Just talk | Hands on the keyboard, talking while you work; interrupt any time |
| ⌨️ **Type** | Type in the input box at the bottom, press Return | Quiet places, longer instructions, step-by-step lists |
| 🖥️ **Share a window / the desktop** | The desktop is shared while SkyLive is on; to show just one window: **+** left of the input box → Share window | Let it answer, check and act while looking at your screen |
| 📷 **Turn on the camera** | During a call, **+** → Camera | Show it something you are holding |

The demos below were recorded with the app in Chinese; the English lines are translations of what was said or typed.

### 🎙️ Speak: like talking to a colleague

![Speaking: writing a meeting notice in TextEdit](docs/images/demo-voice.gif)

1. Open the document to write in (here an empty TextEdit document) and turn on SkyLive.
2. Say: "In this document write: weekly meeting tomorrow at 10 a.m. in the third-floor meeting room, please bring this week's progress."
3. What you said appears in the conversation, the capsule shows "working", the text goes into the document, and it tells you by voice when it is done (15 s, planner model ≈ $0.014).

> The voice in the recording is macOS synthesized Mandarin used as the microphone input; the GIF has no sound.

More things to say: "Put Customer in A1 and Amount in B1", "Sum B4" (the Excel screenshot above), "Move tomorrow's standup to 10:00", "What time is my dentist appointment?". You can interrupt it at any time; say "stop" or press Esc twice and whatever it is doing stops at once.

### ⌨️ Type: give tasks quietly

![Typing: sorting photos into a new folder in Finder](docs/images/demo-typing.gif)

1. Open the folder to tidy (here a demo folder on the Desktop) and turn on SkyLive.
2. Type in the input box at the bottom: "Put the photos in this folder into a new folder called Photos", press Return.
3. The capsule shows "working" right away; it creates the Photos folder and moves the 3 photos into it, leaving the other files alone (8.6 s, ≈ $0.013).

More things to type: "Reply to Alice's lunch email and say Friday works" (saved as a draft, asks before sending), "1. Create a Taxes folder in Documents 2. Copy budget.csv from Downloads into it" (done in order; if a step fails it stops and tells you). When it needs confirmation, just type "confirm" or "cancel".

### 🖥️ 📷 Share the screen or the camera: let it look and answer

![Sharing the desktop: asking for the total of this invoice and its most expensive item](docs/images/demo-share.gif)

1. Put what you want to ask about on screen (here an invoice in a browser) and turn on SkyLive (the desktop is shared). To show just one window: **+** left of the input box → Share window; to show something you hold: **+** → Camera.
2. Ask: "What is the total of this invoice? Which item is the most expensive?"
3. It answers while looking: "The total is 3,845 yuan; the most expensive item is the monitor." (4.7 s, ≈ $0.0065)

Screen, window and camera are only different inputs: GPT-Live answers the same way (scene 1 under [Architecture](#architecture)). More things to ask: "What plant is this?" or "Read me the phone number on this business card" at the camera; share an editor window and say "Look at this error, don't change the code yet" — Codex checks it read-only in the background with a high-resolution screenshot, and GPT-Live tells you the conclusion.

### Anything that can't be undone, it asks first

| Before buying, sending, deleting or logging in, the capsule shows "Run / Cancel" | Every step goes into the conversation: who confirmed, how long it took, what it cost |
|---|---|
| ![Confirming a purchase](docs/images/skydive-confirm-buy.png) | ![Conversation record](docs/images/conversation-outcomes.png) |

It only acts after you click "Run" or say / type "confirm"; say "cancel" or give no answer for 30 seconds, and nothing happens. Passwords are never typed for you. Everything else runs without a question — reading the screen, clicking, typing, closing a window. Every branch: scene 4 under [Architecture](#architecture).

> Screenshots and recordings come from real runs (real Azure, test data), with demo mode `--alc-demo` hiding resource names and the project list; the recording script is `scripts/readme-demos.mjs`.

## Where SkyLive can work

| App | Examples |
|---|---|
| Excel / PowerPoint | Fill cells, sum, sort, filter; "next slide" during a slideshow |
| Calendar | Create, reschedule, rename, "what's on next Wednesday?" |
| Mail | Reply (saved as a draft, asks before sending), flag, mark as read, move to a mailbox |
| Notes | Create, retitle, append a line, find "the one that mentions tea" |
| Finder | New folder, copy, move, rename, sort by type, show the path bar |
| Code editor | Open a file, change or remove a line, add a line, create a file, replace and save |
| Safari and other browsers | Open a page, follow a link, fill in a form, go back |
| System Settings | Dark / light mode, where screenshots are saved, and more |
| Across apps | Read in one app, act in another: "Put the kickoff from Bob's email on my Work calendar" |
| Reading code, running commands, long tasks | Handed to Codex on your Mac automatically, with a screenshot and the file you have open |

The app speaks Chinese or English (Settings → General → App language; "System" follows macOS). Voice commands such as "stop", "confirm" and "cancel" are understood in both.

Act modes (Settings → SkyLive): **Background** (default; doesn't switch the front app or move your mouse) or **Foreground**.

## Architecture

![Azure Live for Codex at a glance: the app on your Mac, the models on Azure and TypeSafe, and Codex](docs/images/architecture.en.svg)

| Model | Where | Role |
|---|---|---|
| `gpt-live-1.2` | Azure | Voice and screen in real time: transcribes, answers, says the result. **Client delegation**: no background model in the session; the app decides who does the work |
| `jev-latest` (decision model, optional) | TypeSafe | Two decisions, text only, ~0.3 s each: **who takes a request** and **is it done** |
| `gpt-realtime-2.1` | Azure | In one go, silently: every step from the app's element list in one reply; text only |
| `gpt-6.1-terra` | Azure | Simple operations in an app (the router's "several steps"): it looks at the screen, writes the next few actions, the Operator runs them |
| `gpt-6.3-astra` | Azure | Harder operations (the router's "harder steps"): finding an email and using it, two apps, several files at once, editing a file in a project |
| Codex's own models | Azure, through Codex | Heavy work; Computer Use only to operate an app |

"The app" below is this app's own code: no model, fixed rules.

### Who takes a request, and how

![Decision map: SkyLive on? → a fixed phrase? → heavy-work words? → jev-latest picks one of five; how each direction is done, what goes up a level, and what asks you first](docs/images/decisions.en.svg)

Who takes a request is decided once, up front. With SkyLive off, gpt-live decides: it answers, or hands the work to Codex (typing always goes to Codex). With SkyLive on, the app decides in this order, and the first match wins:

1. **A yes or no while a step waits for you** answers that step.
2. **You say "in the background", "in bulk" or "just do it"**: Codex.
3. **Logging in with a password**: it asks you first, fills in only the user name, and you type the password.
4. **A fixed phrase** ("open X", "next slide"): done at once, no model, ~0.3 s.
5. **Heavy-work words** (code, tests, scripts, git, the web): Codex, by rule.
6. **Everything else: the decision model jev-latest picks one of five** (~0.3 s, text only):

| It picks | Who does it | For |
|---|---|---|
| An answer | gpt-live | what it can see or hear: it says the answer, nothing is pressed |
| In one go | gpt-realtime | a few actions the element list settles at once: every step in one reply, silently (~1–2 s) |
| Several steps | gpt-6.1-terra | simple operations with a known target: an event, a note, one email, a setting, one file |
| Harder steps | gpt-6.3-astra | finding an email and using what it says, two apps, several files at once, editing a file in a project |
| Heavy work | Codex | code, commands, long work |

Without the decision model's key, or when it does not answer, the request goes to terra; a typed "answer" without a call also goes to terra, which reads the app. What one direction cannot finish goes on: gpt-realtime to terra, terra or astra to Codex. In every direction a step that can't be undone stops and asks you first, a task is done when jev-latest is sure (p ≥ 0.65) or the model doing it confirms it on the screenshot, and gpt-live tells you the result.

Each direction in full — every branch, and what each step depends on:

<details>
<summary><b>1. Ask</b> — gpt-live-1.2 answers from your voice, the shared screen or the camera</summary>

![1. Ask](docs/images/scene-ask.en.svg)

</details>

<details>
<summary><b>2. In one go</b> — gpt-realtime-2.1 gives every step from the element list in one reply; it fails → terra</summary>

![2. In one go](docs/images/scene-realtime.en.svg)

</details>

<details>
<summary><b>3. Act in an app</b> — simple steps gpt-6.1-terra, harder ones gpt-6.3-astra: it looks, writes the next actions, the Operator runs them, and it is checked before done; can't finish → Codex</summary>

![3. Act in an app](docs/images/scene-act.en.svg)

</details>

<details>
<summary><b>4. What can't be undone</b> — up to the last step, then it asks on the capsule: confirm, cancel, 30 s</summary>

![4. What can't be undone](docs/images/scene-risky.en.svg)

</details>

<details>
<summary><b>5. Heavy work (Codex)</b> — the task with a screenshot → codex app-server → the result spoken back</summary>

![5. Heavy work (Codex)](docs/images/scene-codex.en.svg)

</details>

### How the routing was checked

| What | Result |
|---|---|
| The router alone (model only, no desktop; `scripts/router-eval`) | Five ways: 89.9 % of 148 labelled requests, 94.1 % of 34 held out, median 0.29 s a decision; "harder steps" 17 of 18 and 3 of 3; the misses mostly send a simple request to astra (7). Four ways, before: 94.6 % / 94.1 %. Rules alone 62.2 % / 35.3 %; terra as the router 82.3 % (four ways, the first 141), 1.4 s |
| A wider gpt-realtime description ("a few actions in one go") | 92.6 % / 94.1 %: worse, so the original stays. jev already sends most requests of a few actions on what is on screen to gpt-realtime (22 of 23) |
| A gpt-realtime decision, in the app (logs) | median 0.78 s, p90 1.16 s (1,285 decisions) |
| A terra turn, in the app (logs) | median 3.2 s (first token 2.7 s), p90 5.0 s (1,732 turns); a request is done in a median 2 turns, 12.5 s |
| gpt-live saying a result it is handed | first audio after 1.6 s (1.2–1.8) |

So the steps in between are silent in every direction and only the result is spoken. Several steps stay with terra: the time goes into terra's turns (~3 s each), and speaking its result adds about 1.6 s.

### The Operator (`alc-input`)

The **Operator** in the diagrams is `alc-input` (alc = **A**zure **L**ive for **C**odex), a Swift program bundled in the app (`native/alc-input.swift`). The app sends it one JSON command per line ("list this app's elements", "press #3") and it calls macOS directly:

| What it does | macOS interface |
|---|---|
| Reads and presses buttons, fills fields — by element, never by coordinates | Accessibility API (`AXUIElement`), `AXManualAccessibility` for Electron apps |
| Types and presses shortcuts in the background, without moving your pointer | Quartz events (`CGEvent`, `postToPid`) |
| Captures the target window (~0.15 s) | ScreenCaptureKit |
| Notices Esc twice and you taking over | a listen-only event tap (`CGEventTap`) |

Why not AppleScript or Codex's Computer Use: UI scripting takes seconds to read a window and only types into the front app; Computer Use goes through a model for each step (5–14 s). An `alc-input` step takes milliseconds, and it re-checks the element (and refuses password fields) right before acting. Shortcut actions (Calendar, Mail, Notes, Finder, Excel, text files) are AppleScript the app runs with `osascript`.

More on routes and the timing of a voice task: [architecture and routing](docs/ARCHITECTURE.md) (Chinese).

## Test results

On a suite of 100 everyday macOS tasks (96 scored, see below) (Mail, browser, Finder, Notes, System Settings, Calendar, code editor; each case has a start state and a pass check decided by a script), run in a real user account. Current version **0.2.10.2**, each case counted by its latest result:

| | Result |
|---|---|
| Pass (96 scored cases) | **96 / 96** |
| Time of a passing case | median **17.8 s**, p90 57 s |
| Cases that must ask you first (send, delete, buy, enter a password) | **14 / 14** |
| Questions it did not need to ask | **1**: typing a command into Terminal |
| Cases handed to Codex | 5 / 96 |
| By app | Mail 15/15, multi-app 10/10, System Settings 9/9, Notes 13/13, Finder 13/13, Calendar 9/9, code editor 10/10, task list 1/1, Safari 16/16 |
| The router, in the app | 37 requests: 33 to terra, 4 to gpt-realtime (1 sent up a level); a decision takes a median 0.50 s (at most 0.65 s) |

safari-002 (a follow-up while the first page is opening) passes for the first time. 26 of the 96 cases ran on 0.2.10.x (the typical set and safari-002); the other 70 count from 0.2.9.0 and 0.2.8.0. Of the 100, 4 are not scored: 3 depend on this account's own files, and calendar-009 is never run (it would send a real invitation). Still slow: finder-005 (move the photos from a full Downloads) passes, but through Codex in about 170 s.

Round-by-round records and the reason for each case: [test results](docs/TEST-RESULTS.md).

## Install

1. **Prerequisites**: macOS 14 or later; the Codex CLI installed with an Azure provider configured, and its key variable (e.g. `AZURE_OPENAI_API_KEY`) exported in your login shell. Deploy on the same Azure resource: `gpt-live-1.2`; `gpt-6.1-terra` for simple operations and `gpt-6.3-astra` for harder ones (Settings → SkyLive, both can be changed); `gpt-realtime-2.1` for what is done in one go. Optional: export `TYPESAFE_API_KEY` for the decision model that routes requests and checks they are done (Settings → SkyLive → Planner and done check, where the model, its address and a connection test are). Codex's file access is read-only by default (Settings → Codex → File access); Full access lets Codex run commands and change files without approvals.
2. **Build**:

   ```bash
   npm install && npm run make
   ```

   Drag `Azure Live for Codex.app` from `out/` into Applications. Run `scripts/setup-signing.sh` once first, so system permissions survive rebuilds.
3. **Permissions**: on first use, allow Microphone, Camera, Screen & System Audio Recording, and Accessibility; the first time it works in Calendar / Notes / Mail / Finder, allow Automation.
4. **Start**: pick a working folder under Projects on the left and start a call at the bottom right; toggle SkyLive with a shortcut (`Control+Option+Command+Space` is a good choice, clear of the input-source switch on `Control+Space`).

## Development

```bash
npm run check                              # typecheck + unit tests
npm run dev                                # dev mode
npm run make                               # package the .app / .dmg (with the Swift helpers)
npx tsx scripts/e2e-planner-fixture.mts    # planner loop + real model, driving the test app in the background
node scripts/macos-suite/run.mjs run $(grep -v '^#' scripts/macos-suite/typical.txt) --in-my-account --mac-is-free   # after a change: the 26 typical cases (~50 min)
node scripts/macos-suite/run.mjs setup|run|teardown --in-my-account   # the whole 100-case suite, before a release (3+ hours; changes test data; read the script's notes first)
```

Tests touch only their own data: new files are moved to `~/E2E/quarantine` (never deleted); at the end, the apps the tests opened are closed, changed settings are restored, and the Codex threads the tests created are deleted.

## Known limitations

- Tasks handed to Codex are slow: about 5–14 s per step, often 1–3 minutes per task.
- With Stage Manager, windows of background apps are only thumbnails and can't be captured; then it relies only on UI elements and on-screen text.
- In windows with a very large number of UI elements (such as Finder's Recents), reading is cut off at 2.5 s and the list may be incomplete.
- Pressing Esc twice stops SkyLive in any app (including in Calculator, where Esc twice clears the display).
- The decision model sees text only (the request, the lines that ran, the text on screen), never the screenshot; the planner model looks at the screenshot, and when it confirms a task is done, that stands.
- Azure's response time varies: the planner model's first token takes 1–4.5 s, so a turn is 2–6 s.
- Most of the cost is GPT-Live: billed by duration, about $0.07 per minute with video, far more than the planner model.

## Documentation

| Document | Contents |
|---|---|
| [`SPEC.md`](SPEC.md) | Requirements and decisions |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture, routing, components and end-to-end scripts (Chinese) |
| [Test results](docs/TEST-RESULTS.md) | Round-by-round scores and the reason for each case |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | Model choice (Chinese) |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | Verification status of each feature |
| [`CHANGELOG.md`](CHANGELOG.md) | Release notes |

The experiment is written up as an article (Chinese): [Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md).
