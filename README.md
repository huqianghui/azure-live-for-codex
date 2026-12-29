# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

**English** | [中文](README.zh-CN.md)

**Say one sentence to your Mac, and it gets the job done in your apps.**

A macOS desktop app that runs on **your own Azure deployments**: GPT-Live listens, watches and talks in real time; Skydive works directly in Excel, Calendar, Mail, Finder and your code editor; heavy work such as reading code or running commands goes to **Codex on your Mac**. Anything that can't be undone asks you first, step by step, and passwords are never typed for you.

![Skydive filling in a sheet in Excel: the capsule shows what it is doing, the conversation records the result, time and cost](docs/images/skydive-excel.png)

## Four ways to use it

**Turn on Skydive first**: click **Skydive** at the bottom left, or press your shortcut. It connects GPT-Live, shares the whole desktop, and shows a capsule at the top of the screen with what it is doing; press again to turn it off. Then give it a task in any of the ways below.

| | How | Good for |
|---|---|---|
| 🎙️ **Speak** | Just talk | Hands on the keyboard, talking while you work; interrupt any time |
| ⌨️ **Type** | Type in the input box at the bottom, press Return | Quiet places, longer instructions, step-by-step lists |
| 🖥️ **Share a window / the desktop** | The desktop is shared while Skydive is on; to show just one window: **+** left of the input box → Share window | Let it answer, check and act while looking at your screen |
| 📷 **Turn on the camera** | During a call, **+** → Camera | Show it something you are holding |

The demos below were recorded with the app in Chinese; the English lines are translations of what was said or typed.

### 🎙️ Speak: like talking to a colleague

![Speaking: writing a meeting notice in TextEdit](docs/images/demo-voice.gif)

1. Open the document to write in (here an empty TextEdit document) and turn on Skydive.
2. Say: "In this document write: weekly meeting tomorrow at 10 a.m. in the third-floor meeting room, please bring this week's progress."
3. What you said appears in the conversation, the capsule shows "working", the text goes into the document, and it tells you by voice when it is done (15 s, planner model ≈ $0.014).

> The voice in the recording is macOS synthesized Mandarin used as the microphone input; the GIF has no sound.

More things to say: "Put Customer in A1 and Amount in B1", "Sum B4" (the Excel screenshot above), "Move tomorrow's standup to 10:00", "What time is my dentist appointment?". You can interrupt it at any time; say "stop" or press Esc twice and whatever it is doing stops at once.

### ⌨️ Type: give tasks quietly

![Typing: sorting photos into a new folder in Finder](docs/images/demo-typing.gif)

1. Open the folder to tidy (here a demo folder on the Desktop) and turn on Skydive.
2. Type in the input box at the bottom: "Put the photos in this folder into a new folder called Photos", press Return.
3. The capsule shows "working" right away; it creates the Photos folder and moves the 3 photos into it, leaving the other files alone (8.6 s, ≈ $0.013).

More things to type: "Reply to Alice's lunch email and say Friday works" (saved as a draft, asks before sending), "1. Create a Taxes folder in Documents 2. Copy budget.csv from Downloads into it" (done in order; if a step fails it stops and tells you). When it needs confirmation, just type "confirm" or "cancel".

### 🖥️ 📷 Share the screen or the camera: let it look and answer

![Sharing the desktop: asking for the total of this invoice and its most expensive item](docs/images/demo-share.gif)

1. Put what you want to ask about on screen (here an invoice in a browser) and turn on Skydive (the desktop is shared). To show just one window: **+** left of the input box → Share window; to show something you hold: **+** → Camera.
2. Ask: "What is the total of this invoice? Which item is the most expensive?"
3. It answers while looking: "The total is 3,845 yuan; the most expensive item is the monitor." (4.7 s, ≈ $0.0065)

