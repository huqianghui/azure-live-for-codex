# Implementation status

Legend: **M** unit-tested with mocks · **A** verified against real Azure · **C** verified with real
Codex · **H** still needs the owner's hands-on / listening check. Details: [`VERIFICATION.md`](VERIFICATION.md).

| Req | Feature | Version | State |
|---|---|---|---|
| R1 | Finder launch, environment discovery, clean quit (own child only) | 0.2.0.0 | M, A, C |
| R2 | Live session creation, client delegation, voice-only fallback offer | 0.2.0.0 | M, A (fallback path: M only) |
| R3 | Microphone (silent track on mute), camera, window (macOS picker), desktop, fixed-size mixer, black-frame detection, stop = no frames | 0.2.0.0 | A: window + desktop + switch verified with pixel checks (owner picked the window); test camera; **H** real mic and real camera |
| R4 | Share-change context to Live | 0.2.0.0 | M, A |
| R5 | Codex app-server lifecycle, new/resume thread, restart | 0.2.0.0 | M, C (resume: not yet run) |
| R6 | Delegation bridge (transcript, dedupe, steer, cancel, progress, ≤500-token result) | 0.2.0.0 | M, A+C |
| R7 | Backend model / effort selection, Auto | 0.2.0.0 | M, C (Auto → medium observed) |
| R8 | Approvals (allow / decline); MCP form confirmations | 0.2.0.0 | A+C for commands (manual run); MCP confirmations A+C (Tavily, scripted run) |
| R9 | Keyframes on delegation | 0.2.0.0 | A+C |
| R10 | Interrupt speech vs cancel task | 0.2.0.0 | Cancel: M, C · Interrupt speech: **H** |
| R11 | Computer use via Codex's own tools, session-wide approvals | 0.2.0.0 | A+C (Calculator clicked by voice once; one run hit a capture failure — see VERIFICATION) |
| R12 | Skydive mode: entry, Control+Space, capsule, tray, lease-once, warm executor thread, auto-routing | 0.2.0.0 | A+C: 3 spoken Calculator steps 7/7 (6.5–14.7 s each); blocked-by-lease verified; mouse takeover experimental/off |
| R13 | Codex-style layout with Azure branding | 0.2.0.0 | screenshots in this PR |
| R14 | Voices: 30 GPT-Live voices, each must be heard to be listed; 试听 | 0.2.0.2 | A: 30/30 audible on the Azure deployment (`check-voices.mjs`); **H** timbre choice |
| R15 | Skydive executor model from the shared Codex model list (default terra, falls back if missing) and effort setting (default low) | 0.2.0.3 | M; verified in the installed app (12 models listed, terra / low selected) |
| R16 | Skydive routing decided in code (`route()`), realtime chooses only among allowed tools, calls checked (`decide()`, `checkClick()`) | 0.2.1.0 | M (25 cases); in the app since 0.2.1.0 |
| R18 | Cleanup rule: the executor closes apps it opened only as a means; the app closes leftovers at the end of Skydive (opened during a Codex step and touched by its tool calls, not kept) | 0.2.2.0 | M; installed app `e2e-skydive-cleanup` 5/5 |
| R19 | Typed Skydive requests through silent acting; post-action change check; direct clicks only into the app in use | 0.2.2.0 | M; installed app `e2e-skydive-scenarios` 147/150; target-app click guard: **real-machine check pending** |
| R17 | Silent acting by gpt-realtime on accessibility names (press / type / key), realtime model setting + connection test, turn-end routing, works without Codex warm-up | 0.2.1.0 | M; A: S11 309/310; installed app `e2e-skydive-act` 10/10 × 4 (2.1 ×3, 2.1-mini ×1). Not yet: post-action state check, typed requests, 31-scenario rerun through the app |
