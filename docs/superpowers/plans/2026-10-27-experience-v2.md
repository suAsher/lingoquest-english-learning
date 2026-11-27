# Experience v0.2 Implementation Plan

**Goal:** Ship an everyday English loop joining playable shorts, scenario games, microcourses and spaced review.

**Architecture:** Keep existing React PWA and immutable engine. Migrate v1 saves into a separate v2 storage key. Content identifiers connect every experience to real review phrases and activity receipts.

**Tech Stack:** React, TypeScript, Vitest, Playwright, original local MP4 media, static Nginx deployment.

## Tasks

- [x] Content: create `src/experience/content.ts` and content tests. Six original short stories, three four-turn guided scenarios, four microcourses with practice checks; consistent phrase/media IDs. No copyrighted third-party clips.
- [x] Progress: failing tests first for v1 migration, correct/incorrect activity answers, resumable steps, daily deduplication, review collection and invalid imports. Implement `src/learning/experience.ts`, v2 types, storage migration and expanded vocabulary catalog. Retain previous core tests and conflict protection.
- [x] Media: generate locally narrated original short scenes in `public/media/`, preserve source generation code under `scripts/`. Inspect duration, sound and thumbnail frames. First frame communicates scene and first useful phrase; captions supplied by the player can be switched.
- [x] Activities: implement scenario and microcourse dialogs against the pure activity engine. Persist every checked answer, support hint/translation/replay, confirm final result after a successful commit. Test user outcomes.
- [x] Discovery: implement responsive content-first home with topic chips, vertical shorts, saved phrase, quick challenge, guided scenario and microcourse tabs. Keep existing map/review/speaking/growth routes accessible and connect targeted follow-up practice.
- [x] Verify: typecheck, production build, unit/integration coverage >=80% for core, desktop/mobile E2E, old-save migration, offline media, keyboard interactions, screenshot review and independent code/spec review.
- [x] Release: archive current remote version for rollback, upload new immutable release and assets, atomically switch current symlink on existing HTTPS site, run public smoke/E2E and record actual limitations.
