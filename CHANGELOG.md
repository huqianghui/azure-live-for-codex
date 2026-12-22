# Changelog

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
