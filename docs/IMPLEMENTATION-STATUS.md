# Implementation status

Legend: **U** unit-tested with mocks · **A** verified against real Azure · **C** verified with real
Codex · **H** needs the owner's hands-on / listening check · — not started

| Req | Feature | Version | State |
|---|---|---|---|
| R1 | Finder launch, environment discovery, clean quit | 0.1.0.0 | U (discovery) |
| R2 | Live session creation (client delegation) | 0.1.0.0 | U, A (spike) |
| R3 | Mic / camera / window / desktop sharing | — | A for canvas video (spike) |
| R4 | Share-change context to Live | 0.1.0.0 | U |
| R5 | Codex app-server lifecycle, threads | 0.1.0.0 | U (RPC), C (spike) |
| R6 | Delegation bridge | 0.1.0.0 | U, A+C (spike, separately) |
| R7 | Model / effort selection | 0.1.0.0 | U (routing) |
| R8 | Approvals | — | — |
| R9 | Keyframes | 0.1.0.0 | U (bridge side) |
| R10 | Interrupt speech vs cancel task | 0.1.0.0 | U (cancel) |
