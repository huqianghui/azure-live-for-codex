# Azure Live for Codex

Talk to your Mac in real time — voice, camera, a window or the whole desktop — through **your own
Azure GPT-Live deployment**, and let the **local Codex agent** do the work in the background with the
reasoning model you choose.

- Live model: Azure `gpt-live-1.2` over WebRTC (voice + video), client delegation.
- Backend: your installed `codex app-server`, using your existing `~/.codex/config.toml` provider.
- Stack: Electron + Electron Forge (Vite) + TypeScript + React — the same stack as the ChatGPT/Codex
  desktop app.

Status: v0.2 — the first acceptance scenario passes end to end against real Azure and real Codex
(`docs/VERIFICATION.md`). Window/desktop sharing and the real microphone still need a hands-on check. See [`SPEC.md`](SPEC.md), [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md)
and the interface verification in [`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md).

## Use

1. `npm install && npm run make`, then open `out/Azure Live for Codex-darwin-arm64/Azure Live for Codex.app`
   (or the `.dmg` under `out/make/`). The build is ad-hoc signed: on first open, right-click → Open.
2. Choose a working folder (选择目录). Picking it in the dialog also grants macOS folder access.
3. Press **开始通话**, allow the microphone, and talk. Use 摄像头 / 共享窗口 / 共享桌面 to show things;
   the first window/desktop share asks for Screen Recording permission (grant it, then relaunch).
4. Ask for anything that needs your files or a terminal; Codex runs it in the background and Live
   tells you the result. Add instructions any time by voice or in the text box; 取消后台任务 stops it.

## Develop

```bash
npm install
npm run check     # typecheck + unit tests
npm run dev       # run the app
npm run make      # build "Azure Live for Codex.app" (+ zip/dmg) under out/
node scripts/e2e-live.mjs   # end-to-end against real Azure + Codex (costs a few cents)
```

Requirements: macOS 14+, `codex` CLI installed and configured with an Azure provider, and the
provider's key variable (e.g. `AZURE_OPENAI_API_KEY`) exported in your login shell.
