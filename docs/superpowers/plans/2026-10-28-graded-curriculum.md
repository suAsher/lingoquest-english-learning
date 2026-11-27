# Graded Curriculum Implementation Plan

**Goal:** Deliver a visible, progressive26-unit original learning course with real reading, grammar, transfer practice, stage checks and84 videos.

**Architecture:** Append12 typed units and studies; define shared three-stage metadata and checkpoint microcourses. Use existing activity rewards and sessions, migrate storage to v5. Reuse media generation and finite playback; unify entry points without discarding legacy lessons.

**Tech Stack:** React/TypeScript/Vite, Vitest/RTL, Playwright, local Python/Pillow/TTS/FFmpeg.

- [x] Content: TDD structural corpus contracts; write6 sentence-building units and6 connected-communication units plus36 clip scripts. Review English/Chinese, new-context questions and study complexity.
- [x] Core: Study types,26-unit registry/stage metadata/checkpoint activities; TDD stage stats/recommendations and v5 migration/backups/profile key priority preservingv4–v1.
- [x] UI: Curriculum map with26 direct entries and legacy warmup; grouped LearningPath with study/grammar/retell lab, progression and stage self-checks. TDD behavior and accessibility, no fake proficiency scoring.
- [x] Feed/discovery: TDD stage filters linked through course IDs; expose complete course/scenario collections and current learning recommendation, preserve playback/audio safeguards.
- [x] Media: generalized manifest export, safe incremental generation of36 videos/posters, complete decode/audio audit; all declarations must exist before build.
- [x] Integration: Wire App selected unit/checkpoint/navigation, update test fixtures/counts/source-key aliases and meaningful local/public E2E.
- [x] Verify:>=80% covered core/UI, unit/PWA/media/typecheck/build, local complete browser suite, independent content/code review and targeted public flow/offline checks.
- [x] Release: version0.6 package/checksum/atomic deployment, preserve0.5 release and old saves, update runbook and actual capacity/limitations.

Tasks use focused ownership across shared-file workers. No git repository exists, so do not fabricate commits/worktrees. User has delegated decisions and authorized deployment; proceed without additional approval loops.

Validation:334 unit/integration,24 PWA,8 media,3 Python tests;95.81% statements/89.76% branches in covered core/UI. Local browser65 pass/1 desktop skip; public8 graded workflows plus2 mobile offline/repair passed. All84 media fully decoded; old96 hashes unchanged. Independent code/content reviews passed,3 language P3 fixes applied including regenerated affected audio. Final release0d77d8f43be030ea, previous0.5 retained. Actual phone hardware behavior and professional proficiency/exam assessment remain outside this scope.
