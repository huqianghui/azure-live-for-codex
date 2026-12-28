# Implementation status

Legend: **M** unit-tested with mocks · **A** verified against real Azure · **C** verified with real
Codex · **H** still needs the owner's hands-on / listening check. Details: [`VERIFICATION.md`](VERIFICATION.md).

| Req | Feature | Version | State |
|---|---|---|---|
| R1 | Finder launch, environment discovery, clean quit (own child only) | 0.2.0.0 | M, A, C |
| R2 | Live session creation, client delegation, voice-only fallback offer | 0.2.0.0 | M, A (fallback path: M only) · 0.2.7.2–0.2.7.3 double-click start, hang up while connecting (one click ends it, a late session is dropped as superseded): installed app 2026-12-28, 8 calls, no client errors · 0.2.7.4 mute button red only when the user muted: owner's check, 7 calls, no client errors |
| R3 | Microphone (silent track on mute), camera, window (macOS picker), desktop, fixed-size mixer, black-frame detection, stop = no frames | 0.2.0.0 | A: window + desktop + switch verified with pixel checks (owner picked the window); test camera; **H** real mic and real camera |
| R4 | Share-change context to Live | 0.2.0.0 | M, A |
| R5 | Codex app-server lifecycle, new/resume thread, restart | 0.2.0.0 | M, C (resume: not yet run) |
| R6 | Delegation bridge (transcript, dedupe, steer, cancel, progress, ≤500-token result) | 0.2.0.0 | M, A+C · 0.2.7.1 request = only words GPT-Live has not answered: M, A+C (installed app 2026-12-28: "What's today's weather" answered by Live, then "I'm in Shanghai" delegated alone with the question in context; Codex answered the weather) |
| R7 | Backend model / effort selection, Auto | 0.2.0.0 | M, C (Auto → medium observed) |
| R8 | Approvals (allow / decline); MCP form confirmations | 0.2.0.0 | A+C for commands (manual run); MCP confirmations A+C (Tavily, scripted run) |
| R9 | Keyframes on delegation | 0.2.0.0 | A+C |
| R10 | Interrupt speech vs cancel task | 0.2.0.0 | Cancel: M, C · Interrupt speech: **H** (0.2.7.1: a second interrupt within 1.2 s no longer mutes for good — owner's check in the installed app, 2026-12-28) |
| R11 | Computer use via Codex's own tools, session-wide approvals | 0.2.0.0 | A+C (Calculator clicked by voice once; one run hit a capture failure — see VERIFICATION) |
| R12 | Skydive mode: entry, Control+Space, capsule, tray, lease-once, warm executor thread, auto-routing | 0.2.0.0 | A+C: 3 spoken Calculator steps 7/7 (6.5–14.7 s each); blocked-by-lease verified; mouse takeover experimental/off |
| R13 | Codex-style layout with Azure branding | 0.2.0.0 | screenshots in this PR |
| R14 | Voices: 30 GPT-Live voices, each must be heard to be listed; 试听 | 0.2.0.2 | A: 30/30 audible on the Azure deployment (`check-voices.mjs`); **H** timbre choice |
| R15 | Skydive executor model from the shared Codex model list (default terra, falls back if missing) and effort setting (default low) | 0.2.0.3 | M; verified in the installed app (12 models listed, terra / low selected) |
| R16 | Skydive routing decided in code (`route()`), realtime chooses only among allowed tools, calls checked (`decide()`, `checkClick()`) | 0.2.1.0 | M (25 cases); in the app since 0.2.1.0 |
| R18 | Cleanup rule: the executor closes apps it opened only as a means; the app closes leftovers at the end of Skydive (opened during a Codex step and touched by its tool calls, not kept) | 0.2.2.0 | M; installed app `e2e-skydive-cleanup` 5/5 |
| R19 | Typed Skydive requests through silent acting; post-action change check; direct clicks only into the app in use | 0.2.2.0 | M; installed app `e2e-skydive-scenarios` 147/150; target-app click guard: **real-machine check pending** |
| R17 | Silent acting by gpt-realtime on accessibility names (press / type / key), realtime model setting + connection test, turn-end routing, works without Codex warm-up | 0.2.1.0 | M; A: S11 309/310; installed app `e2e-skydive-act` 10/10 × 4 (2.1 ×3, 2.1-mini ×1). Not yet: post-action state check, typed requests, 31-scenario rerun through the app |
| R20 | Act modes: background (default), drive, dry run, guide; route() narrows by mode; Codex held in dry run / guide | 0.2.3.0 | M; installed app + test app `e2e-skydive-modes` (A) |
| R21 | Confirmation for steps / requests that cannot be undone (capsule 执行 / 取消, spoken 确认 / 取消, 30 s → cancelled) | 0.2.3.0 | M; A (test app: 发送 confirmed, 删除 cancelled); **H** look of the bar |
| R22 | Password safety: password fields marked and never typed into; password requests refused before routing; typed text not logged | 0.2.3.0 | M; helper + A (test app) |
| R23 | Pre-press re-check of each element, list-of-another-app refusal, replace typing, return submits single-line fields | 0.2.3.0 | M; helper (test app) + A |
| R24 | Esc twice stops steps, confirmation, speech, Codex task; drive mode stops on user input | 0.2.3.0 | M; A: real Esc ×2 in the installed app (test app in front); drive takeover (test app) 17/17 ×2 |
| R25 | Instant commands (no model) incl. opening apps by Chinese name, background open keeps the app as target | 0.2.3.0 | M; helper (test app) + A (打开 / 往下滚) |
| R26 | Guide overlay (click-through, numbered marks) | 0.2.3.0 | M; A (marks in the overlay DOM); **H** look |
| R27 | Per-app notes; password manager windows masked in desktop frames and keyframes; "what goes to Azure"; `skydive.timing` + report | 0.2.3.0 | Notes: M only · Masks: M + A (pixel of the outgoing frame) · Timing: report run on real logs |
| R28 | Windows past the display edge moved back inside (`skydive.window.fit`) | 0.2.4.2 | helper `e2e-window-fit` 5/5 (Excel, background); **H** with Stage Manager on the owner's display |
| R29 | Typing under a Chinese input method (ASCII layout while typing, restored after); Office text boxes by real keys; Excel `goto`; pop-up `choose` | 0.2.4.2 | M (route); helper + A: Excel new workbook 7/7 typed requests (cells, SUM, AVERAGE, sort, filter, new sheet), no Codex; PowerPoint / Outlook: rerun pending |
| R30 | Capsule never wider than its window, height follows content, buttons never cut off, long text clamps to two lines (click to expand) | 0.2.4.2 | headless layout check 8/8; installed app height follow 76 → 338 → 76; **H** look; main-window approval dialog: not yet looked at |
| R31 | Planner loop (screenshot + numbered elements, streamed lines, gate, verify, handoff), freefall grammar + gate parity, macOS app actions, task list | 0.2.5.0 | M (planner-lines 6000/6000, gate 562/562, loop + actions unit tests); A+C: freefall suite 14/23 on the cases of round 1 (was 3/23); round 4 (full) 79/96; round 5 pending; **H** day-to-day use |
| R32 | App actions mail.reply / finder.copy / finder.list / screenshot.folder / notes.find / notes.read / file.tail; Notes skip Recently Deleted; ScreenCaptureKit screenshots; one list walk with a 2.5 s budget | 0.2.6.0 | M (action script tests); A+C: freefall-suite reruns (mail-003, notes-007/009/011, multi-010, settings-005, safari-012 now pass); per-turn shot 2.8 → 0.15 s, list 5.4 → 2.8 s measured on the Finder cases |
| R33 | App language (System / 中文 / English): interface, capsule, conversation, errors, tray, voice preview, English Live prompt; English confirm / instant commands / "click x, y"; `--alc-lang` | 0.2.7.0 | M (i18n, gate, instant, directClick tests); A: English session prompt spoke English 16/16; app run in English, live switch zh ↔ en checked over CDP; **H** an English voice session end to end |
| R34 | Done check: a second model call on the planner's done (task, lines run with results, claim, texts, fresh screenshot); not done → back to the planner with what is missing, at most twice | 0.2.8.0 | M (loop tests); A model-only probe 25/30 (27/30 in effect); decision model first (Jev, TypeSafe): M, probe 30/30 (text only), median 0.3 s; Settings section and connection test: M, not opened in the app yet; in the app, round 5 (2026-12-28): A+C, 96/96 scored cases, the decision model answering most checks in 0.4–0.6 s |
| R35 | `excel.set` script action; "add X at a time" is a calendar event, not a to-do item; `open` checks the app is in front (asks again up to twice) | 0.2.8.0 | M; excel.set compiles (osacompile), not run against Excel (no Excel case in the suite); calendar rule and front check: round 5 in the app, calendar-010 and finder-001 pass; file.create / file.append: editor-005 / editor-006 pass |
