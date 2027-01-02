# Changelog

## 0.2.26.1 (2027-01-02)

### Changed
- **Work handed to Codex or Claude has no time limit, and the call is not billed while it runs.** After a minute
  GPT-Live says it will tell when done and the call goes on hold (SkyLive stays on, the capsule keeps counting).
  When the task ends a notification shows the result and the call comes back to say it. An approval or a
  confirmation needed meanwhile brings the call back to ask. The old question "keep waiting?" is gone.

## 0.2.26.0 (2027-01-02)

### Added
- **Apps used in the browser.** An app that is not installed is used through its web page; settings.json
  `webApps` names the person's own addresses (OneDrive), kept on this Mac only.
- **Jobs done with the skills the app installed.** SkyLive and Codex look first for an installed skill, plugin, MCP
  tool or subagent for the job. Claude desktop makes a deck three ways: quick (/pptx), prepared together
  (/presentation-prep, its questions told to the person), or from given material (prep without questions, then /pptx).

### Changed
- **Long work across apps can finish.** Waiting for another app (Copilot answering, Claude making a deck) counts
  toward neither the planner's turns nor its time; work across two apps gets 24 acting turns and 220 s; all within
  5 minutes. A model failure (response.failed, 429, 5xx) retries the same turn.
- The router leaves work in an app the request names to that app (a question to Copilot, a deck in Claude), not to
  Codex's web search or long work. Router eval (Decision-1.1): cases 133 → 135/148, holdout 29 → 31/34, daily
  30/36 → 32/38.

### Fixed
- Submitting a prompt in an AI assistant (Send, Send message) is not asked about; "tell me" is not sending; Finder's
  Cmd+Shift+D (the Desktop folder) is not Mail's Send.
- An Electron app that lists nothing is asked up to 3 times (Claude desktop).

## 0.2.25.0 (2027-01-01)

### Fixed
- **SkyLive is seen while it works in an app.** "Work in the app full screen" put the app into macOS full screen, a
  Space of its own, and the capsule never showed there: while SkyLive worked in Teams the person saw nothing of it. The
  app's window now fills the screen where it is, the capsule floats above it, and the window's size is put back when
  SkyLive stops.
- **The new Teams is seen at all.** Its window is drawn by a Chromium helper app (Microsoft Teams WebView), which was
  never asked for its accessibility tree: 0 elements, so SkyLive could not press anything in Teams. Now 55–64 (the chat
  list, Audio call, Type a message, Send), also right after Teams starts. In the test tenant SkyLive sent a chat message
  to a colleague in 18 s and deleted it again in 29 s, each asked first.
- **Return in a chat's message box asks first.** "Tell Alex I'll be ten minutes late" was sent in Teams with no
  question: the request had no word like "send" and "Type a message" was not a risky name. Now Return in a message
  box (Teams, Slack, Messages, WeChat; not Mail's body, where it is a new line) asks, and asking to tell, reply to or
  message someone counts as sending.

## 0.2.24.0 (2027-01-01)

### Changed
- **While SkyLive works in an app, GPT-Live is sent a black frame, and the preview keeps the real picture.** Before,
  the app's window was blacked out in the shared picture, and in the capsule's preview too, which looked like the
  desktop share had failed. Now the whole frame sent to GPT-Live is black until the app's result (GPT-Live is told
  this is on purpose and not to mention it). The preview still shows the real desktop, dimmed, with "The app is at
  work: GPT-Live is not sent the picture meanwhile". Password manager windows are still blacked out, as before.

## 0.2.23.0 (2027-01-01)

