# Personal daily coach implementation plan — v0.13

**Goal:** Ship a bounded personal daily route, cross-context expression review and twelve connected life conversations, then deploy and verify the upgraded PWA at the existing IP.

**Approved scope:** The user accepted the next-release recommendation and explicitly requested implementation and deployment verification on 2026-11-06. See `docs/superpowers/specs/2026-11-06-personal-coach-design.md`. Routine implementation decisions inside that scope do not require another approval step.

**Architecture:** A new pure `src/coach` domain owns durable evidence, review tasks and daily-route selection. Conversation content adds stable purpose annotations; the progress bridge merges only real completed turns. Progress 12 isolates the new save from old clients. Existing browser-local recordings, static hosting, update protection and offline cache are reused.

**Workspace:** `/Users/ashersu/Desktop/go-project/English OS`. There is no Git checkout or CodeGraph index. Reuse the workspace; do not initialize either. Workers share the same files and must preserve others' changes. Only root runs final builds, packaging and deployment; no worker starts a competing preview or production build.

**Status:** v0.13 is deployed as release `58340f877dab2469`. Local unit/integration and full browser verification passed. Public HTTPS, root/query index and SW byte agreement, AAC Range and all seven phone journeys passed. The public run comprised the offline journey (3.0 minutes) and six remaining journeys (56.9 seconds), both with exit code 0. Checkboxes record verified completion, not intention. Physical-device and actual learning observations remain after release.

## Ownership and interface freeze

| Responsibility         | Files                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Planner                | This plan and the matching design specification only                                                                                                                     |
| Conversation content   | `src/conversation/content-types.ts`, `content.ts`, `content/*`, content integrity/compatibility tests; split scene files between workers without overlapping ownership   |
| Coach domain           | `src/coach` catalog/types/engine/parser/query modules and tests; `src/conversation/bridge.ts`; Progress 12 initialization/validation/storage/day logic and related tests |
| Coach UI               | Coach daily-route/library/review components, styles and component tests; follow the frozen domain exports                                                                |
| Root integration       | App and hooks, foreground/save/update coordination, version, coverage configuration and production release                                                               |
| Media                  | Narration exporters/manifests, generated assets, shared playback integration and media tests                                                                             |
| Independent review/E2E | Read-only correctness/security review; new real browser journeys and narrowly justified legacy-selector/fixture updates                                                  |

- [x] Freeze purpose IDs and the domain/UI TypeScript contract before parallel implementation depends on it. The domain worker wrote `src/coach/types.ts` and the 24-context catalog in `src/coach/content.ts`; interface review is recorded in the implementation discussion.
- [x] Freeze the twelve scene IDs, opening nodes and resolver exports; keep legacy scene content bytes/IDs stable except additive metadata. The IDs are `cafe`, `directions`, `appointment`, `shopping`, `hotel`, `restaurant`, `transport`, `help`, `social`, `work`, `story` and `weekend`; each content owner confirms its resolver/opening node at integration.
- [x] Agree that only domain code changes `coach` state; UI dispatches actions and receives persistence success/failure.

The frozen expression purposes are:

```ts
type ExpressionId =
  | "request"
  | "clarify"
  | "confirm"
  | "change"
  | "reason"
  | "compare"
  | "preference"
  | "describe"
  | "past"
  | "plan"
  | "offer"
  | "problem";
```

## 1. Author twelve real branching scenes

- [x] Add RED traversal assertions requiring twelve registered scenes and an allowed `expressionId` on every reachable turn.
- [x] Add a legacy fixture or equivalent compatibility assertion covering all three old scenes and their variants before metadata changes. The saved partner text, accepted choices, nodes and carried slots must still replay.
- [x] Implement nine new scene resolvers in focused owned files, with practice/baseline/follow-up variants, concrete Chinese task/focus, two or more natural accepted forms per meaning, and meaningful choice-dependent later turns.
- [x] Traverse every branch, applying real slot updates. Assert every path reaches completion within three to five choices, no unknown node is reachable, no repeated node loops occur and prior choices appear correctly in later context.
- [x] Verify that the added tasks teach a variety of purposes—requesting, clarification, confirmation, change, reasons, comparison, preferences, description, past experience, plans, offers and problems.

The existing public content functions can verify the complete catalog without relying on UI internals:

```ts
const visit = (scene, variant, nodeId, slots = {}, depth = 0) => {
  const turn = getConversationTurn(scene, variant, nodeId, slots);
  expect(turn).not.toBeNull();
  expect(expressionIds).toContain(turn!.expressionId);
  expect(depth).toBeLessThan(5);
  for (const choice of turn!.choices) {
    expect(choice.accepted.length).toBeGreaterThanOrEqual(2);
    if (choice.next) {
      visit(
        scene,
        variant,
        choice.next,
        { ...slots, ...choice.updates },
        depth + 1,
      );
    } else {
      expect(depth + 1).toBeGreaterThanOrEqual(3);
    }
  }
};
```

Run `npm test -- src/conversation/content.test.ts` and any new scene tests before integration. Record the failing RED condition, then the passing result.

