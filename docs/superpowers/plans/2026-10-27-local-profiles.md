# Local Learning Profiles Implementation Plan

**Goal:** Ship independent local learner profiles, safer backups, and accurate offline/install readiness without adding a paid service.

**Architecture:** Keep Progress v2 and the default storage keys. Scope storage and Web Locks by explicit profile ID. A root profile selector remounts the learning UI on switch. A standalone hook owns learning save transactions and dirty/conflict recovery. New metadata is local-only and validated.

**Tech Stack:** Existing React/TypeScript, localStorage/sessionStorage, Web Locks, Service Worker/MessageChannel, Vitest, Playwright.

- [x] Storage: write failing tests for default compatibility, isolated UUID profiles, directory validation, creation failure/limits, remembered selection and CAS. Implement `src/learning/profiles.ts`, extend `storage.ts` with optional profile ID, preserve old tests. Run `npm test -- profiles storage`.
- [x] State integration: failing hook/App tests for profile-scoped events, stale queued writes and dirty switch guard. Extract `src/hooks/useLearningProgress.ts`, key App learning subtree by selected ID, use scoped locks, pause on switch. Integrate accessible manager entry in header and Growth. Run focused tests.
- [x] Profile UI: create/test `ProfileManager.tsx`, create/switch pending/error states, eight-profile limit and local-only explanation. Add responsive CSS; no delete operation.
- [x] Backup safety: failing tests for preview/cancel/confirm, invalid/oversized files, write failure and safe named export. Extract `BackupPanel.tsx`; keep Growth settings/calendar/badges. Import replaces only the current mounted profile.
- [x] Offline readiness: test a Service Worker status request against its own complete cache and client assets, implement non-forcing status response and installation status UI with unsupported/timeout recovery. Run `npm run test:pwa`.
- [x] Acceptance: add E2E for old-save retention, profile separation and reload, independently selected tabs, active form reset, previewed import and offline readiness. Run coverage >=80%, build, PWA tests, desktop/mobile E2E; independent correctness review and responsive screenshot inspection.
- [x] Release: bump v0.3.0, package tested dist, preserve previous server release, atomically switch HTTPS static symlink, run public E2E, update README/deployment and mark actual limits. Do not add containers, paid APIs or delete stored user data.

Final verification: 171 unit/integration tests, 16 PWA tests, 39 browser tests passed locally and against public HTTPS (one desktop-inapplicable mobile test skipped). Aggregate covered modules: 95.57% statements / 92.41% branches. Release `1108141cdde089de` atomically deployed with v0.2 retained for rollback. Independent reviews resolved durable import/cancellation and evicted-cache recovery findings.
