# Daily speaking practice implementation plan

> For agentic workers: use the subagent-driven-development workflow with explicit file ownership and review after implementation.

**Goal:** Deliver 12 usable training units, gradual removal of prompts, honest evidence and separate production review, optional durable recordings, and a simpler daily mobile experience.

**Architecture:** Reuse the existing content registry, local profiles, transactional progress update and offline PWA. Add a pure practice domain and a persisted session under a new progress version; record understanding and speaking/writing independently. Keep audio in profile-scoped IndexedDB and preserve all old activities and saves.

**Tech stack:** Existing React, TypeScript, Vitest, Playwright, native browser audio and MediaRecorder. Bundled AAC examples are generated with local macOS voices; device speech is a fallback. No paid services.

**Implementation status (2026-10-30):** Sections 1–5 are implemented and covered by focused checks. Full unit/React regression: 90 files, 857 tests passed; statements 95.81%, branches 91.23%, functions 97.18%, lines 97.23%. PWA 29, existing media 8 and practice-audio exporter 3 tests passed. Seven new browser scenarios passed across desktop and mobile (10 executions passed, 4 shared desktop cases skipped); complete browser regression passed 97 cases with 9 platform skips; release 535dbc73c9daad9e is active, and all seven public mobile browser flows are verified (the initial cache timeout was rerun with the existing public timeout budget). Real-phone and seven-day learning validation are separate, unfinished tasks.

No Git or CodeGraph exists in this checkout; use the current workspace and do not initialize either.

## Ownership and boundaries

- Content worker: `src/practice/content-types.ts`, `content.ts`, `content/*.ts`, `content.test.ts`; 12 authored units and expression metadata.
- Domain worker: `src/practice/types.ts`, `engine.ts`, `state.ts`, domain tests; `src/learning/{types,engine,validation,storage,learning-days}.ts` and their affected tests. Own the version migration.
- UI worker: `src/practice/PracticeSession.tsx`, its subcomponents/CSS/tests, `PracticeHome.tsx`, `PracticeReview.tsx`, `PracticeProgress.tsx`.
- Recording worker: `src/recordings/*`, `src/components/SpeakingRecorder.tsx` and its tests. Do not edit App or practice domain.
- Narration worker: `src/practice/audio.ts`, its tests/manifest, `scripts/export-practice-audio*`, `scripts/create-practice-audio.py`, `public/media/practice/*`.
- Documentation worker: README, deployment/learning roadmap, this plan and the package deployment note. Do not build or deploy.
- Root: App integration/hooks/navigation/discovery/legacy access, registry bridge, release docs/version, build/deployment and integration tests.
- Review/E2E workers after interfaces stabilize: independently check complete paths and regressions.

## 1. Content contract and complete first three units

- [x] Define typed authored tasks with partner audio text, Chinese intention, two accepted examples, a specific omission, feedback and canonical phrase ID.
- [x] Write failing integrity tests: exactly 12 unique units; prerequisites exist and precede the unit; every turn has two accepted expressions, a self-check and a consequence; held-out transfer differs from trained turns.
- [x] Author introduction, ordering and directions, then exercise them through the full session before accepting the content schema.
- [x] Finish the remaining eight goals and one integrated unit with their prerequisites, core expressions, comprehension prompt, guided practice, challenge and held-out transfer.
- [x] Run `npm test -- src/practice/content.test.ts`; every unit must be checked, not just a title in a catalog.

## 2. Session, evidence and data migration

- [x] Write failing domain tests for hint use, listening versus reading, write versus speech, self-report versus text checks, unknown answers, stale actions, bounded history, cross-day transfer and malformed saves.
- [x] Implement immutable session actions with expected session/step identity and validated values. A failed save must not advance the visible session.
- [x] Use one expression identifier across content and review. Reading, watching and old activity completion never create an independent-speaking claim.
- [x] Add progress version 10 and separate v10 storage keys; read v9 first among old sources, preserve old bytes, no fallback from a corrupt newer source. Old records remain historical evidence.
- [x] Keep speech and written production distinct in records and review. Allow a finite-pattern miss to continue through explicit self-check as unverified/self-reported.
- [x] Revisit at initial day/1/3/7-day intervals with prompt/response-mode evidence; choose held-out turns only in later-day review. Do not allow a fresh run to certify retention.
- [x] Run domain and migration tests; current/history parser round trips after all legal actions.

