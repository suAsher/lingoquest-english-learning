# Continuous English Feed Implementation Plan

**Goal:** Expand to48 honest original clips and ship default-on sound, continuous playback and explicit review rounds without a paid runtime service.

**Architecture:** Keep original6clip collection stable; combine expanded clips in allClips. Migrate per-profile progress to v4 with watchedClipIds. Freeze per-round queue, reuse one video element and report actual autoplay/audio state. Local media generation remains a reproducible batch step.

- [x] Corpus:42 original bilingual three-turn clips with validated target words, questions, stable IDs, course/scenario links, <=12-word speech segments and no repeated scene triples.
- [x] Media: Vite SSR export to manifest; renderer supports safe custom manifest/IDs and incremental batches, varied illustrations, actual speech duration handling; render/decode42 MP4s and posters.
- [x] Engine: TDD v4 canonical storage/migration1–3 and profile collision/events, allClips registry and watched-only immutable updates; preserve XP/backup/old content.
- [x] Playback: TDD default sound preference and blocked autoplay gesture recovery, persistent video element, continuous-next/suspension, frozen unseen/review rounds, explicit finite capacity and original teaching actions.
- [x] Integration: App watched callbacks, hook key-priority synchronization, Growth full clip counts, build-time declared-media checker, generation npm scripts and honest source/capacity documentation.
- [x] Acceptance: core/UI coverage>=80%, typecheck/build, PWA tests, original/new desktop/mobile E2E including real scrolling, browser audio restrictions, offline late clip, v3 migration, review rounds, screenshots and independent content/code review.
- [x] Release: package verified static build, preserve previous host release, atomic deploy, public HTTPS acceptance and updated runbook. No new paid API, daemon or Docker resource cleanup.

Final validation:282 unit/integration tests,24 PWA tests,4 media declaration tests,3 renderer tests;95.39% statements/89.64% branches on covered core/UI.48 videos fully decoded. Final local browser suite57 passed/1 desktop skip. Public55 primary flows passed; after incremental repair correction, both public desktop/mobile repair flows passed separately. Release f8864c8f7e45a168, previous stable v0.4 retained. Real iOS/Android hardware remains outside automated viewport coverage.
