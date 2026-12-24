# Planning trail

1. [`requirements-analysis.md`](requirements-analysis.md) — research on Skydive and Azure GPT-Live,
   reconciled with the owner's ChatGPT/Codex discussion (the raw export stays local and git-ignored).
2. Owner handoff, 2026-12-22 — kept in the owner's private notes; its requirements are folded into
   [`../../SPEC.md`](../../SPEC.md) §2 and §4.
3. [`../SPIKE-live-and-codex.md`](../SPIKE-live-and-codex.md) — live verification of the Azure and
   Codex interfaces before building.
4. [`../../SPEC.md`](../../SPEC.md) — authoritative spec.
5. [`live-direct-action.md`](live-direct-action.md) — owner requirements for the fast Skydive path
   (2026-12-22), the catalogue of direct-action test cases with status, and what to implement.
6. [`skydive-safety-and-modes.md`](skydive-safety-and-modes.md) — features borrowed from freefall (2026-12-24):
   safety gates, act modes (background / drive / dry-run / guide), emergency stop, instant commands,
   the `alc-fixture` test app; dependency order and acceptance tests.
