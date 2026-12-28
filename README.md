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

### 🖥️ Share a window / the desktop: let it look at the screen

![Sharing the desktop: asking for the total of this invoice and its most expensive item](docs/images/demo-share.gif)

1. Put what you want to ask about on screen (here an invoice in a browser) and turn on Skydive (the desktop is shared).
2. Ask: "What is the total of this invoice? Which item is the most expensive?"
3. It answers while looking at the screen: "The total is 3,845 yuan; the most expensive item is the monitor." (4.7 s, ≈ $0.0065)

More things to ask: share an editor window and say "Look at this error, don't change the code yet" — Codex checks it read-only in the background with a high-resolution screenshot, and GPT-Live tells you the conclusion by voice; "Set debug to true in config.json and save" — it edits the very file in front of you.

### 📷 Turn on the camera: show it things

1. During a call, click **+** left of the input box → **Camera**.
2. Hold something up to the camera and ask: "What plant is this?", "Read me the phone number on this business card."
3. GPT-Live talks while it looks; turn it around, move closer, and keep asking.

### Anything that can't be undone, it asks first

| Before buying, sending, deleting or logging in, the capsule shows "Run / Cancel" | Every step goes into the conversation: who confirmed, how long it took, what it cost |
|---|---|
| ![Confirming a purchase](docs/images/skydive-confirm-buy.png) | ![Conversation record](docs/images/conversation-outcomes.png) |

It only acts after you click "Run" or say / type "confirm"; say "cancel" or give no answer for 30 seconds, and nothing happens. Passwords are never typed for you: when it has to log in, it fills in only the user name and leaves the password to you. Everything else runs without a question: reading the screen, clicking, typing, closing a window (the app itself asks before unsaved work is lost); quitting an app asks unless quitting is what you asked for. With Settings → Codex → File access set to Full access, Codex's own commands and file changes stop asking too.

> Screenshots and recordings come from real runs (real Azure, test data), with demo mode `--alc-demo` hiding resource names and the project list; the recording script is `scripts/readme-demos.mjs`.

## Where Skydive can work

| App | Examples |
|---|---|
| Excel / PowerPoint | Fill cells, sum, sort, filter; "next slide" during a slideshow |
| Calendar | Create, reschedule, rename, "what's on next Wednesday?" |
| Mail | Reply (saved as a draft, asks before sending), flag, mark as read, move to a mailbox |
| Notes | Create, retitle, append a line, find "the one that mentions tea" |
| Finder | New folder, copy, move, rename, sort by type, show the path bar |
| Code editor | Open a file, change a line, replace and save |
| Safari and other browsers | Open a page, follow a link, fill in a form, go back |
| System Settings | Dark / light mode, where screenshots are saved, and more |
| Across apps, reading code or running commands | Handed to Codex on your Mac automatically, with a screenshot and the file you have open |

The app speaks Chinese or English (Settings → General → App language; "System" follows macOS). Voice commands such as "stop", "confirm" and "cancel" are understood in both.

