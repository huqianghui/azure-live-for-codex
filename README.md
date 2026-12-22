# Azure Live for Codex

Talk to your Mac in real time — voice, camera, a window or the whole desktop — through **your own
Azure GPT-Live deployment**, and let the **local Codex agent** do the work in the background with the
reasoning model you choose.

- Live model: Azure `gpt-live-1.2` over WebRTC (voice + video), client delegation.
- Backend: your installed `codex app-server`, using your existing `~/.codex/config.toml` provider.
- Stack: Electron + Electron Forge (Vite) + TypeScript + React — the same stack as the ChatGPT/Codex
  desktop app.

Status: under active development. See [`SPEC.md`](SPEC.md), [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md)
and the interface verification in [`docs/SPIKE-live-and-codex.md`](docs/SPIKE-live-and-codex.md).

## Develop

```bash
npm install
npm run check     # typecheck + unit tests
npm run dev       # run the app
npm run make      # build "Azure Live for Codex.app" (+ zip/dmg) under out/
```

Requirements: macOS 14+, `codex` CLI installed and configured with an Azure provider, and the
provider's key variable (e.g. `AZURE_OPENAI_API_KEY`) exported in your login shell.