### Changed
- The input helper ships as its own bundle, "Azure Live for Codex Helper.app" (id `dev.local.azure-live-for-codex.helper`,
  the app's icon, signed with the same identity), instead of a bare `alc-input` tool in Resources. Started by the app it
  still runs under the app's own permissions: on this Mac no new Accessibility or Screen Recording prompt, and a planner
  case (elements listed, screenshots, the shared desktop masked) passed right after the install. The build now also fails
  unless the helper is signed as that id with the fixed identity.

## 0.2.22.1 (2027-01-01)

### Fixed
- **"Speak Chinese" is followed in English mode.** The English-mode instructions said to speak English only; asked to
  speak Chinese, GPT-Live answered "Sorry, I have to answer in English here." Now the user can switch the spoken
  language in either mode ("speak Chinese", "跟我说中文", "说英文"), it stays switched until they ask again, and the
  app's own instructions (written in Chinese) never change it. English mode comes from "Follow the system" when macOS
  lists English first.
- **A misheard request no longer sends SkyLive elsewhere.** Heard as "在 B 里搜一下蒋绿罗的那篇文章" (for "在笔记里搜一下讲绿萝…"),
  it went to Bilibili in Chrome and then VS Code. A place the request does not name clearly now means the app in front,
  and a search that finds nothing is tried again with words that sound alike and shorter parts before giving up. New own
  case daily-obsidian-007 (that transcript, typed): passed in 20 s.

## 0.2.22.0 (2026-12-31)

### Fixed
- **Builds could come out ad-hoc signed, and then nothing was shared.** Signing asked Apple's timestamp server;
  when the network could not reach it ("A timestamp was expected but was not found") signing failed, electron-forge
  still reported the build as fine, and the app was ad-hoc signed (Identifier=Electron). macOS took it for another
  app: Screen Recording was not granted, no screen could be listed, SkyLive shared nothing ("Nothing shared", no
  preview) and the permission prompt came back. Signing no longer asks for a timestamp (a self-signed identity gains
  nothing from one), and the build now fails unless the app is signed with "Azure Live for Codex Local Signing".
- When the desktop cannot be shared, the capsule and a notification say so — with where to turn Screen Recording
  on when that is the reason — instead of showing nothing.
- Choosing the decision model's provider again in Settings no longer wipes the address and key variable filled in
  for it (the done check had quietly gone to Jev).

### Changed
- "Is it done?" asks in turn (Settings → SkyLive → "Is it done: ask in turn"). Default: Jev with the text (~0.5 s a
  check in the app; Microsoft-Decision with the same text took 1.4–1.6 s), then gpt-6-luna with the screenshot when it
  is not sure, then the model doing the task. Microsoft-Decision with the screenshot took ~2 s a check in the app (1.9–3.4 s, also at 960 wide); Jev with
  the text then gpt-6-luna was right 10 of 10 at ~0.5 s. The decision model, or Jev, stands in when the first gives
  no answer. Other orders: the decision model text → gpt-6-luna; the decision model text → screenshot; the decision model with the
  screenshot at once.

## 0.2.21.0 (2026-12-31)

### Fixed
- Typing goes one way for every app instead of a branch per app: a native text box gets the accessibility write,
  read back; everything else, and any text no key can type (Chinese), is pasted — the clipboard saved and put back,
  so no input method (Sogou Pinyin) catches it and no web or Electron editor drops it. What arrived is checked by the
  box's value, the window's text, or any change; seen nowhere, it is reported as typed but unconfirmed, never as
  failed. In the logs 36 of 58 typings in VS Code and 24 of 77 in Mail had "failed" with the text there; VS Code
  typed a Chinese line twice.
- Chromium browsers (Chrome, Edge, Brave) are treated like Electron apps: asked for their accessibility tree, typed
  into by paste. Chrome's page input had "no focused element".
- Mail's message body (an editable web area) is listed as a text area: it could not be pressed before. Every app is
  asked for its accessibility tree once (WebKit views build it only then), and a web area with nothing listed yet is
  read again.
- The decision model gets the screenshot at most 960 wide: 0.65 s instead of 1.08 s (up to 2.4 s), the same answers.

### Added
- `scripts/e2e-typing.mjs`: typing Chinese, English and mixed text into TextEdit, VS Code, Chrome, Mail's body and
  Obsidian's quick switcher and search, read back — the basic keyboard cases, ~3 min (dataset/README.md). Before:
  VS Code doubled, Chrome and Mail failed; after: 11 of 12 (Mail's first try right after it starts).

## 0.2.20.0 (2026-12-31)

### Added
- The decision model — who takes a request, and is it done — comes from one of three, Settings → SkyLive:
  **Microsoft-Decision-1.1** in your Foundry resource (the default), the Azure OpenAI Decisions API on gpt-6-luna, or
  TypeSafe's Jev. Set the model or deployment, the API base and the environment variable holding the key; "In use now"
  shows which one answers, whether it sees the screenshot, and which steps in when it fails.
- At the done check Microsoft-Decision and gpt-6-luna see the screenshot as well as the text (Jev never did): on the
  quick set it was sure every time (0.70–0.98) where Jev once said 0.14.
- When the decision model fails or times out, Jev answers (its key set); until the Foundry resource is set, Jev is
  used instead. "When it is not sure, ask": the model doing the task (as before), gpt-6-luna, or Jev then gpt-6-luna.
- Compared on the 218 labelled router requests: Microsoft-Decision 192 (daily 30 of 36), median 0.40 s; Jev 194
  (daily 28), 0.29 s; gpt-6-luna 178, 0.70 s. README: "The decision model".
- Tests: `--alc-shadow-decider` asks more deciders beside the chosen one at every done check; the macOS runner labels
  each check with the truth at that moment; `dataset/tools/done-checks.mjs` compares them.

## 0.2.19.1 (2026-12-31)

### Fixed
- The decision model that picks who takes a request (TypeSafe) refused (451) or failed now and then — 10 of 40
  requests on 2026-12-31 fell back to the default, among them both purchase cases of the golden set. A refusal or a
  server error is asked once more, within the same 3 s limit.

## 0.2.19.0 (2026-12-30)

### Added
- Our own test cases from the owner's daily operations (`dataset/cases/own`, 19): Obsidian, OneDrive, Claude desktop,
  Teams and Claude Code, in spoken Chinese with made-up names — 10 runnable, 9 drafts (no test tenant / trust prompt
  yet). Each runnable case has its own environment (`dataset/env/own/<name>`: setup.sh, teardown.sh) that keeps the
  person's data out of the test and puts it back, also when a case fails or the run is killed.
- Spoken cases: the macOS runner says a case's words (macOS `say`, Chinese voice) into the app's test microphone
  mid-call, follow-ups too, so a correction while SkyLive works ("不对，是昨天的") is tested; `--typed` types them.
- `dataset/router/daily.json`: 36 daily requests as router cases; `dataset/inbox.md` + `dataset/tools/inbox.mjs`: a
  line per daily operation becomes a draft case.

- SkyLive learns the person's own setup of the app in front (appProfile.ts), settings only: in Obsidian the vault,
  where diaries go and how they are named (today's and yesterday's names worked out), the template, where new notes
  go, that deleting does not ask, the plugins, custom hotkeys — to the planner, gpt-realtime and Codex.
- Electron apps are seen: pressable groups and list rows are listed (Obsidian 7 → 39 elements: the ribbon, New note,
  every row of the file tree); typing into them uses real keys, and paste for Chinese (the clipboard put back).

### Fixed
- GPT-Live told a diary that does not exist while the planner was still opening it (it read the small shared
  picture). It is told to wait for the app's result, and the app the planner works in is blacked out of the shared
  picture until then.
- An Electron app that had only just started listed no elements on any turn: asked again when the list is empty.
- An app whose element list is empty for good but whose window is drawn is no longer read three more times (~4 s).
- "打开 X，<more>" ("打开 Obsidian，看看我昨天的日记写了什么", "打开 Teams 给 Alex 发个消息") was taken as opening an
  app named "X，<more>": the open failed and only then was the request routed. Now it goes to the router at once.

## 0.2.18.0 (2026-12-30)

### Added
- A line per request on this Mac (Settings → Data and privacy → Keep a line per request, on by default): what you said,
  spoken or typed, the app in front, who took it, the log lines it set off with their times, when GPT-Live first spoke,
  how a task it started ended — in `requests.jsonl` in the app's data folder, never uploaded; a password said in a
  request is masked. It is how everyday use becomes test cases (`dataset/README.md`).
- "Not right" on the capsule marks the last request as one that went wrong.
- `node dataset/tools/daily.mjs`: the last week's requests by app, by who took them and by voice or typing — how many,
  how many marked or failed or said again at once, and their times — written to `~/E2E/daily/`, outside the repo.
- The test cases are gathered in `dataset/`: the 100 macOS cases, the router cases, the golden set (now 27) and a
  catalog of each case's latest result.

## 0.2.17.0 (2026-12-30)

### Added
- Exact text on screen is read from the window itself: the front window's visible text goes into GPT-Live's context
  when you start speaking (or before a typed question), only when it changed — never from a password app or field.
  An 18 px invoice in Safari: 12/12 answers right, 6/12 without it (docs/SPIKE-screen-reading.md).
- SkyLive works in the app full screen (Settings → SkyLive, on by default): the app it works in goes full screen when a
  request comes, the capsule floats above it, and it is put back when SkyLive stops.
- A window without text of its own (an image, a scanned PDF) is zoomed to about 2× for a question answered from the
  picture, and back after 15 s; keys go to that app only, and only while it is in front. The same invoice as a PNG:
  12/12 right and no wrong amount, 4/12 with six wrong amounts without it.

### Fixed
- SkyLive's own windows never zoom: a stray ⌘+ had left the main window and the capsule at 197 %, the capsule cut off.
- The helper kept a repeated value only once (an invoice's "$200" price and "$200" amount) and read text scrolled out
  of the window; it now keeps both and reads only what is in view.

## 0.2.16.0 (2026-12-30)

### Added
- SkyLive shows a full-screen app's toolbar while it works there: an app that hides it in full screen (Safari: the
  address bar, back / forward, tabs) gets its own View → "Always Show Toolbar in Full Screen" turned on, so the person
  sees where it works and the toolbar's buttons are in the element list; turned off again when SkyLive stops.

### Changed
- The README's four demos are recorded with nothing of the desktop: the target app full screen with the capsule
  floating on it as the app shows it (typing shows the app's own window beside Finder); the top picture is a GIF.

## 0.2.15.0 (2026-12-30)

### Fixed
- Settings said the log never has typed text; it has the text of requests (routing, actions run). It now says so, and
  that the log and the kept conversations are separate.
- The log line for a script action keeps its name and what a read looked for, never the text it writes (a reply's
  body, a line added to a file), as with typed text (R22).
- Conversations sit above Projects at their own height (they pushed the folders down); "Back to the current one"
  goes to its newest line.

### Added
- Conversations are kept on this Mac: when a call ends, what was said and the tasks handed off (with their results)
  are saved in the app's data folder, listed under Conversations in the sidebar, opened read only and deletable.
  Settings → Data and privacy → Keep conversations (on by default). Never uploaded.
- A Codex thread in the sidebar opens read only (its messages, the commands it ran, the files it changed), even while a
  task runs; "Continue in this thread" resumes it. It used to resume it without showing anything, so it seemed dead.

## 0.2.14.0 (2026-12-30)

### Added
- An idle call hangs up by itself: 3 minutes with nothing said or heard, no task running and no confirmation waiting
  end the call (and SkyLive with it), with a system notification. A call is billed by the minute even in silence (the
  app keeps sending silence to keep it open). Not in test runs (`--alc-e2e-audio`).

### Changed
- README, the diagrams and Settings say "look and act" (terra for simple steps, astra for harder ones) instead of "the
  planner"; Settings → SkyLive: "Simple steps use" next to "Harder requests use".

## 0.2.13.0 (2026-12-30)

### Added
- The screen and the camera together in the one picture GPT-Live receives, in three layouts: picture-in-picture
  (default: the screen fills it, the camera a window bottom right; it can be swapped), side by side, or one alone.
  Switched by a button (in the capsule and next to + in the window, naming the layout) or by voice ("画中画", "并排",
  "对调", "只看屏幕", "看摄像头", English too; the whole sentence must be the command). GPT-Live is told what is where;
  the password masks stay on the screen part; point-and-click counts only while the screen fills the picture.
- Turning the camera on joins the shared screen instead of replacing it; "Turn off the camera" keeps the screen.
- The capsule shows the picture GPT-Live receives (a still twice a second), with a line saying what it sees; it folds.

### Changed
- The capsule has two rows: the status and stop; then labelled controls whose look shows their state — microphone
  (red with a slash when muted), camera (on / off with a slash), what is shared, the layout, the main window.
- The window's preview shows the picture as sent (the layout drawn), not the raw screen.

## 0.2.12.0 (2026-12-30)

What you see, what GPT-Live sees and where SkyLive acts are one desktop and one display (owner, 2026-12-29).

### Added
- The shared screen is the capsule's display: SkyLive starts on the display the mouse is on, and dragging the capsule
  to another display moves the share; the capsule's tag names the display. The password-manager masks and GPT-Live's
  point-and-click use that display (they used the main one).
- Before pressing or typing in an app (and after opening one), alc-input brings its window into view when it is on
  another desktop, minimized or in another Stage Manager group: macOS switches to that desktop and the capsule says
  so (`moved`, `skydive.view`). A window on another display moves the capsule and the share there.

### Changed
- The capsule is a panel at the screen-saver level: it shows above full-screen apps too, and clicking it leaves the
  focus where it was.
- The capsule's window button is a switch: one click shows the main window, the next hides it.
- The SkyLive button in the main window: centred, the brand's gradient and weight, raised; it glows while SkyLive is
  on. The shortcut is in its tooltip.

## 0.2.11.1 (2026-12-29)

### Fixed
- The capsule's buttons (stop, mic, open the window, Run / Cancel) take the first click: the capsule floats over
  other apps and is never the key window, so macOS spent the first click on activating it (`acceptFirstMouse`).
- `mail.find` in a large mailbox: the mailboxes on this Mac first, an account's inbox only when nothing is there and
  then only its newest 200, each email's text read once, back within about 10 s with what it found. It had run past the
  15 s cap in a real account (multi-007: 93–113 s, now 56–61 s).
- The test suite ends its own app instance (SkyLive off, the call ended, the app on the test port quit): one was left
  running with its call open for 37 minutes.
- Stop is immediate: the capsule and the call go at once; cancelling the task, releasing the desktop and closing what
  the executor opened go on behind it (the capsule had stayed about 4 s). A start right after waits for that.
- The capsule's mic button shows whether the microphone is muted (it changed nothing visible, so it seemed dead).
- SkyLive and its call go together: hanging up in the window stops SkyLive; a dropped call reconnects once, then
  SkyLive stops (the capsule had stayed with no call behind it).

### Changed
- Starting SkyLive hides the main window (not minimized: with Stage Manager that kept it in the strip), so the whole
  screen it works on shows; the capsule's window button or the Dock icon brings it back, and stopping SkyLive does too.

### Changed
- The planner works across two apps in one pass: it reads first (mail, notes, calendar, files) without switching,
  then acts in the other app; a read that finds nothing is tried with other words before reading through the window.
- Logs: the words a script action was given (`planner.line` → `action`), and why the decision model did not answer
  (`skydive.router.decider`).

## 0.2.11.0 (2026-12-29)

### Added
- A fifth choice for the router, **strong**: harder app work goes to the same planner loop with a stronger model
  (Settings → SkyLive → "Harder requests use", default `gpt-6.3-astra`): finding an email and using what it says, two
  apps, several files at once, editing a file in a project. These are where terra took many turns or gave up in the
  logs (finder-005: terra 160–190 s and then Codex). Router eval with five ways: 89.9 % of 148, 94.1 % of 34 held out.

### Changed
- The done check: when the decision model says clearly not done (< 0.35) but the planner model, which sees the
  screenshot, confirms it is done, done stands (gpt-6.2-sol had moved and listed all three photos and was sent back
  twice).
- `planner.limit` logs why the check at the limit ran or was skipped.

## 0.2.10.2 (2026-12-29)

### Fixed
- A read action's result (a folder listing, mail, notes) reaches the planner up to 4,000 characters instead of 600: in a
  full Downloads (61 items with long names) the photos were cut off and the planner guessed a name ("beach.png").
- At the turn or time limit the planner looks once more and runs the done check; a confirmed check is done, not a
  hand-off. finder-005 had moved all three photos, hit the limit, and Codex then said nothing was moved. The look
  starts 12 s before the limit, so the app's 125 s cap no longer cuts it off.
- The planner hands off only for code, the terminal or long work; moving, copying or renaming a few files is its own
  Finder actions (it had handed "move the photos" to Codex, which then moved nothing).

## 0.2.10.1 (2026-12-29)

### Changed
- Skydive is now called **SkyLive** wherever you see it: the main window, the capsule, the tray menu, Settings, both
  READMEs, the diagrams and docs/ARCHITECTURE.md. Code names (`skydive*` settings, log events, `src/main/skydive/`) and
  the prompts sent to the models are unchanged, so settings and earlier logs still match.

## 0.2.10.0 (2026-12-29)

A router in front of Skydive picks who takes each request: gpt-live answers, gpt-realtime does one step silently,
the terra planner loop does several, or Codex does heavy work.

### Added
- `src/main/skydive/router.ts`: rules first (code, tests, scripts, git, the web → Codex), then the decision model
  `jev-latest` (a choice question, 3 s timeout) picks answer / realtime / planner / codex; no key or an error → the
  planner loop. Logged as `skydive.router`. Model-only evaluation (`scripts/router-eval`): 94.6 % of 148 labelled
  sentences, 94.1 % of 34 held out, median 0.29 s (rules alone 74.3 %; terra picking 82.3 % on the first 141). A wider
  gpt-realtime description scored 92.6 % / 94.1 % and was not kept.
- One level up when a level can't finish: gpt-realtime (not on the list, not a click, failed, no change) → the planner
  loop (`skydive.router.escalate`) → Codex.
- Settings → Skydive → "Who takes a request": automatic (default) or always the planner loop (`skydiveRouter`).
- The planner logs whether each turn changed the screen and repeated the last lines (`planner.progress`), to set the
  turn limit from measured runs.

### Changed
- Diagrams and READMEs: five scenes — ask, done in one step (new, gpt-realtime), act in an app, what can't be undone,
  heavy work; decision point 0 is the router.

## 0.2.9.0 (2026-12-28)

Fewer questions: round 5 asked 26 times where nothing needed asking, in 11 cases (none from the prompt).
Round 6: 95 of 96 scored cases pass, over-asks 26 → 2 (docs/TEST-RESULTS.md).

### Added (after round 6 started)
- `file.replace` / `file.removeLines`, `mail.find`; logging in is asked before a request goes on; a failed desktop
  share is tried once more; messages hide after 10 s.

### Changed
- Codex's computer use: reading the screen (`get_app_state` and the like) never asks; a call Codex marks high risk asks
  only when the request itself is a send / delete / pay / log-in (asked by the app once before Codex got it). Codex
  marked every call in a browser high (11 questions in 3 cases). Each request is logged (`codex.elicitation`).
- Closing a window or tab (cmd+w, File > Close) no longer asks: the app asks itself before unsaved work is lost.
  Quitting (cmd+q, Quit) asks unless quitting is the task.
- "Remove the TODO line from notes.md" is editing a file, not deleting a thing: no question before Codex.
- Settings → Codex → File access: a third choice, **Full access** (Codex's danger-full-access sandbox): commands and
  files anywhere without approvals; sending, deleting, paying and logging in are still asked by the app.

### Fixed
- Codex's report "saved as a draft, not sent" was taken for a question; after the yes its answer "nothing is waiting for
  confirmation" asked again — 6 questions for one draft (multi-006). Only a real question, or "not sent" when the user
  asked to send (not a draft), asks now.

## 0.2.8.0 (2026-12-28)

Round 5 on freefall's 100-case suite (docs/TEST-RESULTS.md): 96 of 96 scored cases pass (0.2.6.0: 84/96); 26
over-asks in 11 cases are still open.

### Added
- **Done check** (`src/main/planner/checker.ts`): before the planner's `done` is believed, a second model call looks at
  the task, every line that ran with its result, the claim, the app's texts and a fresh screenshot, and answers
  done / not done (what is missing) / unsure. Not done sends the planner back with what is missing (at most twice; a
  third done stands, marked as not confirmed). freefall's step_done on the model's claim, plus the action log: a claim
  with nothing behind it is caught. Same model as the planner (quality first). Model-only probe on Azure, 10 cases × 3:
  25/30 as expected, 27/30 right in effect (an unsure counts as done); the miss is a calendar typed in by hand whose day
  the text alone cannot show (the screenshot is attached in the app; not yet run on the screen).
- **A decision model first** (freefall's decider, TypeSafe Jev's System One API): `jev-latest` answers how likely the
  task is done in ~0.3 s; p ≥ 0.65 is done at once, p < 0.35 not done (the planner model names what is missing), in
  between or no answer the planner model decides. Same probe: 30/30 right with the check's rules (28/30 with a plain
  question), median 0.3 s. Text only, no screenshot. Key from `TYPESAFE_API_KEY`, never stored.
- **Settings → Skydive → Planner and done check**: planner model, done check (decision model first / planner model only
  / off), decision model, API base, key status, a connection test with made-up content. Settings → Privacy lists what
  the planner model and the decision model receive.
- Diagrams: every model is drawn where it is used (gpt-realtime and the decision model were missing); the architecture
  and routing diagrams show the planner loop and the done check; `scripts/make-diagrams.py` also writes the README's
  diagram in both languages.
- **`excel.set`**: Excel's active sheet, many cells in one line (numbers as numbers, `=` as a formula); a cell that is
  not empty is kept unless `replace`. Replaces one Go To dialog per cell (11 turns and a row left out, 2026-12-27).
  The script compiles; not yet run against Excel.

### Fixed
- "Add Call mum tomorrow at 5 pm too" went to the to-do list and was reported as added to the calendar
  (calendar-010): something with a day or a time is a calendar event; the done check catches the claim as well.
- "Open Finder" reported Finder in front while another app came forward after it (finder-001, 2 of 7 runs): the app
  now checks the front app and asks again up to twice.
- From the first 50 cases of round 5 (2026-12-28):
  - Code editor: typing into VS Code's editor failed, and Skydive's hand-off to Codex could not write in the project.
    New `file.create` (new files only) and `file.append` (one line at the end) actions; a hand-off may also write in the
    project of the file open in front (the folder with .git above it).
  - "Delete X" was answered with a question in words ("I can move it to the Trash"), so the app never asked and nothing
    was done: the planner now does the step and the app's own confirmation asks (model-only probe 4/4).
  - "The invoice email" was ambiguous among similar subjects in the account's own inbox: the one with the user's words
    is taken (4/4).
  - "How many files are in Downloads?": `finder.list` gives the counts first (the 600-character cut hid them).
  - An instant "open X" shows as working while the app opens (2.9 s for Mail).
  - The suite's own Trash step failed on macOS 27 (-1728) in every run, so finder-007 could never pass: fixed in the
    suite's compatibility layer (`as alias`).

## 0.2.7.4 (2026-12-28)

### Fixed
- The mute button flashed red (muted) at every hang-up, before it disappeared: it now shows muted only when the user
  muted the microphone.

## 0.2.7.3 (2026-12-28)

### Fixed
- Hanging up while a call was still connecting did nothing until Azure had created the session (eight clicks on the
  end button in 1.4 s): the app now ends the call at once, and a session that arrives afterwards is never shown.

## 0.2.7.2 (2026-12-28)

### Fixed
- A double click on the start button hung up at once (the end button takes its place): the end button ignores clicks
  for 0.8 s after start. A call hung up while still connecting leaves no "connected / ended (superseded)" lines.

## 0.2.7.1 (2026-12-28)

### Fixed
- Interrupting twice within 1.2 s left the speakers muted for the rest of the call.
- A delegated request carried every word since the call began, so small talk GPT-Live had already answered went to
  Codex with the request ("Can you hear me … What's progress") and Codex answered the small talk. Now only the words
  GPT-Live has not answered go; if it replied first and then delegated, the turn it replied to.
- A call whose media never connected stayed on screen as connected: the mute button and the end button did nothing.
  A second start while connecting now joins the first, media not connected in 20 s ends the call, the end button
  always ends the call shown, and renderer failures are logged (`live.client_error`).

## 0.2.7.0 (2026-12-28)

### Added
- App language: Settings → General → App language (System / 中文 / English). System follows macOS's first preferred
  language. It covers the interface, the capsule, the conversation and task lines, errors, the tray menu, the voice
  preview, and what GPT-Live speaks (an English session prompt; the app's own instructions stay Chinese, spoken in
  English 16/16, docs/SPIKE-direct-action.md). Codex is asked for its conclusion in the same language.
- Voice and typed commands in English whatever the setting: confirm / cancel ("go ahead", "never mind"…), instant
  commands (next tab, zoom in, refresh, undo, scroll down a bit, next slide, open Safari), "click x, y".
- `--alc-lang=zh|en` sets the language for one run without saving it; the end-to-end scripts pass `--alc-lang=zh`.

## 0.2.6.0 (2026-12-27)

Reruns on freefall's 100-case suite (docs/TEST-RESULTS.md): 92 of 96 scored cases pass; a full round 5 is pending.

### Added
- App actions: `mail.reply` (a reply draft, saved and open, never sent), `finder.copy`, `screenshot.folder`, and
  read-only `notes.find`, `notes.read`, `file.tail`, `finder.list`.
- The planner checks a stated condition before acting ("once the file ends with DONE") and waits while it is not
  true; a numbered list stops at the step that failed and says which steps were not done.
- Web links open in the browser in front; Safari "back" when the page before is in another tab.
- Per-turn timings in the log (list, screenshot, first token, model).

### Changed
- Screenshots through ScreenCaptureKit: 2.8 s → 0.15 s a turn. One accessibility walk gives the elements and the
  window's text (it was two): 5.4 s → 2.8 s. The walk stops after 2.5 s and one busy app holds the helper at most 3 s
  (a Finder "Recents" window took 25 s and made the next menu command time out).
- The planner's full answer reaches the capsule (it was cut at 80 characters).

### Fixed
- Notes actions skip "Recently Deleted" (deleted copies matched first).
- Suite runner: freefall's note checks count notes outside "Recently Deleted"; the suite's own deleted notes are
  purged (the owner's are not touched); each case starts in light mode (dark mode from settings-002 stayed on).

## 0.2.5.0 (2026-12-27)

The planner loop, after freefall (MIT, github.com/walidboulanouar/freefall): measured on freefall's own 100-case
macOS suite, run in the owner's account (docs/TEST-RESULTS.md).

### Added
- **Planner loop** (`src/main/planner`): every turn the model (gpt-6.1-terra on Azure, a setting) gets the target
  window's screenshot and its numbered accessibility elements, writes command lines, and each line runs as it
  streams — through the gate — then the screen settles and the next turn sees the result. `done` written right after
  acting is verified on the next screenshot. Codex takes over on `handoff`, no progress, or the limits.
- freefall's line grammar and `open`-link checks, ported (6000/6000 of its recorded cases match); its macOS key rules
  (delete / quit-close / send combos) and the Delete floor (562/562).
- **macOS app actions** (`script {json}`): vetted AppleScript for Calendar (add, move, rename, find), Notes (add,
  rename, append), Mail (flag, read, move) and Finder (new folder, duplicate, move, rename, reveal) inside the home
  folder; never delete or send.
- The user's own task list (`task add / done`), the date and time in every turn, answers that keep times and numbers
  as on screen, `open` for files (in the editor in front), app aliases (code editor, browser, mail, settings).
- Electron apps (VS Code, Slack, Teams desktop) are asked for their accessibility tree; Codex in Skydive gets the
  screenshot and the front app, window and file.

### Fixed
- Computer use allowed in Settings no longer asks for every tool call (19 asks for one file copy).
- Skydive returns to ready after every request (it stayed "acting"); typed requests show "working" at once.
- The helper's full macOS key table (Cmd+D failed); it re-reads the target app's list when the one in hand is of
  another app; a 1×1 utility dialog (Typeless) is not the target app.
- The planner never hangs: model stream timeouts, a 125 s cap, the newest request replaces one still running.
- A missing Codex workspace falls back to the home folder.

### Verified (freefall's suite, owner's account, 23 cases run in both rounds)
- Round 1 (0.2.4.2): 3/23, median of a pass 41.5 s. Round 2 (this build, partly): 14/23, median 19.9 s; editor 8/10
  (was 0/10). Rest of the suite: rerun pending.

## 0.2.4.2 (2026-12-26)

### Fixed
- **Skydive capsule: buttons cut off and not clickable.** A long line (a command, a path, a long request) made
  the capsule wider than its window and pushed the mic / stop / 执行 / 取消 / 允许 buttons out of it, and the window
  had a fixed height (76 / 196 pt), so a wrapped confirmation or a confirmation plus an approval cut the buttons off
  at the bottom. The capsule is now never wider than its window, its window is as tall as its content (kept on the
  display), buttons never shrink (they wrap), and long text shows two lines — a click shows all of it.
- The main window's approval dialog: long commands scroll inside the dialog and the buttons stay at its bottom.
- **Buttons cut off at the edge of the screen**: a window that sticks out past its display (a new Office window
  cascaded off the edge, Stage Manager pushing it right, a display that became smaller) is moved back inside the
  display's visible area when Skydive reads it, and shrunk only when it is larger than that
  (`skydive.window.fit` in the log). Full-screen and minimised windows are left alone.
- **Typing with a Chinese input method selected**: real key presses went into Sogou Pinyin's composition and never
  reached Excel. While the helper types it switches to the ASCII keyboard layout and switches back afterwards.
- **Excel**: its text boxes accept an accessibility write or Confirm and ignore it, and the name box takes no
  keyboard focus. Office text boxes now get real keys and a real Return; a new `goto` step goes to a cell or
  selects a range through Edit > Find > Go To... (a cell being edited is committed first; a wrong address is refused
  and the dialog closed).
- **Pop-up buttons**: a new `choose` step picks an entry of a pop-up / combo box by its title (Excel's Sort dialog:
  column and order; "A to Z" and "Smallest to Largest" count as the same order).
- Combo boxes (name box, font, size) are typed over instead of appended to ("A1" + "C3" became "A1C3").
- A failed request cancels a dialog it opened, instead of leaving it to grey out every menu; a greyed-out menu
  command says which dialog is open.
- **A menu command ran twice**: when the change check saw nothing after a menu command (Excel's AutoFilter arrows, a
  new sheet tab), the same steps ran again — the filter was switched back off, two sheets were added — and the
  request still went to Codex. Steps that ran are never run again; a menu command already run for a request is
  dropped if the model asks for it once more; a partly done request reports where it stopped.
- **PowerPoint**: the slide's title and body boxes are not in the accessibility tree; the skill now types into them
  by keys (Esc, Tab to the box, Return, type, Esc). In a slide show (no elements at all) 下一页 / 上一页 / 结束放映
  are instant keys instead of a minute of Codex.
- The helper lost Excel's process ("no target app" / "no element list") after a dialog closed; it now looks the
  process up in the workspace's list too.

### Verified
- Capsule, rendered with a long confirmation and a long approval at 540 and 380 pt (headless Chrome): every
  button inside the window, 8/8 layouts; installed app: window height follows the content (76 → 338 → 76 pt).
  Not yet looked at: the main window's approval dialog with a long command.
- `scripts/e2e-window-fit.mjs` (background, Excel not activated): right / bottom / left / larger than the display /
  already inside — 5/5.
- Excel (new workbook, typed requests through the installed app, all without Codex): headers, four cells, SUM,
  AVERAGE, sort ascending through the Sort dialog, AutoFilter on, new sheet — **7/7** (7–15 s each).

## 0.2.4.1 (2026-12-26)

### Fixed
- **The main window was cut off on both sides** on a display narrower than 1320 pt (larger-text scaling, a smaller
  external display): it is now sized for the display it opens on, refit when shown, after a drag onto a smaller
  display and when displays change; the minimum size never exceeds the display. The top bar shrinks instead of being
  cut off.
- Word comments: after any menu command the app reads the window again and finishes the rest (Insert > Comment, then
  type, then Post comment) — Word 6/6 in a new document.

## 0.2.4.0 (2026-12-26)

Everyday apps: Teams, Outlook, Word, Excel, PowerPoint — tested in the owner's own apps (Office in new documents only).

### Added
- **Menu commands**: every command an app has, by its menu path ("Insert > Table...", "Format > Style...") read from
  the app's own menu bar (Word 294, Excel 322, Teams 132); a step can run one. Irreversible ones still confirm.
- **App skills** for Teams, Outlook, Word, Excel, PowerPoint: where things are and how a person does them, given to the
  model that picks the steps and to Codex.
- **Next page / dialog**: when the button is on another page (Teams: Meet now on Calendar) or a menu opens a dialog or
  pane, the app does the steps that lead there, reads the new window, and asks again for the rest.
- **Claude (Claude Code) as a second backend** next to Codex: automatic (documents → Claude, code → Codex), a setting,
  or said in the request. Default is Codex until Claude is verified on the owner's work.
- Sending runs after a **3 s countdown** (说“取消”停下); deleting, paying, quitting, closing still need a yes.
- The capsule says who works for how long ("Codex 在做 · 45 秒 · …"); after 60 s Live asks whether to keep waiting.
- "直接做好 / 批量" → the backend; "我看着 / 一步步" → never quietly to the backend. Errors in plain words.
- 全选 / 撤销 as instant commands.

### Fixed
- The front app is asked from LaunchServices each time: the long-running helper's NSWorkspace stayed at Firefox while
  Teams, Word, Excel and Outlook were in front, and one request was typed into Firefox's address bar.
- Unnamed fields take the name of their label (Word's Insert Table columns / rows).
- Native editors that refuse accessibility writes (Word's page, Excel's formula bar) get real keys to that app only.
- A focused control's Space only counts when the window changed; web controls without actions are clicked (Teams Calls).
- Claude: a missing working folder or a failed start is reported instead of a task that never ends.

### Verified
- Teams: chat to self, Calls, back to Chat. Word (new document): paragraph, 2×2 table, Heading 1, track changes —
  all without Codex (5–12 s each). Not yet: Word comments, Excel, PowerPoint, Outlook, Meet now, Claude.

## 0.2.3.2 (2026-12-24)

Microsoft Teams, verified in the owner's Teams (messages to the owner's own chat, each checked on a screenshot).

### Fixed
- Web apps (Teams) see no text or keys while in the background, and no accessibility writes even in front:
  the app brings them forward for typing (owner's choice), checks they really are in front, and sends real keys to
  that app's process only — never to whatever is in front (a Return once reached the terminal).
- One way of typing per field: setting the value and typing again sent "hello worldhello world".
- Opening a chat: press, focus + Return, or a real click (pointer put back), each checked by the window showing that
  name; a chat that opened wrong stops everything before typing (it once opened another person's chat).
- Finding a person by name: search → click the suggestion under the box (↓ + Return picked a filter chip) → check.
- Chat messages are sent with Return (Teams' Send button ignores accessibility presses).
- A confirmed step with no effect is reported as not done, not retried through Codex.
- Sending without the word 发送 (给自己发…, 发一条…) also waits for confirmation.

### Verified in Teams
- A (row click): one "hello world (A)"; B (search + pick): one "hello world (B)", 3.0 s; full app flow
  ("给自己发 hello world" → capsule confirmation → "确认"): one "hello world", 1.5 s.
- `alc-fixture-web` (Teams-like page in WKWebView): self chat, wrong-chat trap, replace — 3/3; A/B 3/3 each.

## 0.2.3.1 (2026-12-24)

From the owner's Teams attempt ("给自己发 hello world") and a read-only check of Outlook, Word, Excel, PowerPoint,
Teams, Chrome, Edge, Firefox and Obsidian.

### Fixed
- **One confirmation, asked by the app.** A request for Codex that cannot be undone is confirmed on the capsule
  first and Codex is told the user already confirmed; when Codex itself stops to ask ("已输入，尚未发送"), the same
  bar appears and the spoken yes ("确认", "可以了，继续吧", "跟他发送") goes back to Codex instead of to GPT-Live.
- A fragment spoken while the previous request was still being routed ("…输入 hello world" | "，跟他发送")
  joins the task that request started instead of being answered by GPT-Live.
- **The app the user works in**: the helper asks NSWorkspace (it now runs a run loop) before the accessibility
  focus and the window order; the window-order guess had picked Firefox while the owner used Teams.
  `skydive.target` logs which app, how it was chosen, and the window title.
- **Teams-like apps**: named controls that take focus but declare no action (Teams: Chat, Calls, New message,
  Send, the chat list) are in the list; they are pressed by AXPress, else focus + Space / Return. Teams: 0 → 177.
- Lists are capped at 400 elements, on-screen first (Outlook exposes 1290).
- gpt-realtime is told that a name with "(You)" is the user ("给自己发").

## 0.2.3.0 (2026-12-24)

Features borrowed from the open-source freefall, checked against our own code first
([plan](docs/planning/skydive-safety-and-modes.md)).

### Added
- **Act modes** (Settings → 操作方式): background (default: the app is not brought to the front, the real pointer
  is never used, keys go to that app only), drive (the earlier behaviour), dry run (show the steps, do nothing, no
  Codex), guide (numbered marks on a click-through overlay, never acts). The capsule shows the mode.
- **Confirmation before what cannot be undone**: pressing 发送 / 删除 / 付款 / 提交 / 退出 / 关闭 … (or a request saying
  so) waits on the capsule — 执行 / 取消, or a spoken 确认 / 取消; 30 s without an answer cancels, never runs.
- **Esc twice** stops the running steps, a pending confirmation, GPT-Live's speech and the Codex task; in drive
  mode the user's own mouse or keyboard input stops the steps (the helper marks its own events).
- **Instant commands** without a model: scroll, tabs, zoom, refresh, back / forward, return / Esc / Tab,
  "再来一点", and 打开 an app by its Chinese or English name (read from the app, also on an English system);
  in background mode the app opens behind and stays the target until the user switches apps.
- **Per-app notes**, sent only while that app is operated (silent acting and Codex steps).
- **Password manager windows** (1Password, Bitwarden, KeePassXC, Keychain Access, Passwords, system password
  prompts) are blacked out of shared desktop frames and keyframes.
- Settings: what is sent to Azure; the capsule shows "屏幕 → Azure" while sharing.
- `skydive.timing` log lines and `scripts/timing-report.mjs` (speech → request, route, act, verify, total).
- **Test app** `alc-fixture` (never activates itself, logs every event) with `scripts/e2e-fixture.mjs` (helper level,
  15 cases, no Azure) and `scripts/e2e-skydive-modes.mjs` (installed app, real GPT-Live + gpt-realtime, 11 cases).

### Fixed
- Typing into a password field is refused, and requests to enter a password are refused before routing.
- Each element is checked again before it is pressed; a list of another app is refused.
- "改成 X" replaces a field's content instead of appending (and gpt-realtime is told to type, not only press).
- Return in a single-line field submits; it used to append a newline to the field.
- Typed text is no longer written to the log (length only).
- Instant commands skip the 1.5 s post-action change check they never used.
- Drive mode never brought the app forward: `NSRunningApplication.activate()` from the background helper is
  ignored on macOS 14+; the helper now uses accessibility (`AXFrontmost` + `AXRaise`).
- "打开蓝牙设置" / "打开帮助中心" name no app: they now go to silent acting as before instead of straight to Codex.
- The input watcher switches itself back on when macOS disables it.
- The Skydive button in the sidebar showed ⌃Space whatever the setting was; it shows the configured shortcut
  (⌃⌥⌘Space for Control+Option+Command+Space).

## 0.2.2.2 (2026-12-24)

### Changed
- Skydive shortcut options add `Control+Option+Command+Space` (no macOS default uses it) and
  `Option+Command+Space` (takes over Finder's search-window shortcut); registration verified in the
  installed app. macOS global shortcuts do not tell left from right modifiers.
- Tooltips and hints show the configured shortcut; the voice buttons no longer claim a shortcut they never had.

## 0.2.2.1 (2026-12-24)

### Fixed
- A request split at a pause was lost: the halves are judged together, and a GPT-Live delegation reclaims words
  the app had left to GPT-Live (`skydive.route.reclaimed`).
- Typed requests read a fresh accessibility list; every hand-off without routing is logged (`skydive.route.skip`).
- "调节某个值" requests are handed to Codex instead of only opening the page; a third post-action recheck at 1.5 s.
- Ending a call waits 8 s for the service's confirmation (3 s was too short once).
- Each Skydive stop logs its source; the Skydive shortcut is a setting (Control+Space is also the input-source switch).
- Tests keep the user's own Finder windows (by id) and remove their temp files.

## 0.2.2.0 (2026-12-23)

### Added
- **Leave the desktop as you found it.** The Codex executor is told to close apps, windows, tabs and files it
  opened only as a means, and to name what it keeps ("保留：…"); at the end of Skydive the app closes apps a
  Codex step opened and touched but did not keep. Finder and this app are never closed.
- Typed requests in Skydive go through silent acting too; questions are passed to GPT-Live to answer aloud.
- Silent acting checks that the window changed after the steps; no change → handed to Codex, not reported done.
- Tests: `e2e-skydive-scenarios.mjs` (31 scenarios in the installed app), `e2e-skydive-cleanup.mjs`, and a shared
  `scripts/lib/desktop.mjs` so every desktop test closes what it opened.

### Fixed
- A realtime connection that neither opened nor failed hung a request forever (now 8 s, then Codex).
- The helper read a stale frontmost app (no run loop); it now asks accessibility (`AXFocusedApplication`).
- GPT-Live pointing could click this app's own window (it once stopped Skydive) or another app / a desktop
  widget: clicks are hit-tested and must land on the app the user works in.

## 0.2.1.1 (2026-12-23)

### Fixed
- Skydive's Codex executor lost its computer-use tools ("当前会话未提供 node_repl 的 js 工具") when the
  workspace directory had been deleted: Codex cannot start `node_repl` in a missing working directory.
  The Skydive thread now falls back to the home directory; failed MCP servers are logged (`codex.mcp.failed`).

## 0.2.1.0 (2026-12-23)

### Added
- **Silent acting in Skydive.** When the app the user works in exposes an accessibility list (or the focus
  can take text), gpt-realtime picks the steps silently and the app performs them on the elements; GPT-Live
  no longer has to read out coordinates. Unnamed targets go to GPT-Live pointing, files / commands / multi-app
  work to Codex. Decided in code by `route()`; works even when Codex's executor did not warm up.
- Settings: routing mode (auto / always GPT-Live pointing / always Codex) and the silent-acting deployment
  (`gpt-realtime-2.1`, `gpt-realtime-2.1-mini`, a custom name, or off) with a connection test.
- `alc-input`: `axlist` / `axact` (S11's executor rules); `scripts/e2e-skydive-act.mjs`.

### Fixed
- A Skydive request is routed at the end of the user's turn (GPT-Live replying, or 1.5 s quiet), not at the
  first pause, so "再算一下 123×45，再减去 678" stays one request.
- `scripts/e2e-live.mjs` recreates its throwaway project when `/tmp` was cleaned.

## 0.2.0.4 (2026-12-23)

### Added
- S11 (`spikes/s11-scenarios/`): the app's routing rules and `gpt-realtime-2.1` silent acting on six kinds
  of real apps (Calculator, System Settings, Finder, a Safari page, TextEdit, this Electron app) plus seven
  routing requests, 5 rounds each with spoken and typed requests: 309/310. Control groups: GPT-Live speaking
  mark numbers or coordinates (S9 harness, 5 rounds) and Codex + terra + `@oai/sky` (5 rounds).
- `docs/MODEL-CHOICE.md`: S11 results, the decision (silent acting by gpt-realtime when the route allows it)
  and the nine executor rules found while testing; README routing section.

### Changed
- `route()`: the realtime tool is `act(steps)` (press / type / key); new signal `axEditable` lets a focused
  text field or document count as actionable.

## 0.2.0.3 (2026-12-22)

### Added
- Skydive settings: the executor model comes from the same Codex model list as the normal-mode model
  (default `gpt-6.1-terra`; if this Codex has no terra it falls back to the normal-mode model, then the
  Codex default), and the executor's reasoning effort is a setting (default low).
- `src/main/skydive/route.ts`: which path a Skydive request may take, decided in code from the mode,
  input, what is shared, the frontmost app's accessibility list, the setting and whether the app can
  click; gpt-realtime only picks among the allowed options, and its answer is checked. Not wired in yet.
- `docs/MODEL-CHOICE.md`: why each model is used, with S10b (synthetic keypad, Set-of-Marks and element
  names: 10/10) and S10c (real Calculator: gpt-realtime-2.1 names the keys silently; 11 presses done
  2.5 s after speech vs 9.2 s for GPT-Live speaking marks).

## 0.2.0.2 (2026-12-22)

### Changed
- The voice list holds only GPT-Live voices (30): `marin`, `cedar` and OpenAI's GPT-Live voice table.
  The eight older Realtime voices (alloy, ash, ballad, coral, echo, sage, shimmer, verse) are gone.
- `scripts/check-voices.mjs` now passes a voice only when it is heard: the 试听 session's received
  track is measured with a Web Audio analyser (audible for at least 0.5 s) and Live's transcript has
  words. Before, it only checked that Azure accepted the name. All 30 passed on 2026-12-22.

## 0.2.0.1 (2026-12-22)

### Fixed
- Collapsing the sidebar no longer squeezes the whole window into a narrow strip on the left: the
  main area kept a 0-wide grid column once the sidebar was hidden.
- The voice notes now say that GPT-Live-1.2 has two Mandarin voices (`tanyang`, `bailin`) that Azure
  does not accept yet, instead of saying there are none.

## 0.2.0.0 (2026-12-22)

### Added
- **The app: open one window, talk, share, and let Codex work.** `Azure Live for Codex.app` starts
  its own `codex app-server`, connects to Azure `gpt-live-1.2` over WebRTC when you press 开始通话,
  and hands anything that needs your files or a terminal to Codex.
  - **Media:** microphone (mute keeps a silent track so the session stays alive), camera, a single
    window or the whole desktop from the app's own picker, all on one video sender; stopping or a
    system-ended share sends no further frames.
  - **Codex task panel:** the request, each command/tool step, follow-up instructions, the final
    answer, and a cancel button. Approvals from Codex appear as a dialog (允许 / 拒绝), and Live tells
    you to confirm there.
  - **Settings:** Live deployment, voice-only fallback, voice, backend model and effort (Auto or any
    effort the model supports), read-only vs workspace-write, keyframes on delegation, working folder,
    new or resumed Codex thread.
  - **Typed tasks** go straight to Codex, or into the running task as a follow-up.
- **Verified end to end against real Azure and real Codex** in the packaged app
  (`docs/VERIFICATION.md`, `scripts/e2e-live.mjs`): the spoken request, the follow-up steered into the
  same task, a keyframe attached, a read-only answer spoken back in Chinese, no frames after sharing
  stops, graceful close, and only our own app-server child stopped on quit.
- **The window looks and works like the ChatGPT desktop app**: sidebar with 新任务, 设置, the working
  folder and 最近 (your Codex threads, shared with the ChatGPT desktop app; click to resume), a centred
  conversation with light-blue user bubbles and plain assistant text, Codex work shown inline as a
  collapsible “Codex 正在处理 · 14 秒” card, a blue voice orb that follows whoever is speaking, and a
  pill composer (+ for camera/window/desktop, Auto effort picker, mic, 打断, round voice/end button).
  Light and dark follow the system. The ChatGPT UI is not open source, so this is our own code.
- **Computer use, by voice.** Ask Live to open, click, type in or read a desktop app; the task goes to
  Codex, which drives the app with its own computer-use tools (`@oai/sky`, the service behind
  Skydive). Approvals offer 拒绝 / 允许一次 / 本次会话都允许; one session-wide answer covers the burst
  of confirmations a single action triggers (8 → 1 measured). A setting turns computer use off.
- **Skydive-style controls:** Control+Space brings the window forward and, when it is in front, starts
  or ends voice; pressing Esc twice stops Live's speech and cancels the background task.
- **Codex threads are named after what you said** (“Azure Live：看看这里的报错…”) instead of showing
  the prompt header in Recents.
- App icon.

- **Skydive mode, as in the Codex desktop app** — verified by voice on Calculator, 6.5–14.7 s per step: a Skydive entry at the bottom left,
  Control+Space to start and stop, a floating top-centre capsule (status, what Live just said, mic,
  stop, and approvals right there) that is kept out of the shared video, and a menu-bar icon.
  Starting Skydive turns voice on, shares the whole desktop and warms a dedicated, unlisted Codex
  thread with the computer-use tool loaded; spoken actions go to that thread with a one-line prompt.
  If another agent holds the desktop lease, the capsule says who, and nothing starts. Every spoken
  sentence goes to the executor (GPT-Live alone sometimes answered from the video instead). Executor
  model gpt-6.1-terra (faster and more accurate than gpt-6.3-astra here). Pausing on mouse movement
  is experimental and off by default. A diagnostics log is written to
  `~/Library/Logs/Azure Live for Codex/main.log` (no secrets).
- **Layout follows the Codex desktop app, with Azure Live's own identity**: threads grouped by project,
  新线程, the Azure brand mark, Azure-blue accent and the live deployment in the top bar — so it is
  not mistaken for the ChatGPT app.

### Fixed
- **Switching from a window to the whole desktop no longer leaves Live describing the old window.**
  Video goes through a fixed-size 1280×800 mixer, so the track Azure receives never changes size.
- **共享窗口 uses the macOS window picker**, which also finds windows that Stage Manager keeps off
  the current stage (the app's own list missed them).
- **Screen content is sent at 1280×800** instead of starting at 480×300.
- **A black shared picture is detected and reported**, and Live is told not to guess what it cannot
  see (it once invented a code from a black frame).
- **Permissions survive rebuilds:** the app is signed with a fixed local identity
  (`scripts/setup-signing.sh`) instead of an ad-hoc signature.
- Screen Recording: the app asks macOS (and opens the right System Settings page) instead of giving
  up early when the status reads “denied” before the first request.
- Share buttons no longer say “请先开始通话” in the moment between session creation and the data
  channel opening.
- **MCP tool confirmations from Codex are no longer refused on your behalf.** They show up in the
  approval dialog; flows that need a browser or another device are declined with a note.
- The DMG is built with `hdiutil create -srcfolder` (`scripts/make-dmg.sh`); Forge's DMG maker failed
  to detach its volume on this machine.
- The working-folder hint explains macOS folder permission for Documents, Downloads and Desktop,
  where Codex otherwise cannot read files.

## 0.1.0.0 (2026-12-22)

### Added
- **Project scaffold** on the same stack as the ChatGPT/Codex desktop app: Electron 45, Electron
  Forge with the Vite plugin, TypeScript, React.
- **Verified the two interfaces the app depends on before building it** (`docs/SPIKE-live-and-codex.md`):
  a real Azure `gpt-live-1.2` WebRTC session that reads a changing on-screen code from live video and
  delegates a spoken Chinese request; and a real `codex app-server` run on the Azure `gpt-6.3-astra`
  model with read-only sandbox, `turn/steer` and `turn/interrupt`.
- **Delegation bridge** (`src/main/bridge`): builds Codex tasks from the Live transcript, ignores
  duplicate and empty delegations, steers the running turn with follow-ups, reports progress and a
  speakable result within GPT-Live's 500-token append limit, drops events from stale sessions.
- **Codex app-server manager** and line-delimited JSON-RPC client with restart handling.
- **Environment discovery** for Finder launches: login-shell environment, the real `codex` binary,
  `~/.codex/config.toml` provider endpoint and key variable.
- 25 unit tests; CI with a VERSION/CHANGELOG check, typecheck, tests, packaging and a redaction scan.
