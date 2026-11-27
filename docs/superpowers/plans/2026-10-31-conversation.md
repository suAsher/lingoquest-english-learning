# Connected conversation implementation plan

**Goal:** Deliver three coherent, branching everyday conversations with concrete feedback, optional confirmed transcription, reusable offline narration and an honest first/seventh-day comparison.

**Approved scope:** The user accepted the recommendation and requested implementation on 2026-10-31. The design is `docs/superpowers/specs/2026-10-31-conversation-design.md`; no new product approval is needed for routine implementation choices within it.

**Architecture:** A pure authored catalog resolves a turn from scene, variant, node and carried information. An immutable reducer owns the conversation and evidence. Existing profile persistence commits each transition, existing IndexedDB holds explicitly saved recordings, and the new Progress 11 key protects records from old clients.

**Tech stack:** React, TypeScript, Vitest, Playwright, browser media APIs and bundled generated AAC. Existing static Nginx deployment; no new paid API or cloud account service.

**Status (2026-11-06):** Implementation, media generation, independent review fixes, production build, full local browser verification and deployment are complete. The live v0.12 release is `4fd0a654321b657b`; previous v0.11 `535dbc73c9daad9e` remains available for rollback. All seven public mobile journeys have also passed. Checkboxes describe completed whole steps, not partial results. Physical-device checks and seven days of real learner observations are post-release tasks.

Verified in this execution after the final fixes: 104 test files / 950 tests passed; coverage 95.73% statements, 91.49% branches, 97.18% functions and 97.33% lines. PWA 29, existing media 8, practice audio exporter 3 and conversation audio exporter 3 passed; `npm audit` reported zero vulnerabilities across all dependencies. All 279 AAC narration files have been generated, decoded and checked for non-silence: 820.72 seconds / 7,946,535 bytes. ASR sample-audio stopping and optional-recording failure recovery are fixed; independent review has no unresolved P1/P2 findings. `npm run build` exited 0 and produced release `4fd0a654321b657b` with 724 offline resources. Full local browser regression passed 108 tests, with 12 intentional platform skips and no failures (120 configured tests, 3.1 minutes); 12 screenshots and verification boundaries are recorded in `docs/design-audits/2026-11-06-conversation-release/`. The archive checksum matched the server before atomic activation. Trusted public TLS/healthz, exact index/SW bytes and AAC Range checks passed. All seven public mobile journeys passed with no skips or failures (1.8 minutes), including full-cache offline reload, bundled AAC playback to completion with device TTS disabled, and continuing a branch. The public offline journey took about 1.5 minutes; seven public screenshots are stored in the audit directory’s `public/` subdirectory. Release sizes, checksums and rollback instructions are recorded in `docs/deployment.md`.

There is no Git or CodeGraph index in this checkout. Reuse the workspace without initializing either. Workers share files; do not revert other workers' changes or run competing production builds.

## Ownership

| Area                       | Owned files and responsibility                                                                                                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content                    | `src/conversation/content-types.ts`, `content.ts`, `content/*`, `content.test.ts`: all authored branches, three variants and exhaustive narration enumeration                                                                                             |
| Domain                     | `src/conversation/types.ts`, `engine.ts`, `state.ts` and their tests; `src/learning/{types,engine,validation,storage,learning-days}.ts` and relevant tests: immutable actions, evidence, week comparison, strict import and v11 migration                 |
| UI                         | `src/conversation/ConversationHome.tsx`, `ConversationSession.tsx`, `ConversationWeek.tsx`, `ConversationRecordings.tsx`, session subcomponents, their CSS and component tests: task flow, concrete feedback, help, input queue and recording integration |
| Media                      | `src/conversation/audio.ts`, audio manifest/export/generation scripts, and `src/conversation/SpeechDraft.tsx` with tests; reuse recording library contracts                                                                                               |
| Root                       | App routing, main entry priority, `src/hooks/useConversationActions.ts`, `src/conversation/bridge.ts`, cross-modal suspension, integration tests, version, coverage configuration and release                                                             |
| Plan/documentation         | This plan and the approved design; final product/operations documentation when implementation facts are known                                                                                                                                             |
| Independent reviewer / E2E | Spec compliance followed by correctness/security review; complete browser paths and regression adaptation                                                                                                                                                 |

## 1. Freeze content contract and prove full branches

- [x] Create typed scene IDs `cafe`, `directions`, `appointment`; variants `practice`, `baseline`, `followup`; choice `{ id, labelZh, accepted, updates, next }`; turn `{ id, partner, intent, focus, choices }`.
- [x] Write RED integrity/reachability tests before the catalog implementation. Every reachable path must finish in 3–5 choices, every node must have a concrete focus, each meaning has at least two distinct accepted phrases, and each scenario has more than one node path.
- [x] Implement `createConversationContext`, `getConversationTurn`, `getConversationScenario`, `conversationScenarios` and `getConversationNarration` as pure functions.
- [x] Author the cafe stock/replacement branch, destination-specific routes with clarification, and appointment alternatives. Assert actual prior choices appear in later partner text.
- [x] Separate all three opening contexts and preserve equal task structure. Normal practice must never select the baseline or follow-up variant.
- [x] Run `npm test -- src/conversation/content.test.ts` and inspect all terminal branches, not only one default path.

