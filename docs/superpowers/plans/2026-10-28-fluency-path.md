# Fluency Foundation Path Implementation Plan

**Goal:** Deliver 14 usable foundation units, vocabulary evidence, local recording practice and an honest longer-term exam roadmap without paid services.

**Architecture:** Preserve original lesson ordering. Move to Progress v3 / new canonical keys with read-only migration from v2/v1, preventing old clients from overwriting extended activity records. Combine original and path activities in a stable registry. Derive unit progress from completedActivities; all updates use current profile-scoped state transactions.

**Tech Stack:** Existing React/TypeScript, Vitest/Playwright, browser speech synthesis and MediaRecorder, static PWA deployment.

- [x] Content: authored week-one/week-two unit bundles under src/path with unique IDs, original words/examples/slides/checks/dialogue/active speaking tasks. Test integrity and linguistic consistency before registry integration.
- [x] Registry/engine: failing tests first for new activity IDs/rewards/resume/validation/old-save compatibility, then shared catalog and derived plan/vocabulary selectors. Do not change old six lesson IDs or Progress version.
- [x] Plan interface: tested responsive day selector, suggested next unit, real checked progress, vocab cards, launch existing course/scenario players, guided independent speaking and roadmap stages; mark future exam specialization as planned.
- [x] Recorder: TDD start/stop/play/download, unsupported and denied permission, max duration/size, visibility/suspension/unmount/late permission cleanup. No upload or automatic pronunciation score.
- [x] Integration: App route and homepage entry, registry-backed players, vocabulary counts/search and Growth activity totals. Preserve original navigation/mobile first-screen experience and old tests.
- [x] Acceptance: >=80% core coverage, typecheck/build, PWA, desktop/mobile full unit/resume/backup/profile/offline flows, recording browser smoke, responsive screenshots and independent correctness/content review.
- [x] Release: bump0.4.0, package verified dist, retain server rollback, atomic deploy on current HTTPS host, public E2E and truthful scope/source documentation.

Verified release: 232 unit/integration tests, 16 PWA tests, 47 browser tests passed locally and on public HTTPS (one desktop-inapplicable mobile test skipped). Coverage of included core/new UI modules: 95.59% statements, 90.71% branches. Original content reviewed and contraction/route-detail findings fixed. Independent code/security review found no remaining P1/P2. Release badd3b08b79cc733 deployed with v0.3 retained for rollback. Browser recording uses a synthetic microphone; true-device Safari/Android audio remains a separate acceptance step.