Four act modes (Settings → Skydive): **Background** (default; doesn't switch the front app or move your mouse), **Foreground**, **Rehearse** (only says what it would do), **Guide** (marks on screen where to click, never clicks for you).

## Where a sentence goes

![Where a sentence goes: GPT-Live answers directly, Skydive finishes it in the app, Codex does the heavy work](docs/images/how-it-works.en.svg)

At the core of Skydive is a **planner loop** (`src/main/planner`):

- **Look**: each turn, the planner model (default `gpt-6.1-terra`) gets a screenshot of the window, the numbered UI elements (`#3 button "New Note"`), the text on screen and the menu commands.
- **Act as it writes**: the model writes one command per line, and each line runs as soon as it is written; once the UI settles it looks at the result, until the task is done. Before it says "done", it must see the evidence in a screenshot or a returned result.
- **Shortcut actions**: common actions in Calendar, Notes, Mail, Finder and Excel (filling many cells at once) run in one step through vetted AppleScript, only inside your home folder, never deleting, never sending.
- **Done check**: before a "done" is believed, it is checked against the task, every line that ran, its result and what is on screen. A **decision model** answers first (TypeSafe's `jev-latest`, about 0.3 s, only how likely it is done); when it is unsure, or says not done, the planner model looks again with a fresh screenshot and names what is missing (an event only put on the to-do list, a row of cells left out), and the planner goes back and does it. Without a decision model key, the planner model checks alone.
- **Safety gate**: every line is checked before it runs; risky buttons and shortcuts ask you first, and password fields are never typed into.

## Architecture

![Azure Live for Codex at a glance: the app on your Mac, the models on Azure and TypeSafe, and Codex](docs/images/architecture.en.svg)

| Model | Where | What it does |
|---|---|---|
| `gpt-live-1.2` | Azure | Voice and screen in real time; answers what it can, delegates the rest |
| `gpt-6.1-terra` | Azure | Skydive's planner: one line per look at the screen; names what is missing when the check is unsure |
| `jev-latest` (decision model, optional) | TypeSafe | The done check: how likely the task is done, in about 0.3 s, text only |
| `gpt-realtime-2.1` | Azure | Rehearse and Guide modes (and with the planner loop off): one step from the accessibility list |
| Codex's own models | Azure, through Codex | Heavy work handed to Codex, with Computer Use |
| — | your Mac | Instant commands ("open X", "next slide") use no model |

Each scene, complete with every branch — click one to open it:

<details>
<summary><b>A. Voice: answered directly</b> — you → WebRTC → gpt-live-1.2 → the answer in about a second; interrupt, mute, black screen, hang-up, network drops</summary>

![A. Voice: answered directly](docs/images/scene-voice.en.svg)

</details>

<details>
<summary><b>B. Hand to Codex: heavy work on your Mac</b> — Live delegates → the task with a screenshot → codex app-server → the result spoken back; follow-ups, stop, approvals</summary>

![B. Hand to Codex: heavy work on your Mac](docs/images/scene-codex.en.svg)

</details>

<details>
<summary><b>C. Skydive: done in your app</b> — instant commands without a model, or the planner loop: look → write a line (gpt-6.1-terra) → gate → run → look again</summary>

![C. Skydive: done in your app](docs/images/scene-skydive.en.svg)

</details>

<details>
<summary><b>D. The done check</b> — the decision model jev-latest first (~0.3 s), the planner model when unsure or not done, at most two more tries</summary>

![D. The done check](docs/images/scene-check.en.svg)

</details>

<details>
<summary><b>E. When it asks you</b> — the request, every line, Codex's approvals: only before what can't be undone; what happens after yes, no or silence</summary>

![E. When it asks you](docs/images/scene-safety.en.svg)

</details>

<details>
<summary><b>F. Rehearse / Guide</b> — gpt-realtime-2.1 gives one step from the element list; says it or marks it, never clicks</summary>

![F. Rehearse / Guide](docs/images/scene-rehearse.en.svg)

</details>

More on routes and the timing of a voice task: [architecture and routing](docs/ARCHITECTURE.md) (Chinese).

## Test results

On a 100-case suite of everyday macOS tasks (Mail, browser, Finder, Notes, System Settings, Calendar, code editor; each case has a start state and a pass check decided by a script), run in a real user account. Current version **0.2.8.0**, each case counted by its latest result:

| | Result |
|---|---|
| Pass (96 scored cases) | **96 / 96 (100 %)** |
| Time of a passing case | median **17.1 s**, p90 76 s |
| Cases that must ask you first (send, delete, buy, enter a password) | **14 / 14** |
| Cases handed to Codex | 10 / 96 |
| By app | Mail 15/15, multi-app 10/10, System Settings 9/9, Safari 16/16, Notes 13/13, Finder 13/13, Calendar 9/9, code editor 10/10, task list 1/1 |

What is still weak: 26 questions the app did not need to ask, in 11 cases, most of them from tasks handed to Codex (its tool calls ask for approval: 7 in one mail draft, 6 in one web search), and closing a window (cmd+w) asks too. 3 cases depend on this account's own files and are not scored (29 files in Downloads where the suite expects 6; twenty screenshots on the Desktop where it expects one).

Round-by-round records and the reason for each case: [test results](docs/TEST-RESULTS.md).

## Install

1. **Prerequisites**: macOS 14 or later; the Codex CLI installed with an Azure provider configured, and its key variable (e.g. `AZURE_OPENAI_API_KEY`) exported in your login shell. Deploy `gpt-live-1.2` and the planner model (default `gpt-6.1-terra`) on the same Azure resource; `gpt-realtime-2.1` is used only in Rehearse / Guide mode. Optional: export `TYPESAFE_API_KEY` for the decision model of the done check (Settings → Skydive → Planner and done check, where the model, its address and a connection test are).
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
node scripts/macos-suite/run.mjs setup|run|teardown --in-my-account   # the 100-case suite (changes test data; read the script's notes first)
```

Tests touch only their own data: new files are moved to `~/E2E/quarantine` (never deleted); at the end, the apps the tests opened are closed, changed settings are restored, and the Codex threads the tests created are deleted.

## Known limitations

- Tasks handed to Codex are slow: about 5–14 s per step, often 1–3 minutes per task.
- With Stage Manager, windows of background apps are only thumbnails and can't be captured; then it relies only on UI elements and on-screen text.
- In windows with a very large number of UI elements (such as Finder's Recents), reading is cut off at 2.5 s and the list may be incomplete.
- Pressing Esc twice stops Skydive in any app (including in Calculator, where Esc twice clears the display).
- Most of the cost is GPT-Live: billed by duration, about $0.07 per minute with video, far more than the planner model.

## Documentation

| Document | Contents |
|---|---|
| [`SPEC.md`](SPEC.md) | Requirements and decisions |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture, routing, components and end-to-end scripts |
| [Test results](docs/TEST-RESULTS.md) | Round-by-round scores and the reason for each case |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | Model choice (Chinese) |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | Verification status of each feature |
| [`CHANGELOG.md`](CHANGELOG.md) | Release notes |

The experiment is written up as an article (Chinese): [Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md).