## 2. Build evidence and cross-context review as a pure domain

- [x] Write RED catalog tests for twelve purposes, at least two distinct contexts per purpose, stable prompt IDs, bounded text, complete examples and concrete feedback checks.
- [x] Implement authored catalog entries and narration enumeration. Derive a context from the catalog, never from arbitrary imported user content.
- [x] Add review reducer tests for fresh/resumed task, typed and spoken modes, progressive hints, finite known matches, unknown wording, explicit self-check, retry and completion.
- [x] Keep unknown wording unverified until an explicit check. No submitted audio or transcript is converted into an automatic pronunciation/fluency grade.
- [x] Test idempotence for duplicate submit/complete actions and stale session/prompt actions. A finished review adds one evidence event with its actual source, mode, help, retries, date and context.
- [x] Implement evidence views that distinguish helped/unhelped and same/cross-context records while keeping provenance visible. Audio playback, page visits and collecting a word cannot create completion evidence.
- [x] Test different-context selection and cross-day scheduling; same-day repeats cannot satisfy a delayed-use claim.
- [x] Enforce the frozen limits of 720 recent evidence entries and sixty review sessions; label summaries as retained-record views. Conversation-history trimming must not erase coach evidence while it still fits its independently persisted evidence window.

Run `npm test -- src/coach` for the domain modules once they exist. The domain's exact action/type exports are the shared contract; update this plan's task mapping if the implementation uses additional focused files rather than a monolithic engine.

## 3. Join actual conversation responses to coach evidence

- [x] Write RED bridge tests proving draft/hint/modality/recording actions add no completed evidence.
- [x] Advance a real authored turn with `submit`/explicit self-check followed by `next`; assert one corresponding coach evidence record is created.
- [x] Reapply the same action and parse/serialize round trip; assert no duplicate evidence or inflated daily completion.
- [x] Use stable session/node identity when seeding from active/history/week copies of the same completed response.
- [x] Preserve the legacy source/mode/help/retry fields exactly. An unmatched written response that was explicitly self-checked remains `self`, not a successful text match.
- [x] Verify baseline/follow-up snapshots are not changed by adding coach metadata or evidence.

Use `npm test -- src/conversation/bridge.test.ts` together with the new coach bridge tests. The implementation modifies `applyConversationToProgress` after the existing conversation reducer confirms a real added turn; it does not infer completion from UI clicks.

## 4. Add deterministic daily planning

- [x] Write RED tests for fresh learner, due expression, explicitly difficult/helped expression, unfinished task, all-done day, next day and malformed date handling.
- [x] Implement `getDailyPlan(progress, day)` with 2/10/20 minute preferences and target counts 1+0, 1+1 and 2+2 expression/conversation tasks respectively.
- [x] Prioritize unfinished work and explain due/weak/context recommendations in language grounded in stored evidence. Unknown wording alone cannot count as an error.
- [x] Keep route output stable for equal input/day. Count actual completed work and do not refill the target after it is met.
- [x] Test budget changes: completed work persists, lowering a target can finish today's route, raising it can expose extra work, and none of these changes manufacture practice evidence.
- [x] Test midnight boundaries with explicit calendar days, refresh, save/import round trips and old conversation-history trimming.

The contract-level deterministic assertion is:

```ts
const first = getDailyPlan(progress, "2026-11-06");
const repeated = getDailyPlan(structuredClone(progress), "2026-11-06");
expect(repeated).toEqual(first);
expect(getDailyPlan(progress, "2026-11-07")).toBeDefined();
```

Tests must also complete the returned tasks through public reducers. Merely fabricating a completed-plan flag would not prove the user can reach the stopping point.

## 5. Progress 12 persistence, strict validation and migration

- [x] Write RED v11 default/named-profile migration tests preserving exact old source bytes, original conversation/practice/game data and recording references.
- [x] Change canonical save keys to v12 and put v11 first in the older-source read order. Keep all old sources readable without writing to them.
- [x] Add `coach` initialization and strict parser integration. Read conversation state for both v11 and v12; older versions must not inject fabricated coach/conversation data.
- [x] Seed migration only from validated retained conversation turns, deduplicating active/history/week copies. Retain the fact that only a bounded legacy history is available.
- [x] Reject malformed expression IDs, prompt-context combinations, invalid dates, impossible source/mode/help evidence, oversize fields and unsafe object keys.
- [x] Reject corrupt latest v12 data visibly without silently selecting v11. Preserve save-conflict detection, the 8,000,000-byte backup limit and per-profile isolation.
- [x] Include actual coach response activity in learning-day views without changing old XP or marking merely opening a plan as learning.
- [x] Test legal review/coach/conversation states through serialization and export/import, including an unfinished draft and a completed daily route.

Run `npm test -- src/learning src/hooks/useLearningProgress.test.tsx` plus the coach parser tests. Update old tests only where the current version/key changed; keep their original migration-source fixtures and behavioural assertions.

## 6. Integrate the daily route, expression library and review UI