## 3. Mobile training UI

- [x] Write failing component tests for progressive hints, recording/self-check, typed alternatives, quiet mode, save error, resume, quick session and turn transitions.
- [x] Build a focused training dialog: listen, guided response, no-answer challenge, specific feedback/retry and completion. Use original existing assets sparingly; do not add an ornamental world map.
- [x] Play a whole example dialogue and individual partner turns, with readable text fallback; reveal subtitles deliberately and record the help.
- [x] Integrate optional recording retention. Audio playback is paused on navigation, suspension, page hide and app update; microphone permissions remain user initiated.
- [x] Build Today, production Review and evidence summaries with one main next action, a 2-minute mode and a clear source label for each result.
- [x] Keep responsive controls, focus trapping/restoration, keyboard exit, reduced motion and mobile safe areas.

## 4. Durable audio

- [x] Write failing storage tests for profile isolation, invalid metadata/blob, failed transactions, capacity, deletion and retrieval.
- [x] Implement IndexedDB storage with a documented capacity budget, explicit save and delete, local audio export, no uploads and no automatic eviction.
- [x] Add optional save callback to existing recorder without changing behavior for older callers; save success and failure must be visible.
- [x] Provide recording library playback/export/delete grouped by task/date; revoke object URLs and stop playback on suspension/unmount.
- [x] Run recorder/storage/library tests; browser scenario verifies saved sample retrieval after reload, profile isolation, download and explicit deletion.
- [x] Generate 266 deduplicated, content-hashed AAC examples (4,999,849 bytes / 462.69 seconds), check every file decodes with audible signal, and confirm existing SW supports m4a/Range.
- [x] Test sequential playback, cancellation, timeout/error fallback and stale callbacks: 12 player tests passed; 94.91% statements and 87.71% branches. Exporter has 3 passing integrity tests.

## 5. App integration and discovery

- [x] Add persistence-required practice action hook and mount session with all other activities suspended.
- [x] Set navigation to Today/Discover/Review/Mine. Home directs to practice; Mine retains courses, legacy reviews/games, harbor, installation, backup and profile controls.
- [x] Render the feed directly without the old five-mode navigation; collapse stage/topic filters. Link a discovered expression to its related practice when a mapped unit exists, otherwise preserve original course/speaking tools.
- [x] Register new expressions without duplicate IDs, track exposures only as exposures, and preserve existing legacy SRS cards.
- [x] Adapt integration/regression tests to the actual navigation without weakening their behavioral assertions.

## 6. Verification, review and release

- [x] Complete independent domain/UI/integration correctness reviews and fix the reported persistence, prompt accounting, migration, update-waiting and completion-flow issues.
- [x] Run full unit/React coverage and PWA/media checks: 857 tests in 90 files; 95.81% statements / 91.23% branches / 97.18% functions / 97.23% lines. PWA 29 + existing media 8 + audio export 3 passed.
- [x] Pass seven new real-browser scenarios across desktop and mobile (10 passed executions, 4 shared desktop cases skipped): progressive hints/quiet mode/resume; all 12 authored units; unknown text self-check; cross-day transfer; offline draft resume; actual complete offline dialogue playback; recording reload/profile isolation/export/delete.
- [x] Finish and record the complete browser regression, final build and release artifact validation; do not reuse previous-version test counts.
- [x] Finish the final review after integration and address any remaining high-priority findings.
- [x] Capture and inspect phone-sized Today, no-hint response, review and recording screens; finish the manual usability pass. Automated completion of 12 units is not a substitute for human content/usability review.
- [x] Package 0.11.0, stage a release over `ssh tengxun`, verify files and atomically activate with previous release retained. No unrelated Docker, cert or user-data changes.
- [x] Verify public HTTPS, release hash and mobile/offline critical paths; record release ID, archive checksum, rollback target and precise final results in `docs/deployment.md`.
- [ ] Verify installation, microphone permission/denial, playback/download and interruption on physical iOS and Android devices.
- [ ] Gather seven days of real learner feedback, including first and later-day attempts, prompt use, completion and user comments.

Seven days of actual learner feedback is a post-release validation protocol; it is not a simulated proof of learning and must not be claimed complete in this implementation turn.
