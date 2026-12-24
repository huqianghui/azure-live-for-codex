# Azure Live for Codex — working rules

A macOS desktop app (Electron, the same stack as the ChatGPT/Codex desktop app) that talks to Azure
GPT-Live in real time — voice, camera, window or desktop sharing — and delegates real work to the
local Codex agent through `codex app-server`. Authoritative spec: [`SPEC.md`](SPEC.md).

## Public repo: redaction

This repository is PUBLIC. Never commit:

- Azure keys, tokens, or any value of `AZURE_OPENAI_API_KEY`.
- Real Azure resource hostnames (`<name>.openai.azure.com`). Use `example-resource` / `your-resource`.
- The raw ChatGPT/Codex discussion export (`docs/planning/chatgpt-discussion.txt` is git-ignored),
  personal paths, or anything from the owner's notes inbox.

CI runs a redaction scan; run the same grep locally before pushing.

## Web search (REQUIRED)

The built-in `WebSearch` tool is not supported for the model used here. Use the Tavily MCP tools
(`mcp__tavily__tavily_search` with `search_depth: advanced`, `mcp__tavily__tavily_extract`) or
`WebFetch` on a known URL.

## gstack (project-level, per developer)

gstack is vendored per developer at `.claude/skills/gstack/` (git-ignored), as in
AI-interview-vibe-coding:

```bash
git clone --depth 1 https://github.com/garrytan/gstack.git .claude/skills/gstack
cd .claude/skills/gstack && ./setup
```

Skill routing follows AI-interview: brainstorm → `/office-hours`, scope → `/plan-ceo-review`,
architecture → `/plan-eng-review`, bugs → `/investigate`, QA → `/qa`, review → `/review`,
ship → `/ship`. Planning documents gstack writes to `~/.gstack/projects/…` are promoted into
`docs/planning/` (keep `docs/planning/README.md` current).

## Quality bar

- Every commit passes `npm run typecheck` and `npm test` (CI runs them on Linux). Packaging
  (`npm run make`) and the e2e suites in `scripts/` run on the owner's Mac before merging a feature.
- `VERSION` (four parts, `0.x.y.z`) must equal the newest `CHANGELOG.md` heading — CI checks it.
- Keep `docs/IMPLEMENTATION-STATUS.md` current. Mark each item as one of: unit-tested (mocked),
  verified against real Azure, verified with real Codex, or needs a human listening check.
- Tests leave the machine as they found it: apps / windows they opened are closed (`scripts/lib/desktop.mjs`),
  and the Codex threads they created are **deleted**, not archived (`scripts/lib/codex-threads.mjs`,
  one `await deleteTestThreadsOnExit()` at the top of every app test).
- Do not claim something works without running it. Spike logs live in `.scratch/` (git-ignored);
  write the conclusions into `docs/`.

## Facts verified so far (2026-12-22)

See [`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md). The ones that shape the code:

- GPT-Live has no ephemeral client keys; the main process creates the session
  (`POST {base}/openai/v1/live/sessions`) and the renderer only handles SDP and media.
- The session timeline is driven by input audio: with no audio packets the session ends as
  `expired` after ~15 s. Always keep an audio track sending (silence when the mic is off).
- `session.delegation.created` carries no task text; build the request from transcripts.
- Every `codex app-server` method the app calls is in the **stable** protocol of codex-cli 0.179.0;
  `thread/settings/update` and `thread/realtime/*` are experimental and deliberately unused.
- The machine may already run other `codex app-server` processes; only signal our own child.