The reachability test applies real choice updates, so it also checks that the graph can be followed without UI-only state:

```ts
const start = createConversationContext("cafe", "practice");
const opening = getConversationTurn(
  "cafe",
  "practice",
  start.nodeId,
  start.slots,
)!;
const choice = opening.choices[0];
const slots = { ...start.slots, ...choice.updates };
const next = getConversationTurn("cafe", "practice", choice.next!, slots)!;
expect(next.partner.toLowerCase()).toContain(slots.drink);
```

## 2. Implement immutable sessions, evidence and week rules

- [x] Write RED reducer tests covering fresh starts, unfinished-session resume, correct known text, unknown and negated text, explicit meaning confirmation, retained hints, retries, stale actions and duplicate submits.
- [x] Keep start context and accepted choices in the session. Resolve partner/goal from content; never trust a node or `slots` payload supplied by UI actions.
- [x] Preserve typed/transcribed/spoken origins and reference/self/unverified judgments. An unsupported free-form response requires clarification or self-check and does not acquire reference-match credit.
- [x] Make each response produce one actionable information check. Show reference responses only after help or feedback requests and retain the highest help level through retry.
- [x] Preserve a bounded trace of real answers, chosen meanings, help, feedback source and retry outcomes. Repeated submit cannot add duplicate rounds or completion records.
- [x] Save one fixed first-week pair per learner. The user selects one of three scenarios for the baseline; follow-up becomes eligible from its completion date +6 calendar days. The completed baseline and first completed follow-up are immutable snapshots; ordinary practice still covers all three scenarios.
- [x] Add tests at day +5, +6 and later; forbid wrong-scene pairing, fabricated future relationships, empty completion and same-day follow-up.
- [x] Build comparison summaries from actual records: modes, hint usage, round counts and provenance. Different path lengths retain their denominators; no fluency/CEFR/exam score is synthesized.
- [x] Run engine tests and state round trips after every legal transition, including a full branch and a resumed session.

The frozen reducer contract lives in `src/conversation/types.ts`. Actions include start, draft, modality, hint, submit, spoken self-check, assess, recording reference, retry and next. Each in-session action carries `sessionId` and `nodeId`; stale combinations return no new work. The following baseline lifecycle is a required test sequence:

```ts
let state = createConversationState();
state = applyConversationAction(
  state,
  {
    type: "start",
    scenarioId: "cafe",
    kind: "baseline",
  },
  "2026-10-31",
);
expect(getConversationWeekSummary(state, "2026-10-31").status).toBe(
  "baseline-in-progress",
);
for (let round = 0; round < 5 && !state.active!.complete; round++) {
  const session = state.active!;
  const turn = getCurrentConversationTurn(session)!;
  const at = { sessionId: session.id, nodeId: session.nodeId };
  state = applyConversationAction(
    state,
    {
      ...at,
      type: "modality",
      value: "write",
    },
    "2026-10-31",
  );
  state = applyConversationAction(
    state,
    {
      ...at,
      type: "submit",
      value: turn.choices[0].accepted[0],
    },
    "2026-10-31",
  );
  state = applyConversationAction(state, { ...at, type: "next" }, "2026-10-31");
}
expect(state.active!.complete).toBe(true);
expect(getConversationWeekSummary(state, "2026-11-05").status).toBe("waiting");
expect(getConversationWeekSummary(state, "2026-11-06")).toMatchObject({
  status: "ready",
  availableDay: "2026-11-06",
  daysRemaining: 0,
});
```

The test must advance using the public reducer and content choices; inserting a fabricated completed session would not verify the lifecycle. `getConversationStats` and `getConversationWeekSummary` are derived views, never writable achievement payloads.

## 3. Strict import and isolated Progress 11 migration

- [x] Write RED tests that import a legal v10 save while preserving source bytes, including nondefault profile keys and old practice/harbor records.
- [x] Introduce v11 canonical/default and named-profile keys, read v10 before older fallbacks, and preserve all original keys. A corrupt v11 source remains visible as an error instead of silently loading v10.
- [x] Parse conversation history by replaying known choices from the initial catalog context. Reject unknown IDs, impossible nodes/slots, invalid dates, unsafe keys, oversized text and inconsistent feedback/complete states.
- [x] Test active-session, first-day, follow-up and bounded-history save/backup round trips. Include a case where ordinary history is trimmed while the fixed comparison remains readable.
- [x] Add conversation activity days only for actual response work, not opening a page or playing a sample. Preserve original XP semantics.
- [x] Run `npm test -- src/conversation/engine.test.ts src/conversation/state.test.ts` plus affected storage/validation/profile/learning-day tests.

