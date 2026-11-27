# LingoQuest Implementation Plan

**Goal:** Deliver an installable beginner English learning MVP with real local progress.

**Architecture:** React UI consumes a pure, immutable learning engine and static reviewed curriculum. Versioned local persistence has validation and visible error handling. A production service worker caches only this app's assets.

**Tech Stack:** React, TypeScript, Vite, Vitest, Playwright, browser speech APIs, PWA.

## Task 1 — Learning engine and curriculum

Ownership: `src/learning/`. Write failing tests for answer normalization, progression, idempotent completion, local-date streaks, spaced review and corrupt saves. Build typed curriculum with six ordered lessons covering greeting, cafe, directions, shopping, introductions, and travel. Pure functions return new objects. Run `npm test` and `npm run test:coverage`.

## Task 2 — Application experience

Ownership: `src/components/`, `src/App.tsx`, `src/styles.css`, `src/main.tsx`. First create behavioral integration tests for dashboard/navigation and lesson completion. Implement dashboard, map, lesson modal, review, speaking, growth/settings. All displayed learner statistics begin at zero. Preserve progress on refresh. Keep keyboard focus within dialogs and support Escape. Use speech synthesis with explicit unavailable feedback; speech recognition is optional with manual fallback.

## Task 3 — Installation and offline support

Ownership: `public/`, `scripts/`, build configuration. Generate app icons and a service-worker asset manifest from build outputs. Add platform installation guide with user-gesture install prompt when available. Test production reload offline through Playwright. Document HTTPS deployment and package boundaries.

## Task 4 — Review and verification

Run typecheck/production build, unit and integration suite, coverage and desktop/mobile E2E (course answer feedback, persisted rewards, review and settings). Inspect screenshots and browser errors. Independent spec review followed by code/security review. Fix high priority issues before delivery. Keep a runnable preview and provide start commands and honest product limits.