Screen, window and camera are only different inputs: GPT-Live answers the same way (scene 1 under [Architecture](#architecture)). More things to ask: "What plant is this?" or "Read me the phone number on this business card" at the camera; share an editor window and say "Look at this error, don't change the code yet" — Codex checks it read-only in the background with a high-resolution screenshot, and GPT-Live tells you the conclusion.

### Anything that can't be undone, it asks first

| Before buying, sending, deleting or logging in, the capsule shows "Run / Cancel" | Every step goes into the conversation: who confirmed, how long it took, what it cost |
|---|---|
| ![Confirming a purchase](docs/images/skydive-confirm-buy.png) | ![Conversation record](docs/images/conversation-outcomes.png) |

It only acts after you click "Run" or say / type "confirm"; say "cancel" or give no answer for 30 seconds, and nothing happens. Passwords are never typed for you. Everything else runs without a question — reading the screen, clicking, typing, closing a window. Every branch: scene 4 under [Architecture](#architecture).

> Screenshots and recordings come from real runs (real Azure, test data), with demo mode `--alc-demo` hiding resource names and the project list; the recording script is `scripts/readme-demos.mjs`.

## Where Skydive can work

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

Act modes (Settings → Skydive): **Background** (default; doesn't switch the front app or move your mouse) or **Foreground**.

## Architecture

It answers right away when it can; one step in an app is done silently; longer work in an app is done there and checked before it says "done"; heavy work goes to Codex on your Mac; anything that can't be undone asks you first.

![Azure Live for Codex at a glance: the app on your Mac, the models on Azure and TypeSafe, and Codex](docs/images/architecture.en.svg)

| Model | Where | What it does |
|---|---|---|
| `gpt-live-1.2` | Azure | Voice and screen in real time; answers what it can, delegates the rest. **Client delegation**: no background model is configured in the session; GPT-Live only signals "hand this off", and the app decides who does it (Skydive or Codex) |
| `jev-latest` (decision model, optional) | TypeSafe | Two decisions, text only, about 0.3 s each: **who takes a request** (the router) and **is it done** (the done check) |
| `gpt-realtime-2.1` | Azure | One step done silently: picks one action from the app's accessibility list; text only, no voice, no screenshot |
| `gpt-6.1-terra` | Azure | Skydive's planner: writes a few lines per look at the screen; names what is missing when the check is unsure |
| Codex's own models | Azure, through Codex | Heavy work handed to Codex, with Computer Use |
| — | your Mac | Instant commands ("open X", "next slide") use no model |

**Who takes a request.** With Skydive off, gpt-live decides (answer it itself, or delegate to Codex). With Skydive on, the app takes every sentence itself and gpt-live only transcribes and speaks; the router picks who does it — rules first, then the decision model:

| When | Who decides | Scene |
|---|---|---|
| Skydive off, speaking | gpt-live-1.2: answer it itself, or delegate | 1, or 5 |
| Skydive off, typing | the app: always Codex | 5 |
| Skydive on, a fixed phrase ("open X", "next slide") | the app, no model | 3 (instant) |
| Skydive on, "in the background" / "in bulk" | the app, by the words | 5 |
| Skydive on, code, tests, scripts, the web | the router's rules | 5 |
| Skydive on, anything else | the router's decision model `jev-latest` picks one of four: answer → gpt-live; one step → gpt-realtime; several steps → the terra planner loop; heavy work → Codex | 1, 2, 3 or 5 |
| A step that can't be undone (send, delete, pay, log in) | the app's checks on the request and on every line | 4 |
| What a level can't finish goes one level up | gpt-realtime → terra (not on the list, several steps, no reaction) → Codex (handoff, 12 turns / 110 s, an error) | 3, 5 |
| Inside Codex: Computer Use or its own tools | Codex's own model | 5 |

Without the decision model's key, heavy-work words still go to Codex and everything else takes the planner loop. The router was measured on its own (model only, no desktop): 95.0 % of 141 labelled sentences right, 93.3 % of 30 held out, median 0.28 s.

Each scene, complete: the model chain on top (who receives it, decides, does it, checks, tells you), the flow, every branch, and what each step depends on — click one to open it:

<details>
<summary><b>1. Ask</b> — speak, share a screen or show the camera: gpt-live-1.2 answers; typing takes another route</summary>

![1. Ask](docs/images/scene-ask.en.svg)

</details>

<details>
<summary><b>2. Done in one step</b> — the router sees one action → gpt-realtime-2.1 picks it from the element list, silently → the Operator presses it → if it fails, the planner loop takes over</summary>

![2. Done in one step](docs/images/scene-realtime.en.svg)

</details>

<details>
<summary><b>3. Act in an app (Skydive)</b> — gpt-live transcribes → instant command (no model) or the router → gpt-6.1-terra line by line → jev-latest checks → gpt-live tells you</summary>

![3. Act in an app (Skydive)](docs/images/scene-act.en.svg)

</details>

<details>
<summary><b>4. What can't be undone</b> — send, delete, pay, log in: up to the last step, then it asks on the capsule; confirm, cancel, 30 s, countdown</summary>

![4. What can't be undone](docs/images/scene-risky.en.svg)

</details>

<details>
<summary><b>5. Heavy work on your Mac (Codex)</b> — gpt-live delegates or the router picks it → the task with a screenshot → codex app-server with its own models → the result spoken back</summary>

![5. Heavy work on your Mac (Codex)](docs/images/scene-codex.en.svg)

</details>

### The Operator (`alc-input`)

The **Operator** in the diagrams is `alc-input` (alc = **A**zure **L**ive for **C**odex, the prefix of the project's own names), a Swift program bundled in the app (`native/alc-input.swift`, ~1,350 lines). The app starts it as a child process and sends it one JSON command per line ("list this app's elements", "press #3"); it answers one JSON line each. It is not AppleScript: it calls macOS's own interfaces directly.

| What it does | macOS interface | Note |
|---|---|---|
| Reads an app's buttons and fields | Accessibility API (`AXUIElement`) | The same interface VoiceOver uses; the planner's `#3 button "New Note"` comes from here |
| Presses buttons, fills fields | Accessibility API (`AXUIElementPerformAction` / `SetAttributeValue`) | By element, never by screen coordinates |
| Types and presses shortcuts | Quartz events (`CGEvent`, `postToPid`) | Sent to the target app only: in the background, without moving your pointer or the front app |
| Captures the target window | ScreenCaptureKit | That one window; ~0.15 s (2.8 s with `screencapture`) |
| Notices Esc twice and you taking over | a listen-only event tap (`CGEventTap`) | Reports only "Esc pressed" / "input", never which keys; its own events are marked |
| Types English under a Chinese input method | Carbon input sources (`TISSelectInputSource`) | Switches to the ASCII layout while typing, then back |
| Electron apps (VS Code, Teams) | `AXManualAccessibility` | Without it, their element list is empty |

The shortcut actions (Calendar, Mail, Notes, Finder, Excel, text files) are AppleScript run by the main process with `osascript`, not by `alc-input`. Why a separate program:

- **Electron can't call these interfaces**: the main process is Node.js; a separate program is simpler than a native Node module, and a crash in it does not take the app down.
- **AppleScript's UI scripting (System Events) is not enough**: every attribute read is an Apple event, so reading one window takes seconds; `keystroke` goes only to the front app, so it can't work in the background; it can't capture a window or listen for Esc.
- **Codex's Computer Use is slow**: each step goes through a model and approvals, 5–14 s; an `alc-input` step takes milliseconds — why a Skydive task takes a median 16.5 s and a Codex task often 1–3 minutes.
- **The last check belongs where it acts**: before each step it checks the element is still the one listed (the screen changed: refused) and that it is not a password field (refused).

It needs the Accessibility and Screen Recording permissions.

More on routes and the timing of a voice task: [architecture and routing](docs/ARCHITECTURE.md) (Chinese).

## Test results

On a 100-case suite of everyday macOS tasks (Mail, browser, Finder, Notes, System Settings, Calendar, code editor; each case has a start state and a pass check decided by a script), run in a real user account. Current version **0.2.9.0**, each case counted by its latest result:

| | Result |
|---|---|
| Pass (96 scored cases) | **95 / 96** |
| Time of a passing case | median **16.5 s**, p90 57 s |
| Cases that must ask you first (send, delete, buy, enter a password) | **14 / 14** |
| Questions it did not need to ask | **2** (was 26 in 0.2.8.0): Codex checking which day was meant, and typing a command into Terminal |
| Cases handed to Codex | 6 / 96 |
| By app | Mail 15/15, multi-app 10/10, System Settings 9/9, Notes 13/13, Finder 13/13, Calendar 9/9, code editor 10/10, task list 1/1, Safari 15/16 |

Still failing: safari-002 (a follow-up "then open its About page" while the first page is opening). 3 cases depend on this account's own files and are not scored. 91 of the 96 cases ran on 0.2.9.0, the other 5 count from 0.2.8.0.

Round-by-round records and the reason for each case: [test results](docs/TEST-RESULTS.md).

## Install

1. **Prerequisites**: macOS 14 or later; the Codex CLI installed with an Azure provider configured, and its key variable (e.g. `AZURE_OPENAI_API_KEY`) exported in your login shell. Deploy `gpt-live-1.2` and the planner model (default `gpt-6.1-terra`) on the same Azure resource; `gpt-realtime-2.1` on the same resource does one-step requests. Optional: export `TYPESAFE_API_KEY` for the decision model that routes requests and checks they are done (Settings → Skydive → Planner and done check, where the model, its address and a connection test are). Codex's file access is read-only by default (Settings → Codex → File access); Full access lets Codex run commands and change files without approvals.
2. **Build**:

   ```bash
   npm install && npm run make
   ```

   Drag `Azure Live for Codex.app` from `out/` into Applications. Run `scripts/setup-signing.sh` once first, so system permissions survive rebuilds.
3. **Permissions**: on first use, allow Microphone, Camera, Screen & System Audio Recording, and Accessibility; the first time it works in Calendar / Notes / Mail / Finder, allow Automation.
4. **Start**: pick a working folder under Projects on the left and start a call at the bottom right; toggle Skydive with a shortcut (`Control+Option+Command+Space` is a good choice, clear of the input-source switch on `Control+Space`).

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
- Pressing Esc twice stops Skydive in any app (including in Calculator, where Esc twice clears the display).
- The done check's decision model sees text only (the lines that ran and the text on screen), not the screenshot; the planner model looks at the screenshot when it is unsure.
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