## 4. Connected conversation UI and daily entry

- [x] Write RED component tests for carried context, changing partner text, hidden examples before challenge, unknown-response self-check, hint persistence, retry and complete transcript.
- [x] Render one current response task with a compact prior-conversation view; show what is being requested and the single feedback focus. Keep mobile primary controls readable and reachable.
- [x] Provide speak and quiet-write modes. Integrate existing `SpeakingRecorder` and explicit `saveRecording(profileId, input)`; stable task IDs include scenario/variant/session/turn so week samples can be found later.
- [x] Keep audio absence separate from learning history. Deleted/missing imported recordings must not prevent viewing comparison evidence or resuming practice.
- [x] Implement a serial action queue and retain the actual failed action. Save failure leaves draft and in-dialog retry available; successful retry must not double-submit.
- [x] Register queue completion with `lingoquest:prepare-update` and stop audio/recognition/recording on suspension and navigation. Escape and exit wait for pending writes.
- [x] Mount a clear conversation entry on Today and a week-comparison view in the learner area. Preserve the old 12-unit entry and all legacy tools without duplicate competing main actions.
- [x] Test fresh/unfinished/complete states, focus trapping, profile switch, storage failure recovery and the app update barrier.

## 5. Optional transcription and complete offline narration

- [x] Write RED tests for unsupported browsers, explicit start, permission denial, no result, recognition error/end, manual edits and user confirmation before submit.
- [x] Add a separate optional transcription control with a short explanation that the browser may process audio through its recognition service. It must not silently start alongside local recording.
- [x] Associate callbacks with the current session/turn and abort on change, hide, unmount or update. Late results must not populate a new task or trigger submission.
- [x] Enumerate all materialized partner/reference lines through `getConversationNarration`; deduplicate and produce content-derived filenames. Verify no legal branch falls back merely because its audio was omitted.
- [x] Generate the bundled files, decode every file and check duration/non-silence. Add a build-time content/manifest/file check and include the media in the existing offline cache.
- [x] Verify playback cancellation, speech/recording exclusivity, offline sample completion and clear fallback messaging. Exercise actual packaged media in a browser with device speech disabled.

## 6. Integration and independent review

- [x] Root adds a persistence-required action hook/bridge, coordinates conversation suspension with every existing modal and keeps App files within the project size convention.
- [x] Add App integration tests: open the new entry, perform a branch, fail saving, recover without duplicate work, reload the same node and preserve an older learning record.
- [x] Review design compliance first: three real branches, specific feedback, held-out variants, day gate, stable evidence, usable phone controls and visible provenance.
- [x] Review correctness/security next: import replay, update queue, stale ASR/media callbacks, IDB profile isolation, missing audio, quota failures and version-key boundaries. Resolve all high-priority findings with regression tests.
- [x] Run `npm run test:coverage`, keeping new/affected modules at or above 80%; run the existing PWA and media checks and the new narration checks.

## 7. Production build, browser verification and release

- [x] Run `npm run build` after production code and media freeze. Record the produced release/cache hash; do not alter dist during browser tests.
- [x] Add and run `tests/e2e/conversation.spec.ts`: three scenarios through real UI, branch alternatives with remembered choices, draft reload, hint/source records, day +6 comparison, v10 migration, profile isolation, save recovery, recording association and offline sample/dialogue.
- [x] Run complete `npm run test:e2e`; adapt old navigation selectors only where the intended UI moved, without dropping existing behavior assertions.
- [x] Capture and inspect desktop/phone Today, conversation, feedback, week comparison and recording controls. Ensure fixed navigation does not obscure the captured interaction area.
- [x] Update README, learning roadmap, deployment runbook and deployment-package note with actual capability, source labels, local data limits and first-cache requirements. Pending release measurements remain explicitly marked; final release evidence is a separate step below.
- [x] Package v0.12.0, upload the new static release to `ssh tengxun`, compare archive checksum and atomically activate while retaining v0.11 (`535dbc73c9daad9e`) as rollback target. Do not change unrelated Docker/certificate resources.
- [x] Verify trusted public HTTPS, index/SW hash, audio Range, and core mobile/offline flows at the original IP. Public first-cache tests use the existing deployed timeout budget while retaining strict playback assertions.
- [x] Record exact final test results, release ID, checksum, rollback target and known limits. Report only checks actually completed.

## Post-release observation — not simulated completion

- [ ] Verify actual iOS/Android installation, microphone/recognition permission acceptance and denial, backgrounding, playback and file downloads.
- [ ] Collect seven days of real use and paired comparable recordings. Review prompt dependence, ability to handle a changed situation, misunderstandings and participant comments.
- [ ] Adjust difficulty, feedback and follow-up scheduling from that evidence. Automatic browser tests and altered test dates do not establish learning gains.
