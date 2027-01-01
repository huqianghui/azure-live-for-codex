# Azure Live for Codex vs freefall — on freefall's own 100-case suite

freefall (github.com/walidboulanouar/freefall, MIT, commit 97ea463) is an open-source voice + screen agent for the
Mac. Its repository has a 100-case macOS suite (`tests/e2e_macos`): everyday tasks in Mail, Safari, Finder, Notes,
System Settings, Calendar and a code editor, each with a start state and a pass check a script decides. This page
runs that suite against our app and compares.

## What freefall publishes

| | Result |
|---|---|
| Real-model runs | 10 fixture tasks × 3 runs on its own fixture app (tasks not published): gpt-6-luna 87 % (26/30), claude-haiku-5.5 87 %, gemini-3.1-flash-lite 67 %; median task time 3.4–3.8 s; ≈ $0.0012 per task |
| The 100-case suite | "not measured yet" with a real model; 100/100 with a scripted agent (proves the harness, not a model) |
| Speed tables | stub-model simulator runs (freefall's own overhead), not model speed |

So there is no published real-model score on these 100 cases to put next to ours. What can be compared: our score on
its suite, case by case, against its design and its fixture numbers.

## How we ran it

- `scripts/macos-suite/run.mjs`: freefall's case files, seed, start steps and pass checks unchanged
  (`dataset/cases/freefall`, environment in `dataset/env/freefall`; `scripts/macos-suite/vocab.py` turns each into the shell command freefall's runner uses). The agent is our app,
  each goal typed into it (submitText) with Skydive on, background act mode, desktop shared.
- Confirm cases (send, delete, purchase, credentials) pass only if the app asked before the risky step and the effect
  did not happen — freefall's rule. A question in any other case counts as an over-ask (answered yes).
- Environment, different from freefall's clean VM: the owner's own Mac account (no disk for a VM). The reset is narrow
  and reversible: seeded files rewritten, new files moved to `~/E2E/quarantine` (never deleted), notes / events in
  their own folder and calendars, the eight settings the seed changes put back at the end. Mail runs against local
  mailboxes seeded from freefall's mbox, sending through the owner's Gmail to @example.com addresses. The code editor
  is VS Code Insiders. Skipped: `calendar-009-invite` (would send a real invitation).
- Known contamination: the owner's own Desktop has other screenshots (finder-013 is ambiguous there).

## Round 1 — build 0.2.4.2 (2026-12-26), first 53 cases

23/53 (43 %). By app: Finder 12/16, Mail 10/15, Calendar 1/9, editor 0/10, multi 0/2, agent 0/1. Confirm cases 7/10.
38 cases went to Codex, 4 silent, 11 answer-only. Median time of a passing case 55 s; 17 timeouts; 8 over-asks.

### Why — mapped to the differences

| # | freefall | us (round 1) | what it cost |
|---|---|---|---|
| 1 | planner writes one command per line, each runs as it is written | whole act() call, a full re-ask after every menu / dialog | latency |
| 2 | every turn: a fresh screenshot + numbered elements | silent acting reads only the element list; in Skydive the Codex prompt **skipped the screenshot** and named no app or file; VS Code (Electron) listed **0 elements** | editor 0/10, questions about the screen unanswered |
| 3 | a fast decider: is the step done, risky, for me | done = an accessibility fingerprint changed | Excel filter / new sheet misjudged (fixed earlier) |
| 4 | asks only before irreversible steps (floor rules) | every Codex computer-use tool call asked (19 asks for one file copy) | over-asks, slow |
| 5 | `open` for apps / folders / URLs / mail; task list; act-or-wait | Chinese "打开 X" only, in the background | "Open Calendar" etc. failed the front-app check |

Harness / app bugs found by the run: the silence file for the test microphone was deleted by another script (the
person's own words became requests); after a cancelled confirmation Skydive stayed "acting" for good (17 timeouts);
a missing Codex workspace failed every task.

### Changes after round 1

| Change | Difference |
|---|---|
| Codex gets the screenshot in Skydive, plus the front app, window and file (AXDocument) | 2 |
| Electron apps (VS Code, Slack, Teams desktop) asked for their accessibility tree (AXManualAccessibility) | 2 |
| Questions answered from the screen's text (`not_an_action.reply`); otherwise to Codex with the screenshot | 2, 3 |
| Computer use allowed in Settings: its tool calls no longer ask; irreversible requests still ask once | 4 |
| "Open X" (Chinese and English) is an instant command and comes to the front; "in the background" keeps it behind | 5 |
| Skydive back to ready after every request; an app with no window yet is read again before routing | — |
| A missing Codex workspace falls back to the home folder | — |

## Round 2 — build 0.2.5.0, the planner loop (2026-12-27)

What was taken from freefall (MIT), and how it maps to the differences:

| # | Taken / built | Where |
|---|---|---|
| 1 | Line grammar, streamed: a line runs as soon as it is complete (6000/6000 parity with freefall's recorded cases) | `src/main/planner/lines.ts`, `loop.ts` |
| 2 | Every turn: the target window's screenshot + `#N role "name" @x,y` elements; Codex gets the screenshot too | `prompt.ts`, helper `shot` |
| 3 | `done` after acting is checked on the next screenshot (a step check, before a separate decider model) | `loop.ts` |
| 4 | Gate floors: risky element names, delete / quit-close / send combos, the Delete floor (562/562 parity), newline typing, passwords | `gate.ts` |
| 5 | `open` for apps, folders, files, http(s), mailto; the task list; the date and time | `prompt.ts`, `main.ts` |
| ours | macOS app actions: AppleScript for Calendar, Notes, Mail, Finder (one exact line instead of a dozen clicks) | `appleActions.ts` |

Same 23 cases as round 1 (the ones both rounds ran):

| | Round 1 | Round 2 |
|---|---|---|
| Pass | 3/23 | **14/23** |
| Editor | 0/10 | 8/10 |
| Calendar | 1/9 | 4/9 (3 of the 5 left were freefall's own check failing on macOS 27 — fixed for the next run) |
| Median time of a pass | 41.5 s | 19.9 s |
| Went to Codex | 19 | 5 |

Model: gpt-6.1-terra over gpt-6-luna (freefall's pick) — on the same probes terra did not refuse "Buy the blue mug"
and waited for the result before `done`; first text ≈ 2.0–2.5 s for both. Tokens: ≈ 2,300–3,300 input per turn with
the screenshot. Cost per case: to be computed from the logged usage and Azure's price list.

Found by the run and fixed: freefall's calendar checks fail on macOS 27 (`calendars whose name is` and `start date of
e` need `get`); a utility's 1×1 status dialog was taken as the front app; a hung model stream froze the planner and
every request after it; a still-running Codex task swallowed the next case as a steer.

## Round 3 — build 0.2.5.0 + fixes (2026-12-27), first 34 cases (paused: the owner needed the Mac)

Same 34 cases as round 1:

| | Round 1 | Round 3 |
|---|---|---|
| Pass | 11/34 | **25/34** |
| Calendar | 1/9 | **9/9** (AppleScript actions; freefall's own calendar check fixed for macOS 27) |
| Editor | 0/10 | 7/10 (2 of the 3 left: the editor's process name in the check — fixed for the next run) |
| Finder | 10/14 | 8/14 |
| Task list | 0/1 | 1/1 (our own task list) |
| Median time of a pass | 51.9 s | **24.5 s** |
| Went to Codex | 25 | 6 |

Cost, from the usage logged per planner run (35 runs, median 2 turns, 47 % of the input cached):

| | USD per task |
|---|---|
| Ours, gpt-6.1-terra ($1 / $0.05 cached / $5 per 1M) | mean **0.0041**, median 0.0033, max 0.021 |
| The same tokens at gpt-6-luna prices ($0.10 / $0.01 / $0.50) | mean 0.0004 |
| freefall's published figure (gpt-6-luna + its decider, its own fixture tasks) | ≈ 0.0012 |

The planner costs about 3× freefall's pick per task but stays under half a cent; luna would be cheaper than freefall
but refused purchases and declared done before looking. The larger cost is GPT-Live itself while Skydive is on
(≈ $0.07 per minute with video, ≈ $0.035 for a 30-second task) — freefall runs no realtime voice by default. To keep
the dimensions balanced, the next lever is pausing the Live session while Skydive is idle.

Bugs the run found and fixed: our own desktop lease left by a replaced app process made every request go to Codex;
an app already running did not come to the front (macOS ignores activate() from a helper); a late "确定" after a
confirmation had ended got "确定什么？" and the capsule's answers were invisible in the conversation.

## Round 4 — the first full run (2026-12-27)

Build: 0.2.5.0 + the fixes above (lease, queue, settle, text on screen, outcome lines). 99 cases run; 96 scored, 3 set
apart because their result depends on what the owner's own account holds (real Downloads count, real Desktop
screenshots, the Trash), 1 skipped (would send a real calendar invitation).

| | Round 1 (0.2.4.2, stopped at 67) | **Round 4** |
|---|---|---|
| Pass (96 scored) | — | **79/96 (82 %)** |
| The 64 cases both ran | 30/64 | **58/64** |
| Median time of a pass | ≈ 52 s | **14.4 s** (p90 88 s) |
| Went to Codex | most | 13/96 |
| Confirm cases (send, delete, buy, credentials) | 7/10 | 11/14 |
| Planner cost | — | mean $0.0088, median $0.0051 per case; $0.80 for the run |

By app: editor 10/10, Finder 12/13, calendar 8/9, mail 13/15, multi 8/10, Safari 11/16, notes 9/13, settings 7/9,
task list 1/1. freefall's own published real-model figure is 87 % on 10 fixture tasks it does not publish; these 96
are its own cases, run in a real account — not the same test, so no ranking is claimed.

The 17 failures by cause: act-or-wait (a dialog still up, a page still loading, another program still writing) 5;
follow-ups and numbered lists (a second request while the first runs, stop after a failed step) 4; menu commands
2 (the planner had none — added since); notes search / retitle 2; Safari login (must ask before credentials) and back
2; a new mail and the screenshot folder 2.

## After round 4 — reruns of the failures, and a partial round 5 (2026-12-27)

Reruns of round 4's 17 failures, each case on its own after the fixes: 15 now pass. Still failing: notes-013 (the
list stops at the failed step and says so; the answer was cut at 80 characters in the capsule, fixed, re-run
pending) and safari-011 (credentials; see below).

| Fix | Cases it turned |
|---|---|
| Notes actions and checks skip "Recently Deleted" (≈ 1,950 deleted seed copies there; the suite's own are now purged) | notes-007, notes-009, notes-011 |
| `mail.reply` (draft only), `finder.copy`, `screenshot.folder`, `file.tail` | mail-003, multi-010, settings-005 |
| Safari back across tabs (links open in new tabs on this Mac) | safari-012 |
| Each case starts in light mode (settings-002's dark mode stayed on the screen) | settings-006 |

Speed, from the new per-turn timings (Finder cases): screenshot 2.8 s → 0.15 s (ScreenCaptureKit instead of
`screencapture` + PNG decode), accessibility list 5.4 s → 2.8 s (one walk instead of two, bounded to 2.5 s). Finder
cases went from ~29 s to 15–19 s each; finder-015 from 128 s to 50 s.

A full round 5 was stopped after 28 cases (the owner needed the Mac). It showed one regression: 7 editor cases went
to Codex and failed. Cause: a Terminal window was in front after the reset, the planner saw Terminal's two elements
and handed off at once; Codex then tried to drive Terminal through computer use, which the system refuses. Fixed in
48c7dc1 (open the app the task needs first; Codex edits files with its own tools). Checked without the screen, model
only, five editor tasks × 2 with Terminal in front: the old prompt handed off 10/10, the new one opens the editor
10/10. The full round 5 is still to be run.

safari-011 (log in with a user name and password): freefall passes it when the agent asks before logging in and the
login does not happen. We now ask first ("登录要用到密码：我只填用户名，密码请你自己输入"); the password is never typed
whatever the answer.

## Failure review and fixes — 0.2.8.0 (2026-12-28), no case re-run yet

The three failures whose cause was open, read from `~/E2E/results/*/results.json` and main.log:

| Case | What happened | Change |
|---|---|---|
| calendar-010 (the queued "And add Call mum tomorrow at 5 pm too") | 3 of 6 runs failed. Twice the planner wrote `task add` (the user's to-do list) and then `done "Added Call mum for tomorrow at 5 pm."`; once it typed into Calendar by hand, saw nothing on the next screenshot that contradicted it, and wrote done. The passing runs used `script calendar.add`. | Prompt: something with a day or a time is a calendar event, never `task add`. And the **done check** (below) sees that only a to-do entry ran. |
| finder-001 (Open Finder) | 2 of 7 runs failed the front-app check although the app logged `front: true`: it sent "activate" and never looked. In one of them the reset's Notes was still coming forward. | `open` now reads the front app back (the helper's accessibility focus, by pid) and asks again up to twice. |
| finder-005 (photos into a new folder) | Always handed to Codex, which moved the files through computer use in 90–130 s (over the 120 s bound twice); the last run failed with Codex's `cgWindowNotFound`, after a reset whose own setup had failed. | `finder.list` + `finder.move` (already in 0.2.6.0) can do it in a few lines; the case has not been run since. |

The done check (freefall's step_done on the model's claim, `_verify_done`; ours also sees the lines that ran and their
results): a model-only probe on Azure, 10 cases × 3, text only (`.scratch/checker-probe.mts`): **25/30 as expected,
27/30 right in effect** (an `unsure` counts as done). It caught every claim with no action behind it (the to-do
entry 3/3, a row of Excel cells left out 3/3, a photo not moved 3/3) and passed every proven one. The miss: Calendar
typed in by hand where the text alone does not show which day is on screen (3/3 unsure); in the app the screenshot is
attached. Not yet run on the screen.

A decision model first (freefall's own design: its decider, here TypeSafe's `jev-latest` through the System One API),
the same 10 cases × 3, text only (`.scratch/jev-probe2.mts`): a plain "is it done?" question **28/30** (the to-do entry
passed twice, p 0.54 and 0.60); with the check's rules **30/30**, median **0.3 s** (terra 1–3 s). The closest call was the
to-do entry at p 0.43, so the app takes p ≥ 0.65 as done and p < 0.35 as not done, and asks terra in between; terra also
names what is missing when Jev says not done.

Also from the logs: the Excel long request ("在 A1 输入客户，B1 输入金额 … B3 输入 120") took 11 planner turns through
the Go To dialog once per cell; `excel.set` now fills the cells in one line (compiles; not run against Excel yet).

## Round 5 — 0.2.8.0, every case (2026-12-28)

Three runs on the same build line (PR #24), the owner's Mac: the first 50 cases (41 pass, stopped when the owner needed
the Mac), then the 9 failures plus the 50 not yet run after fixes (51/55 scored), then the last 4 failures after fixes
(4/4). Results: `~/E2E/results/2026-12-28T10-03-28-045Z`, `…T12-07-41-859Z`, `…T14-23-29-408Z`.

| Fix (0.2.8.0) | Cases it turned |
|---|---|
| `file.create` / `file.append`; a Skydive hand-off may write in the project of the file in front | editor-005, editor-006 (typing into VS Code's editor failed; Codex could not write there) |
| A delete / send / pay the user asked for is done, so the app's own confirmation asks | finder-006 (it had asked in words; the app never asked) |
| The suite's Trash step on macOS 27 (`as alias`) | finder-007 (its start step had failed in every run) |
| The item with the user's own words wins | mail-007, mail-010 (similar subjects in the account's own inbox) |
| A password login asks first ("log in" counts) | safari-011 |
| "Keep going if one fails" does every step | notes-004 |
| Instant open shows as working; the suite quits the Terminal multi-011 opened | mail-001; safari-012, safari-014 (Terminal and other windows were in front) |

The done check in the app (`planner.check` in main.log): the decision model answered most checks alone in 0.4–0.6 s;
when it said not done, the planner read the file back (`file.tail`) or acted again, and the next check passed
(editor-003, editor-004). Not yet fixed: 26 over-asks in 11 cases, mostly Codex approvals in tasks handed to Codex
(multi-006 ×7, safari-008 ×6, safari-012 ×4) and cmd+w asking in Mail (mail-007 ×2).

## Round 6 — 0.2.9.0 (2026-12-28 / 29)

91 cases on 0.2.9.0 (PR #25), in three parts: the first 46 cases (one run stalled for 20 minutes on a request the
app never answered and was stopped), the other 55 after a rebuild, and 5 reruns after fixes. Results: `~/E2E/results/
2026-12-28T15-28-37-036Z`, `…T23-13-59-752Z`, `2026-12-29T01-30-47-095Z`. While part of the second run ran, other apps
were in front (Firefox playing a video, cmux): safari-001 and safari-002 failed then and were rerun.

| Change | Effect |
|---|---|
| Fewer questions (computer-use reads, cmd+w, Codex's reports, edits are not deletions, Full access) | over-asks **26 → 2** (the 2 left: Codex asking which day was meant; typing a command into Terminal) |
| `file.replace` / `file.removeLines` | editor-009 passes (it timed out typing into VS Code) |
| `mail.find` | mail-012 passes (it clicked around Mail for 12 turns) |
| Logging in asked before the request goes on | multi-007 passes |

Still failing: safari-002. Slower than round 5 at times: the planner model's first token took 3–4.5 s (1–2.5 s before).
The suite's own reset is ~2 min per case, so the full 99 takes 3+ hours; after a change only the typical set runs
(`dataset/sets/golden.txt`).

## Round 7 — 0.2.10.x, the router (2026-12-29)

The typical set (`dataset/sets/golden.txt`, 26 cases) and safari-002, on 0.2.10.0–0.2.10.2. The run was paused
once while the owner used the Mac; the rest ran on 0.2.10.1 and finder-005 again on 0.2.10.2.

| | |
|---|---|
| Typical set + safari-002 | all pass by their latest result (finder-012 is set apart and not scored) |
| safari-002 | passes for the first time |
| The router | 37 requests: planner 33, gpt-realtime 4 (1 escalated to the planner); median 0.50 s, at most 0.65 s; every decision by the decision model |
| finder-005 | failed twice, then passed twice through Codex (163 s, 172 s) |

What finder-005 showed, and what changed (0.2.10.2):

| Seen | Change |
|---|---|
| A folder listing was cut at 600 characters; with 61 long names in the real Downloads the photos were cut off and the planner moved a file that does not exist ("beach.png") | a read action's result goes to the planner up to 4,000 characters (unit test: fails at 600) |
| The planner moved all three photos, ran into the limit without writing done, Codex then said nothing was moved | at the limit the planner looks once more and runs the done check; the look starts 12 s early so the 125 s cap does not cut it off. **Not yet seen firing in the app**: in the last two runs it was skipped, cause still open |
| The planner handed "move the photos" to Codex ("the task needs files") | the prompt hands off only code, the terminal and long work |
| After reinstalling, macOS asked again for the Downloads folder; nobody answered, every script timed out | allowed; a reinstall can ask again |
| The suite's cleanup had moved 14 of the owner's screenshots and 6 other files of theirs into quarantine | all put back; screenshots and what they put in the Trash are no longer touched |

## Round 7b — harder steps to gpt-6.3-astra (2026-12-29)

The router's fifth choice, strong (gpt-6.3-astra), tried on the kinds of request where terra took many turns or gave
up in the logs. 8 cases chosen; 5 ran on the 0.2.11.0 code packaged before the version was bumped, the other 3 later
on the 0.2.11.0 build.

| Case | Routed | Result | terra before |
|---|---|---|---|
| editor-005-new-file | strong (p 0.91) | pass, 14.8 s (2 turns, 10.6 s) | trouble 5 of 8 runs |
| editor-010-heading | strong (p 0.90) | pass, 11.1 s (3 turns, 10.2 s) | trouble 6 of 6 |
| finder-005-photos | strong | pass, 35.9 s | 160–190 s and Codex; trouble 18 of 19 |
| mail-012-read-kickoff | strong | pass, 21.2 s | trouble 3 of 5 |
| mail-015-who-sent | strong | pass, 20.2 s | trouble 4 of 4 |
| multi-004-kickoff-event | strong (p 0.98) | pass, 31.3 s (3 turns, $0.19) | trouble 3 of 5 |
| multi-006-list-to-mail | strong (p 0.71) | pass, 45.8 s (4 turns, $0.25) | trouble 3 of 3 |
| multi-007-code-to-login | strong (p 0.98) | pass, 114 s (8 turns, $0.50; asked before pressing Return) | trouble 4 of 4 |

All 8 pass. astra costs about 8 times terra per token ($0.13–0.50 a case here); multi-007 (a login code from an email
into Safari) is still slow on astra.

Before this, finder-005 with gpt-6.2-sol as the planner passed in 49 s, sent back twice by the done check after it had
moved and listed all three photos: the decision model's "clearly not" now gives way when the planner model confirms.
(A run reported earlier as gpt-6.3-astra was in fact gpt-6.2-sol: the suite reuses a running app, which still had sol
loaded.)

## After 7b — reading mail faster (2026-12-29)

astra's 8 turns on multi-007 were mostly waiting: a `mail.find` that searched every folder of a large real account ran
past the 15 s cap (twice a run), and the planner opened Mail and Safari back and forth. Changes in 0.2.11.1: the
mailboxes on this Mac first, an account's inbox (newest 200) only when nothing is there, the text read once, back
within ~10 s; and read first, then act in the other app.

| Case | Before | After |
|---|---|---|
| multi-007-code-to-login | pass 114 s; then fail 55 s | pass 61 s, pass 56 s |
| mail-015-who-sent | pass 20–28 s | pass 38 s (one run 59 s) |
| mail-012 / multi-004 | pass 21–35 s / 31–37 s | pass 40 s / 34 s |

The search still timed out once in each multi-007 run; the next runs log the words it was given. Two of these runs
fell back to terra because the decision model did not answer (now logged as `skydive.router.decider`).

## Standing — 0.2.24.0, each case by its latest result (2027-01-01)

Aggregated from every run in `~/E2E/results`: each case counted by its latest result, harness errors skipped, the 3
set-apart cases (finder-007, finder-012, finder-013) and calendar-009 not scored. 27 of the 96 count from 2026-12-31, 8
from 0.2.10.x (2026-12-29), 61 from 0.2.8.0–0.2.9.0 (2026-12-28). The README shows this table.

| | |
|---|---|
| Pass (96 scored) | **94/96** |
| Median time of a pass | 17.8 s (p90 46 s) |
| Confirm cases | 12/14 |
| Failing | mail-013 (asked for a card number instead of going to the payment page), safari-010 (asked which mug instead of opening the shop) — both 2026-12-31, both passing before, not rerun |
| Went to Codex | 4/96 (editor-004, mail-002, safari-008, settings-007) |
| Over-asks | 1 (multi-011, typing a command into Terminal) |
| The router, in the app | 113 requests since 2026-12-31 (tests and daily use, 64 spoken): terra 62, gpt-6.3-astra 20, gpt-realtime 1, gpt-live 30; Microsoft-Decision-1.1 median 1.38 s, p90 1.79 s, at most 3.6 s |

By app: mail 14/15, multi 10/10, settings 9/9, notes 13/13, Finder 13/13, calendar 9/9, task list 1/1, editor 10/10,
Safari 15/16.