- [x] Write RED component tests for first-run recommendations, due/unfinished/all-done states, preference changes and accessible task controls.
- [x] Build a calm phone-first Today route with one primary next action and visible rationale. Put free scene selection in an expandable secondary area and retain old foundation/course/game entries.
- [x] Build the expression library with purpose/example, next suggested practice and separately labelled evidence; do not present a total word count or proficiency badge.
- [x] Build a review dialog with concrete context, hidden examples, quiet typing/spoken self-check, one-point feedback, retry and exact resume.
- [x] Use the persistence-required action hook; save failure retains input and exposes an in-dialog retry without losing the failed action.
- [x] Coordinate foreground suspension with existing conversation/practice/game/profile/update overlays. Stop playback and recording on hide, close, profile change and update preparation.
- [x] Register pending required work with the update barrier. Escape/exit must wait for queued saves; optional audio storage failure must remain recoverable without trapping the learner.
- [x] Add App integration tests covering route entry, plan completion, library practice, reload/resume, storage failure, profile isolation and legacy navigation.
- [x] Keep root App and focused modules within project file-size conventions by extracting feature composition rather than expanding a monolithic page.

Run the relevant `src/coach/*.test.tsx`, App integration and existing recorder/update tests. Exercise real component state transitions, not only snapshots or mocked labels.

## 7. Complete bundled audio and offline behaviour

- [x] Export all reachable twelve-scene narration and all review partner/example lines. Stable existing text/voice/rate must retain its content-derived URL.
- [x] Add RED exporter completeness/rejection tests and shared player routing/cancellation tests for the new catalog.
- [x] Generate missing AAC locally with the existing `say`/`afconvert` pipeline; reuse files only after verification. Record actual count, bytes and duration.
- [x] Decode every new AAC and check duration/non-silence; retain the receipt. No placeholder file or silent media is a successful build input.
- [x] Extend production checks and PWA precaching to include the new media. Keep asset download/repair readiness truthful.
- [x] In browser tests disable device speech, wait for complete offline cache, disconnect, reload a saved review/conversation and play bundled audio to its end.

Only start the final production build after content, exported manifests and generated assets are frozen. Do not rebuild while E2E is using its preview.

## 8. Review, release and public acceptance

- [x] Independent review first checks the approved scope and evidence semantics, then correctness/security, migration, daily stability, recording failure and update behaviour. Fix all P1/P2 findings with focused regressions.
- [x] Run `npm run test:coverage`; all thresholds must meet 80%. Record exact files/tests/coverage, never estimates from an earlier release.
- [x] Run the PWA/media/export test commands, TypeScript/production build and `npm audit`. Investigate failures and distinguish local environment warnings from shipped behaviour.
- [x] Add browser journeys for a bounded fresh daily route, due/weak expression choice, cross-context review, all twelve scenes, honest unknown/self evidence, reload/offline, migration/profile/backup and update/save recovery.
- [x] Run the new journeys, then the complete existing E2E suite. Preserve coverage of the old twelve-unit path, videos, games, recordings and installation.
- [x] Capture and inspect desktop and 390px phone Today, library, review input/feedback, full scene catalog and completed route. Verify primary controls are reachable and fixed navigation does not obscure them.
- [x] Update README, learning roadmap, deployment runbook and deployment-package note with actual scope, limits, counts and first-cache requirements.
- [x] Package the verified build, compute archive/ZIP hashes and upload to `ssh tengxun`. Verify the remote archive checksum before activation.
- [x] Activate the new static release atomically and retain `4fd0a654321b657b` as rollback. Preserve shared old assets, certificate, Nginx/HTTP proxy and unrelated Docker resources.
- [x] Verify trusted public HTTPS and healthz, root/query index and SW byte agreement, and correct AAC Range response at `https://111.230.113.212/`. All requested bytes match the frozen local build.
- [x] Verify the public mobile offline journey: one passed in 3.0 minutes with 1,651 cached resources, disconnected reload, restored draft, device TTS disabled, bundled AAC played to its end and the task completed.
- [x] Complete the remaining six public phone journeys and record their actual result: six passed in 56.9 seconds, exit code 0, including all twelve scenes with both meaningful branches through the real UI. Combined public result: seven passed, no skips or failures.
- [x] Record the actual release ID, resource/media count, hashes, rollback target, final local/public tests and known limits in `docs/deployment.md`.
- [x] Root copied the final `docs/deployment.md` to `/opt/lingoquest/deployment/deployment-0.13.0.md`; local and remote SHA-256 agree: `e95cf427654c276691c65db62ff8e5410648448c144f210effdef44295bf6c5f`.

## Post-release observations

- [ ] Check actual iOS/Android installation, microphone permission handling, background/resume, playback and downloads on physical phones.
- [ ] Collect real first-week use and comparable recordings. Observe whether a learner can express the same intention with less help in a changed situation.
- [ ] Use that evidence to adjust task size, prompt help, review intervals and future scene batches. Only then design rolling held-out weekly checks or more expensive automatic feedback.

Automated fake dates and synthetic test microphones verify software transitions. They do not count as physical-device acceptance, seven days of use, fluency gains or exam readiness.
