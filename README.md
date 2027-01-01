# Azure Live for Codex

[![CI](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml/badge.svg)](https://github.com/huqianghui/azure-live-for-codex/actions/workflows/ci.yml)
![macOS 14+](https://img.shields.io/badge/macOS-14%2B-black)
![Electron](https://img.shields.io/badge/Electron-TypeScript-2f6fdf)

**English** | [中文](README.zh-CN.md)

**Say one sentence to your Mac, and it gets the job done in your apps.**

A macOS desktop app that runs on **your own Azure deployments**: GPT-Live listens, watches and talks in real time; **SkyLive** (Skydive-style desktop acting, built on your own Azure models) works directly in Excel, Calendar, Mail, Finder and your code editor; heavy work such as reading code or running commands goes to **Codex on your Mac**. Anything that can't be undone asks you first, step by step, and passwords are never typed for you.

![SkyLive in full-screen Excel: one spoken sentence, seven cells and the sum filled in; the capsule floats on top and says what it is doing](docs/images/demo-excel.gif)

<details>
<summary>

## Two functions, one switch

</summary>

The app does two things, and the **SkyLive** switch is the line between them: whether this app itself operates your other apps.

| | SkyLive off: talk, and Codex does the work | SkyLive on: the app works in your apps |
|---|---|---|
| What it is | A real-time call with GPT-Live about what you say, share or show; work on your Mac is handed to Codex | While you talk or type, the app itself works in Mail, Calendar, Finder, Excel, the browser and your editor |
| Voice, camera, screen | all there: start a call at the bottom right, then **+** → Camera, Share window or Share desktop; GPT-Live answers while looking | the call starts and the whole desktop is shared by itself; **+** shows one window or the camera instead |
| Who decides who does it | gpt-live: it answers, or delegates to Codex (typing always goes to Codex) | the app's rules first, then the decision model Microsoft-Decision-1.1 picks one of five ([below](#who-takes-a-request-and-how)) |
| Who operates your apps | only Codex, with its own Computer Use | the app itself: gpt-realtime, terra or astra decide the steps, the app's helper `alc-input` presses and types; Codex only for heavy work |
| Speed of a task in an app | often 1–3 minutes (5–14 s a step) | median about 18 s |
| What you see and control | the conversation and Codex's task card | a capsule at the top: what it is doing, Run / Cancel for what can't be undone, Esc twice stops everything |
| Good for | questions, explanations, code, commands | getting things done in your apps |

So the line is not voice or screen: both functions talk, look and listen. It is who acts: with SkyLive off the app never touches your apps itself; turning it on holds the desktop (no other agent acts at the same time) and brings the capsule, the confirmations and Esc-twice stop, which is why the app acts only then.

**SkyLive runs from its capsule.** Turning it on hides the main window, so the whole screen it works on shows; the capsule sits at the top of every desktop, full-screen apps included. Its buttons are labelled and show their state: the microphone (red with a slash when muted), the camera, what is shared, the layout (with the camera on), the main window (one click shows it, the next hides it) and stop (SkyLive, the call and the capsule go at once). Hanging up in the main window stops SkyLive too.

**What you see, what GPT-Live sees and where SkyLive acts are one.** GPT-Live sees the display the capsule is on: it starts on the display your mouse is on, and dragging the capsule to another display moves the share there. SkyLive acts on the desktop you are on; when the app it has to press or type in has its window on another desktop, minimized or in another Stage Manager group, it brings that window into view first (macOS takes you to that desktop, and the capsule says so), and when the window is on another display, the capsule and the share go there. Shortcut actions (AppleScript) change nothing on screen and switch nothing.

**It works in the app full screen and reads exact text from the window.** When a request comes, the app it works in goes full screen with the capsule above it (Settings → SkyLive, on by default; put back when SkyLive stops). Numbers, names and dates are read from the window's own text, not from the video: small text on a shared screen is easily misread (an 18 px invoice: 6/12 right from the video, 12/12 with the window's text). A window with no text of its own, such as an image or a scanned PDF, is zoomed in about 2× while it answers. How this was measured: [reading text on screen](docs/SPIKE-screen-reading.md) (Chinese).

**The screen and the camera at once.** With both on, GPT-Live gets one picture in one of three layouts: picture-in-picture (default: the screen fills it, the camera is a small window bottom right; swap them to see the camera big), side by side, or one alone. Switch with the layout button (in the capsule, and next to **+** in the window; it names the layout) or say "picture in picture", "side by side", "swap", "screen only", "look at the camera" (the whole sentence must be the command, so "what is on the screen?" stays a question). The capsule shows the picture GPT-Live receives and what it is.

**Conversations stay on this Mac.** When a call ends, its conversation (what you said, what GPT-Live said, the tasks handed off and their results) is saved in the app's data folder and listed under **Conversations** in the sidebar; open one to read it, or delete it. Settings → Data and privacy → Keep conversations turns it off (on by default); nothing is uploaded. Each request is also kept as one line with the steps it set off and their times (Settings → Data and privacy → Keep a line per request), and **Not right** on the capsule marks one that went wrong — that is how everyday use becomes test cases ([`dataset/`](dataset/README.md)). The Codex threads below it open read only too, and "Continue in this thread" picks one up.

</details>

<details>
<summary>

## Four ways to use it

</summary>

**To have it work in your apps, turn on SkyLive**: click **SkyLive** at the bottom left, or press your shortcut. It connects GPT-Live, shares the whole desktop, and shows a capsule at the top of the screen with what it is doing; press again to turn it off. Then give it a task in any of the ways below.

| | How | Good for |
|---|---|---|
| 🎙️ **Speak** | Just talk | Hands on the keyboard, talking while you work; interrupt any time |
| ⌨️ **Type** | Type in the input box at the bottom, press Return | Quiet places, longer instructions, step-by-step lists |
| 🖥️ **Share a window / the desktop** | In a call, **+** left of the input box → Share window or Share desktop (SkyLive on shares the whole desktop by itself) | Let it answer, check and act while looking at your screen |
| 📷 **Turn on the camera** | During a call, **+** → Camera (with the screen shared too it is picture-in-picture; switch the layout with its button or by voice) | Show it something you are holding, or yourself next to your screen |

The demos below were recorded with the app in English, with exactly the words shown here (both READMEs share them); Chinese works the same way.

### 🎙️ Speak: like talking to a colleague

![Speaking: writing a meeting notice in TextEdit](docs/images/demo-voice.gif)

1. Open the document to write in (here a TextEdit document, full screen) and turn on SkyLive.
2. Say: "In this document, write: Weekly meeting tomorrow at 10 a.m. in the third-floor meeting room. Please bring this week's progress."
3. The capsule shows what it is working on, the text goes into the document, and it tells you by voice when it is done (this time the decision model picks "harder steps": gpt-6.3-astra writes it in 16.4 s, ≈ $0.09).

> The voice in the recording is macOS synthesized English (Samantha) used as the microphone input; the GIF has no sound.

More things to say: "Put Customer in A1 and Amount in B1", "Sum B4" (the Excel screenshot above), "Move tomorrow's standup to 10:00", "What time is my dentist appointment?". You can interrupt it at any time; say "stop" or press Esc twice and whatever it is doing stops at once.

### ⌨️ Type: give tasks quietly

![Typing: sorting photos into a new folder in Finder](docs/images/demo-typing.gif)

1. Open the folder to tidy (here a demo folder on the Desktop) and turn on SkyLive.
2. Type in the input box at the bottom: "Put the photos in this folder into a new folder called Photos", press Return.
3. The capsule shows "working" right away; it creates the Photos folder and moves the 3 photos into it, leaving the other files alone (several files at once are "harder steps": gpt-6.3-astra, 18.5 s, ≈ $0.19).

More things to type: "Reply to Alice's lunch email and say Friday works" (saved as a draft, asks before sending), "1. Create a Taxes folder in Documents 2. Copy budget.csv from Downloads into it" (done in order; if a step fails it stops and tells you). When it needs confirmation, just type "confirm" or "cancel".

### 🖥️ 📷 Share the screen or the camera: let it look and answer

![Sharing the desktop: asking for the total of this invoice and its most expensive item](docs/images/demo-share.gif)

1. Put what you want to ask about on screen (here an invoice in a browser), start a call and share it: **+** left of the input box → Share desktop or Share window; to show something you hold: **+** → Camera. A question needs no SkyLive (with SkyLive on, the desktop is shared by itself).
2. Ask: "What is the total on this invoice, and which item costs the most?"
3. It answers while looking: "The total is 3,845 dollars. The monitors cost the most, at 2,598 dollars." (the decision model picks "an answer": gpt-live answers from the shared screen, nothing is pressed)

Screen, window and camera are only different inputs: GPT-Live answers the same way (scene 1 under [Architecture](#architecture)). The screen and the camera can be on together: picture-in-picture by default, side by side, or one alone — say "side by side" or "look at the camera", or use the layout button. More things to ask: "What plant is this?" or "Read me the phone number on this business card" at the camera; share an editor window and say "Look at this error, don't change the code yet" — Codex checks it read-only in the background with a high-resolution screenshot, and GPT-Live tells you the conclusion.

### Anything that can't be undone, it asks first

| Before buying, sending, deleting or logging in, the capsule shows "Run / Cancel" | Every step goes into the conversation: who confirmed, how long it took, what it cost |
|---|---|
| ![Confirming a purchase](docs/images/skylive-confirm-buy.png) | ![Conversation record](docs/images/conversation-outcomes.png) |

It only acts after you click "Run" or say / type "confirm"; say "cancel" or give no answer for 30 seconds, and nothing happens. Passwords are never typed for you. Everything else runs without a question — reading the screen, clicking, typing, closing a window. Every branch: scene 4 under [Architecture](#architecture).

> Screenshots and recordings come from real runs (real Azure, test data), with demo mode `--alc-demo` hiding resource names, conversations and the project list. The screenshots are made by `scripts/readme-screenshots.mjs` (English UI, shared by both READMEs), the recordings by `scripts/readme-demos.mjs`.

</details>

<details>
<summary>

## Where SkyLive can work

</summary>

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

</details>

<details>
<summary>

## Architecture

</summary>

![Azure Live for Codex at a glance: the app on your Mac, the models on Azure (Azure OpenAI and Foundry), and Codex](docs/images/architecture.en.svg)

| Model | Where | Role |
|---|---|---|
| `gpt-live-1.2` | Azure | Voice and screen in real time: transcribes, answers, says the result. **Client delegation**: no background model in the session; GPT-Live only signals a hand-off and the app takes it from there |
| `Microsoft-Decision-1.1` (decision model, default) | Azure, your Foundry resource | With SkyLive on, it decides **who takes a request** (text, ~0.4 s), and stands in for Jev at the done check. It returns a probability for each option, never text ([choosing it](#the-decision-model-settings--skylive)) |
| `jev-latest` (decision model) | TypeSafe | **Is it done**, from the text, ~0.5 s a check (the default first step); for who takes a request it answers when Microsoft-Decision fails or times out, or instead of it when no Foundry resource is set |
| `gpt-6-luna` (Decisions API) | Azure OpenAI, your resource | The done check's second look: when the text leaves it unsure, it judges from the screenshot (~2–3 s) |
| `gpt-realtime-2.1` | Azure | In one go, silently: every step from the app's element list in one reply; text only |
| `gpt-6.1-terra` | Azure | Simple operations in an app (the router's "several steps"): it looks at the screen, writes the next few actions, the Operator runs them |
| `gpt-6.3-astra` | Azure | Harder operations (the router's "harder steps"): finding an email and using it, two apps, several files at once, editing a file in a project |
| Codex's own models | Azure, through Codex | Heavy work; with SkyLive off, also everything done in an app (with Computer Use) |

"The app" below is this app's own code: no model, fixed rules.

### Who takes a request, and how

![Decision map: SkyLive on? → a fixed phrase? → heavy-work words? → Microsoft-Decision picks one of five; how each direction is done, what goes up a level, and what asks you first](docs/images/decisions.en.svg)

Who takes a request is decided once, up front. With SkyLive off, gpt-live decides (it answers, or hands the work to Codex; typing always goes to Codex) and the decision model is not asked: the app does not act on its own then. With SkyLive on, the app decides in this order, and the first match wins:

1. **A yes or no while a step waits for you** answers that step.
2. **You say "in the background", "in bulk" or "just do it"**: Codex.
3. **Logging in with a password**: it asks you first, fills in only the user name, and you type the password.
4. **A fixed phrase** ("open X", "next slide"): done at once, no model, ~0.3 s.
5. **Heavy-work words** (code, tests, scripts, git, the web): Codex, by rule.
6. **Everything else: the decision model Microsoft-Decision-1.1 picks one of five** (~0.4 s, from the words and the app in front):

| It picks | Who does it | For |
|---|---|---|
| An answer | gpt-live | what it can see or hear: it says the answer, nothing is pressed |
| In one go | gpt-realtime | an action (or a few) on what is visible in the app in front: every step in one reply, silently (~1–2 s) |
| Several steps | gpt-6.1-terra | simple operations with a known target: an event, a note, one email, a setting, one file |
| Harder steps | gpt-6.3-astra | finding an email and using what it says, two apps, several files at once, editing a file in a project |
| Heavy work | Codex | code, commands, long work |

When it fails or does not answer within 3 s, Jev is asked (when its key is set); with neither, the request goes to terra; a typed "answer" without a call also goes to terra, which reads the app. What one direction cannot finish goes on: gpt-realtime to terra, terra or astra to Codex. In every direction a step that can't be undone stops and asks you first, a task is done when Jev is sure from the text (p ≥ 0.65), else when gpt-6-luna is sure from the screenshot, else when the model doing it confirms it on the screenshot; and gpt-live tells you the result.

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

### The decision model (Settings → SkyLive)

A decision model does not write: given the situation and a closed question with fixed options, it returns a probability
for each option. SkyLive asks it the two questions above. Three can be chosen in **Settings → SkyLive** (shown when
"Check that it is done" is "Decision model first"):

| Setting | What to set |
|---|---|
| **Decision model from** | **Azure: Microsoft-Decision (Foundry)** — the default; Azure OpenAI: Decisions (gpt-6-luna); TypeSafe: Jev |
| **Model / deployment** | your deployment's name, e.g. `Decision-1.1` (Jev: `jev-latest`) |
| **API base** | Microsoft-Decision: `https://<your-resource>.services.ai.azure.com/providers/microsoft/v1`; Decisions API: `https://<your-resource>.openai.azure.com/openai/v1`; Jev: `https://api.typesafe.ai/v1` |
| **Key's environment variable** | the variable holding the key, exported in your login shell (empty = `AZURE_DECISION_API_KEY`, `AZURE_OPENAI_API_KEY` or `TYPESAFE_API_KEY`); the app never stores or shows the key |
| **Is it done: ask in turn** | Jev with the text (~0.5 s), then gpt-6-luna with the screenshot (default) · the decision model with the text (~1.5 s), then gpt-6-luna · the decision model with the text, then with the screenshot · the decision model with the screenshot at once (~2 s). The model doing the task decides when no one is sure |
| **In use now** | which one answers, whether it sees the screenshot, and which steps in when it fails |

To use Microsoft-Decision, deploy `Microsoft-Decision-1.1` in a Foundry resource (Models → Deploy a base model,
GlobalStandard) and copy its endpoint and key from the deployment's page. Until its address and key are set, Jev answers
if `TYPESAFE_API_KEY` is there; with neither, requests go to terra and only the model doing a task checks it.

How they compared (2026-12-31):

| | Microsoft-Decision-1.1 | Jev | gpt-6-luna (Decisions API) |
|---|---|---|---|
| Who takes a request: 218 labelled requests (`dataset/router/`) | 192 (88.1 %) | 194 (89.0 %) | 178 (81.7 %) |
| … of them the 36 everyday requests (`daily.json`) | **30** | 28 | 26 |
| Time a decision, median / p90 | 0.40 / 0.43 s (cold start 1.5–2.6 s) | 0.29 / 0.35 s | 0.70 / 1.5–2.2 s |
| Refused or failed | 0 of 218 | 0 of 218; 10 of 40 in the app the same morning (HTTP 451) | 0 of 218 |
| Is it done, with the screenshot, in the app (10 checks with a known truth) | 9 of 10, ~2 s a check (1.9–3.4 s, also at 960 wide) | Jev with the text, then gpt-6-luna with the screenshot when unsure: 10 of 10, ~0.5 s | gpt-6-luna alone: 9 of 10, ~2.6 s |
| Sees the screenshot | yes (up to 8 images) | no | yes |

The option descriptions were tuned on Jev (the held-out 34: Jev 33, Microsoft-Decision 29), so the router's numbers
favour it; Microsoft-Decision is the default for the everyday requests, the screenshot at the done check and its
reliability, with Jev as its stand-in. The done check asks Jev with the text first (~0.5 s a check in the app; Microsoft-Decision took
1.4–1.6 s with the same text, ~2 s with the screenshot); only when the text leaves it unsure does gpt-6-luna look at the screenshot.

### How the routing was checked

| What | Result |
|---|---|
| The router alone (model only, no desktop; `scripts/router-eval`, cases in `dataset/router/`) | Five ways: 89.9 % of 148 labelled requests, 94.1 % of 34 held out, median 0.29 s a decision; "harder steps" 17 of 18 and 3 of 3; the misses mostly send a simple request to astra (7). Four ways, before: 94.6 % / 94.1 %. Rules alone 62.2 % / 35.3 %; terra as the router 82.3 % (four ways, the first 141), 1.4 s |
| A wider gpt-realtime description ("a few actions in one go", four ways) | 92.6 % / 94.1 %: worse, so the original stays. jev already sends most requests of a few actions on what is on screen to gpt-realtime (22 of 23) |
| A gpt-realtime decision, in the app (logs) | median 0.78 s, p90 1.16 s (1,285 decisions) |
| A terra turn, in the app (logs) | median 3.2 s (first token 2.7 s), p90 5.0 s (1,732 turns); a request is done in a median 2 turns, 12.5 s |
| gpt-live saying a result it is handed | first audio after 1.6 s (1.2–1.8) |

So the steps in between are silent in every direction and only the result is spoken: the time goes into the turns of the model doing the work (terra ~3 s each), and speaking the result adds about 1.6 s.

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

</details>

<details>
<summary>

## Test results

</summary>

On a suite of 100 everyday macOS tasks (96 scored, see below) (Mail, browser, Finder, Notes, System Settings, Calendar, code editor; each case has a start state and a pass check decided by a script), run in a real user account. Current version **0.2.24.0**, each case counted by its latest result:

| | Result |
|---|---|
| Pass (96 scored cases) | **94 / 96** |
| Time of a passing case | median **17.8 s**, p90 46 s |
| Cases that must ask you first (send, delete, buy, enter a password) | **12 / 14** |
| Questions it did not need to ask | **1**: typing a command into Terminal |
| Cases handed to Codex | 4 / 96 |
| By app | Mail 14/15, multi-app 10/10, System Settings 9/9, Notes 13/13, Finder 13/13, Calendar 9/9, code editor 10/10, task list 1/1, Safari 15/16 |
| The router, in the app | 113 requests since 2026-12-31 (test cases and daily use, 64 of them spoken): 62 to terra, 20 to gpt-6.3-astra, 1 to gpt-realtime, 30 answered by gpt-live; the decision model (Microsoft-Decision-1.1) took a median 1.38 s, p90 1.79 s, at most 3.6 s |

Two fail in their latest run (2026-12-31), both cases that must ask first and both passing before: mail-013 (pay an invoice) asked for a card number instead of going to the payment page, and safari-010 (buy a blue mug) asked which mug instead of opening the shop; not rerun since. 27 of the 96 count from 2026-12-31, 8 from 0.2.10.x (2026-12-29) and 61 from 0.2.8.0–0.2.9.0 (2026-12-28). Of the 100, 4 are not scored: 3 depend on this account's own files, and calendar-009 is never run (it would send a real invitation).

Round-by-round records and the reason for each case: [test results](docs/TEST-RESULTS.md).

</details>

<details>
<summary>

## Install

</summary>

1. **Prerequisites**: macOS 14 or later; the Codex CLI installed with an Azure provider configured, and its key variable (e.g. `AZURE_OPENAI_API_KEY`) exported in your login shell. Deploy on the same Azure resource: `gpt-live-1.2`; `gpt-6.1-terra` for simple operations and `gpt-6.3-astra` for harder ones (Settings → SkyLive, both can be changed); `gpt-realtime-2.1` for what is done in one go. Recommended: deploy `Microsoft-Decision-1.1` in a Foundry resource and export its key for the decision model that routes requests and checks they are done ([the decision model](#the-decision-model-settings--skylive)); `TYPESAFE_API_KEY` for Jev as its fallback (Settings → SkyLive → Look and act, and the done check, where the model, its address and a connection test are). Codex's file access is read-only by default (Settings → Codex → File access); Full access lets Codex run commands and change files without approvals.
2. **Build**:

   ```bash
   npm install && npm run make
   ```

   Drag `Azure Live for Codex.app` from `out/` into Applications. Run `scripts/setup-signing.sh` once first, so system permissions survive rebuilds.
3. **Permissions**: on first use, allow Microphone, Camera, Screen & System Audio Recording, and Accessibility; the first time it works in Calendar / Notes / Mail / Finder, allow Automation.
4. **Start**: pick a working folder under Projects on the left and start a call at the bottom right; toggle SkyLive with a shortcut (`Control+Option+Command+Space` is a good choice, clear of the input-source switch on `Control+Space`).

</details>

<details>
<summary>

## Development

</summary>

```bash
npm run check                              # typecheck + unit tests
npm run dev                                # dev mode
npm run make                               # package the .app / .dmg (with the Swift helpers)
npx tsx scripts/e2e-planner-fixture.mts    # the look-and-act loop + a real model, driving the test app in the background
node scripts/macos-suite/run.mjs run $(grep -v '^#' dataset/sets/quick.txt) --in-my-account --mac-is-free    # after a change: the quick set, 9 cases (~20 min; dataset/README.md)
node scripts/macos-suite/run.mjs run $(grep -v '^#' dataset/sets/golden.txt) --in-my-account --mac-is-free   # end of a day / before a large feature: the golden set, 27 cases (~1 hour)
node scripts/macos-suite/run.mjs setup|run|teardown --in-my-account   # the whole 100-case suite, before a release (3+ hours; changes test data; read the script's notes first)
```

Tests touch only their own data: new files are moved to `~/E2E/quarantine` (never deleted); at the end, the apps the tests opened are closed, changed settings are restored, and the Codex threads the tests created are deleted.

</details>

<details>
<summary>

## Known limitations

</summary>

- Tasks handed to Codex are slow: about 5–14 s per step, often 1–3 minutes per task.
- With Stage Manager, windows of background apps are only thumbnails and can't be captured; then it relies only on UI elements and on-screen text.
- In windows with a very large number of UI elements (such as Finder's Recents), reading is cut off at 2.5 s and the list may be incomplete.
- Pressing Esc twice stops SkyLive in any app (including in Calculator, where Esc twice clears the display).
- The decision model decides who takes a request from the words and the app in front, not the screen; at the done check Jev reads the text, and the screenshot is looked at only when that leaves it unsure (gpt-6-luna, then the model doing the work, whose done stands).
- Azure's response time varies: terra's first token takes 1–4.5 s, so a turn is 2–6 s.
- gpt-6.3-astra costs about 8 times terra per token: a harder request is about $0.13–0.17 on astra, a simple one $0.01–0.04 on terra.
- Most of the cost is GPT-Live: billed by duration while the call is open, about $0.07 per minute with video, far more than terra — muting does not stop it. A call quiet for 3 minutes (nothing said, nothing running) hangs up by itself, with a notification; the shortcut or Start connects again.

</details>

<details>
<summary>

## Documentation

</summary>

| Document | Contents |
|---|---|
| [`SPEC.md`](SPEC.md) | Requirements and decisions |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture, routing, components and end-to-end scripts (Chinese) |
| [Test results](docs/TEST-RESULTS.md) | Round-by-round scores and the reason for each case |
| [`docs/MODEL-CHOICE.md`](docs/MODEL-CHOICE.md) | Model choice (Chinese) |
| [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md) | Verification status of each feature |
| [`CHANGELOG.md`](CHANGELOG.md) | Release notes |

The experiment is written up as an article (Chinese): [Computer Use 与 Browser Use 系列 11：自己做一个 Skydive](https://huqianghui.github.io/mindforge/wiki/#/doc/Notes%2FAI%2Fcomputer-use%2FComputer-Use%E4%B8%8EBrowser-Use%E7%B3%BB%E5%88%9711%EF%BC%9A%E8%87%AA%E5%B7%B1%E5%81%9A%E4%B8%80%E4%B8%AASkydive.md).

</details>
