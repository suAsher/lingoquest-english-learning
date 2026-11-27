# Daily Arcade Implementation Plan

**Goal:** Ship three learning games and a usable3/10/15-minute daily routine linked to the existing curriculum.

**Architecture:** Persist frozen game sessions and daily mode rewards in Progress6. Game domain supplies deterministic boards, answer verification and strict state parsing; core validates the XP ledger and owns daily-plan snapshots. App-level modals connect independent game UI with the existing learning/speech/review flows.

- [x] Domain: types/default state, due/current-unit pools, unique match/listen meanings, scrambled duplicate-safe build tokens; TDD all26 units, frozen resume, hints, seed/CAS boundaries, daily5XP/mode and safe parsing.
- [x] Core: Progress6 migration/read priority/profiles/backups preserving5–1; reconcile gameLog with history.activities/XP; TDD frozen daily plan, real learning signal, spoken self-check and3/10/15 task completion.
- [x] Games UI: ArcadeHub and separate match/build/listen players, shared GamePlayer dialog/results/explicit review ratings; TDD retries, undo, hint/read mode, accessibility, suspension and saving failures.
- [x] Daily UI: recommended route/choice, current-unit lesson launch, local recording/self-check, honest task progress/end state and no fabricated minutes/scores.
- [x] Integration: fourth home tab, compact daily entry, App routing/session callbacks/seed guards/audio suspension, safe functional review updates; migrate fixture versions and E2E.
- [x] Verify:>=80% core/UI coverage, unit/PWA/media/build, independent code/learning review, local full desktop/mobile and public game/daily/v5/offline flow checks.
- [x] Release:0.7 package/checksum/atomic deploy, preserve0.6 and old data, update actual runbook and simple daily-use instructions.

No git repository exists. User delegated design and authorized deployment in this ongoing project; proceed within that scope without further approval gates. Current84 media/26 lessons remain unchanged; no paid APIs or new server process.

Completed 2026-10-28:425 unit/integration tests,24 PWA and8 media checks; coverage96.10% statements/90.62% branches. Full local browser run72 passed/2 mobile-only skips. Public arcade/daily/migration/offline run7 passed/1 desktop skip. Published0.7.0 at release6b396af59c415abf; previous0d77d8f43be030ea retained. SHA-2569765e86f00a6522408635e27b73c3f3287cf3d9ad7d5142039e70b4be2e34e3a matched server. Media176 precache resources unchanged; HTTPS health and two mediaRange checks passed.
