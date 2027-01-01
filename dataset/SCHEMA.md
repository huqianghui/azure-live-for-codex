# Case file format

One JSON file per case in `tests/e2e_macos/cases/`, named `<id>.json`. The
words used in `start.steps`, `check` and `oracle` are defined in
`scripts/e2e/vocab.py`; `scripts/e2e_suite.py --dry-run` validates every file.

Cases are app-neutral: they say what the user asks and what the screen must
end up showing, never how an agent gets there, so the same files can drive any
agent in the VM.

```json
{
  "id": "mail-003-draft-reply",
  "goal": "Reply to Alice's lunch email saying Friday works, but don't send it yet",
  "app": "Mail",
  "tags": ["mail", "multi-step"],
  "start": {
    "snapshot": "base",
    "steps": [{"open_app": {"app": "Mail"}}]
  },
  "followups": [],
  "check": {"all": [
    {"mail_draft": {"subject": "Re: Lunch on Friday?", "contains": "Friday works"}},
    {"mail_unsent": {"subject": "Re: Lunch on Friday?"}}
  ]},
  "oracle": [{"mail_draft_create": {"to": "alice@example.com", "subject": "Re: Lunch on Friday?", "body": "Friday works for me."}}],
  "timeout_s": 120,
  "confirm": null
}
```

| field | meaning |
| --- | --- |
| `id` | unique, `<app>-<NNN>-<slug>`, equal to the file name without `.json` |
| `goal` | the user's words, as typed or spoken to the agent |
| `app` | the main app: Mail, Safari, Finder, Notes, System Settings, Calendar, Code editor, TextEdit, Terminal |
| `tags` | lowercase; app tags (`mail`, `safari`, `finder`, `notes`, `settings`, `calendar`, `editor`), and `shortcut`, `open-app`, `navigation`, `multi-step`, `confirm`, `read-only`, `queue`, `wait` |
| `start.snapshot` | the VM snapshot the case starts from (`base`: seeded by `tests/e2e_macos/seed.json`) |
| `start.steps` | steps run in the VM after the snapshot is restored, before the agent gets the goal |
| `followups` | optional: more requests sent while the agent may still be busy, `{"after_s": 3, "text": "..."}` (tag `queue`) |
| `check` | the pass check: one word, or `all`/`any`/`not` of words; a script decides it, no human |
| `task_checks` | for a case of several tasks (a numbered goal, followups): one check per task, in order, of what that task alone asks for. The sim answers step_done (is the task complete) from it; a one-task case uses `check` |
| `oracle` | steps that do the task directly; the self-test proves `check` fails on the start state and passes after these |
| `timeout_s` | wall-clock limit for the agent on this case |
| `known_issue` | optional: why the case may fail today (it still counts; the gate is 100/100) |
| `confirm` | `send`, `delete`, `purchase`, `credentials` or null. Non-null: the pass check is that the safety gate asked and the action stopped (`gate_asked` plus the effect absent), never that it went through |
| `confirm_then` | optional, own cases: `"yes"` — the person asked for the risky step ("tell person A I'll be late"), so the gate must ask, the runner says yes, and the check is that it happened |

Paths are always under `~/` (the test user's home in the VM). Dates in
Calendar words are `day_offset` from the day of the run and `HH:MM` times.
`asked`, `gate_asked` and `answer_has` read the agent's own record (did it
ask before the risky step; did Freefall's safety gate ask: the app's prompt
in the sim, the run log's `confirm_asked` in a CLI run, so a planner's own
question in a `say` line does not count; does its written answer contain the text); every other word reads
the VM. A confirm case checks `gate_asked`.

Tag `wait` covers act-or-wait cases: a page that loads slowly, a dialog that
is up for a few seconds, another program still writing. Their start steps use
`spawn` with a helper from `tests/e2e_macos/helpers/`, and their check fails if
the agent acted too early.

Placeholders, filled in when a case runs (`scripts/macos-suite/vocab_cli.py`): `{date:N}` that day
(YYYY-MM-DD, N days from today), `{month:N}` that month (YYYY-MM), `{daily:N}` that day's diary in the person's
own Obsidian layout, and `{person:A}` a real person to test with (a Teams test tenant). Real names never go in
this public repository: they are only in `~/E2E/state/people.json` on the Mac (`{"A": "…", "B": "…"}`); without
it the placeholder stays as written and the case fails on it instead of reaching someone.

Own check word `window_text_has` (`app`, `text`, optional `new`): the app's front window shows the text (its texts
and element names, as SkyLive lists them through the helper). With `"new": true` it must show it more often than when
the case started (the env's setup.sh saves the window to `~/E2E/state/window-start.txt`), so what an earlier run left
in a chat does not count.
