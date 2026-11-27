# Product Expedition Implementation Plan

**Goal:** Make daily English learning, strategic expeditions, real-life responses and reliable continuation one coherent product.

**Architecture:** Progress8 combines immutable defense snapshots with language evidence and daily facts. Independent UI surfaces use transactional actions. Explicit update/recovery protects local data.

**Tech Stack:** React19, TypeScript, Vitest, Playwright, SVG, service worker; existing static HTTPS hosting.

No Git or CodeGraph exists; do not initialize them. User authorized decisions and deployment. Each worker owns scoped files and must preserve other edits.

- [x] Defense domain: types/catalog/combat/engine/state and tests. RED economic/mode/commander/camp/stats cases, then real implementation; legacy v7 normalization and stable serialized key order. Test all effects, wins/losses and one-time rewards.
- [x] Adventure domain: types/defaults/content/engine/bridge/state and tests, phrase registration. RED two-round multi-intent response, hints/self-check, stale camp, collection/voice self-report, daily/report facts; then48 original cards and bounded validated records.
- [x] Storage: Progress8/defaults/parser/keys/profiles and old boundary tests. RED populated v7 live battle migration/CAS/profile/backup cases, then8→1 read chain with all old bytes retained. Daily tasks consume actual waves/responses.
- [x] Defense UI: commanders/modes/rules, camp, truthful guide, history/discovery/diagnosis. Retain390px same-screen battle and keyboard/suspension behavior; write interaction tests before implementation.
- [x] Learning UI: EncounterPlayer/TodayHome/Journal, home tab and daily tasks; real typed input, optional hints/explicit collection/self-report, save failure and continuation. Existing video/course/exercise entry points remain accessible.
- [x] Reliability: error boundary plus scoped recovery download, waiting-worker update hook/banner and explicit guarded SW activation. RED failed save/invalid source/missing cache/non-requested controllerchange, keep existing PWA regression.
- [x] Root integration: adventure actions/defense fact bridge, nested modal suspension, default home, explicit legacy feed tests, navigation extraction to keep App bounded. Version0.9 and coverage registration.
- [x] Verification: meaningful unit/integration≥80%, PWA/media/build, independent review; real default-home→commander→wave→camp→2-turnresponse→supply→daily→SRS flow, migration, mobile layout, offline and update/recovery.
- [x] Release: package/checksum/atomic original-IP deployment, preserve0.8 and old assets; public focus/offline/learning loop checks; update actual runbook and explain daily use and limits.

Completed 2026-10-29:654 unit/integration tests (70 files),96.10% statements/91.52% branches;29 PWA and8 media checks; production build passed. Full local browser84 passed/4 mobile-only skips (1.8min); final phone-only CSS polish rechecked2 home/caption cases. Public product+defense10 passed/2 desktop skips (2.0min), including actual camp-supply/daily/SRS loop, genuine5-wave victory, migration and offline partial conversation. Foreground/non-XP learning-day derivation independently reviewed; no remainingP1/P2. Releasea6662f2bc45bd7ec, archiveSHA256adb1f632a4ff16d26a3e57a37d6d3978601d22d3f6a305dbe8dac6066c5c1648 matched server; prior310bd82788d5e309 retained. Trusted HTTPS, health, root/query identical HTML, two mediaRange requests verified.
