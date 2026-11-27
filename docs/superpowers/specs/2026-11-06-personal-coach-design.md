# Personal daily English coach — v0.13 design

## Approved outcome

On 2026-11-06 the user accepted the recommendation to build a personal daily practice route, an expression review library, and a larger set of connected everyday conversations, then requested implementation, upgrade, deployment and verification. This is the approved next release, not an instruction to implement every longer-term roadmap item at once.

The learner should open Today, understand one useful next action, finish a bounded amount of practice, and return later to use the same communicative expression in another situation. The release expands the three connected conversations to twelve. Existing courses, games, recordings, profiles and backups remain available.

The design follows the user's standing constraints: beginner-friendly Chinese guidance, practical spoken English as the main purpose, engaging but useful activities, no new paid API or account service, and the existing installable PWA at `https://111.230.113.212/`.

## Product decisions

1. Personalization uses actual local practice records and an authored catalog. It does not claim to infer proficiency from unverified speech, a recording, a page visit or video playback.
2. The learner chooses a small daily budget of **2, 10 or 20 minutes**. These are approximate practice sizes, not a stopwatch or a pass condition.
3. A daily route contains a bounded number of expression tasks and connected conversations. Completed work is not replaced with an endless new queue on refresh.
4. Twelve communicative purposes organize the expression library. They are not twelve words, a vocabulary-size estimate, or a certified ability scale.
5. New conversations introduce useful tasks and changing conditions, including clarification, reasons, comparison and repair of misunderstandings. Every path must carry the learner's earlier choice forward.
6. The existing first/seventh-day comparison remains a single fixed pair. Rolling weekly exams are deferred until fresh held-out content and real first-week evidence justify them.
7. The app remains a PWA. Open-ended AI conversation, automatic pronunciation scoring, accounts/cloud sync, native store releases and exam banks are outside this release.

## Daily experience

Today leads with the personal daily route. The main action resumes unfinished work before starting something else. The route explains its recommendation in plain language, such as an expression that previously needed help or an opportunity to use an expression in a different context.

| Budget     | Suggested daily work                                 |
| ---------- | ---------------------------------------------------- |
| 2 minutes  | One expression task                                  |
| 10 minutes | One expression task and one connected conversation   |
| 20 minutes | Two expression tasks and two connected conversations |

Existing tasks retain their progress when the daily budget changes. The route counts actual completed tasks for the local calendar day; draft changes, hints, retries, duplicate submissions, playback and simply opening a task do not complete daily work. Increasing the budget may expose additional work; lowering it does not erase completed work.

Recommendations use stable ordering and stable task identities. Refreshing the same state cannot change the recommendation. Once today's target is reached, the route shows completion and optional independent exploration. It does not suggest that finishing the route establishes fluency or requires a streak.

The twelve-scene catalog is a secondary, expandable choice. The older twelve foundation units remain discoverable in their existing section. The learner should not encounter three competing primary calls to action on the first phone screen.

## Expression catalog and evidence

The catalog uses these stable purpose identifiers:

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

Each catalog entry provides a Chinese purpose, representative English expressions, a concrete communication check, and at least two review prompts in genuinely different contexts. Prompt identity and context are stable. A prompt includes enough situation information to make the expected response understandable without guessing the author's intention.

Each reachable conversation turn has an `expressionId` annotation. The public content type may retain an optional field for compatibility, while catalog integrity tests require all released turns to be annotated. Annotation is metadata: the original three scenes keep their node IDs, choice IDs, slots, English partner text and accepted phrases unchanged, so saved v11 traces still replay correctly.

The expression library distinguishes evidence rather than collapsing it into a mastery score:

- A completed response shows that the learner worked with that expression purpose.
- A response after a hint or explicit comparison retains the help marker.
- A response without a hint retains that fact, along with whether it was typed, confirmed transcription, or spoken self-check.
- A later response in a different context can be shown as cross-context practice. Its date, source and help level remain visible.
- A recording is a user-saved sample. It does not independently establish that the expression was correct or spoken fluently.

No automatic "heard/understood" evidence is invented from audio playback or migrated response traces. Existing records can seed only facts that they actually contain. An unmatched text answer is **待确认**, not a measured error. A self-check result remains explicitly self-reported.

Recommendations may prioritize a learner's explicit difficulty, hints and retries, or an expression due for another attempt. Their explanation must identify the record used; it must not label the learner's global English level.

## Expression review

A review presents a concrete new situation and one communication goal. It supports quiet typing and spoken self-check, with optional local recording for playback. Example expressions are initially hidden; showing help is recorded. Text matching is finite and authored. Unmatched wording asks the learner to compare the intended meaning before it can become a confirmed self-check result.

The learner can retry, pause and resume the same prompt. Feedback focuses on one actionable information point. The task must retain its draft, input mode, highest help level, retries and feedback provenance. One completed task creates one evidence record; double clicks, reloads and import round trips cannot create duplicate practice evidence.

Review selection prefers a different context when another authored context is available. Same-day repetition may be useful practice but cannot be presented as delayed retention. A future review interval is local scheduling advice, not a claim that an expression is permanently mastered.

## State and persistence contract

`Progress` advances from version 11 to version 12 and gains a `coach` state. The default and named-profile keys move to v12. Reads try v11 before older sources; writes never alter old v11–v1 bytes. A malformed v12 save must not silently fall back to old progress.

The coach domain owns the minute preference, expression evidence, review scheduling, active review state and daily completion inputs. Its reducer is pure and immutable. A strict parser validates catalog IDs, source/mode combinations, dates, prompt identity, bounds and transition consistency, rejecting malformed or oversized imports.

The frozen state shape is `CoachState { minutes, sequence, active, history, evidence, practiceDays }`. Review history retains at most sixty sessions and the evidence view retains at most 720 recent entries. Expression stages and scheduling are derived from those retained facts rather than writable score/counter fields. The UI must describe this as a recent evidence view; it cannot imply a lifetime total or permanent mastery. The coach evidence collection is stored independently of the thirty-entry conversation history, so pruning an old conversation does not immediately remove its coach evidence.

`applyConversationToProgress` feeds completed response evidence into the coach only after an accepted `next` transition adds a real turn. The evidence identity includes the conversation session and node. Drafts, hints, feedback that has not been advanced, a recording attachment and duplicate `next` actions do not create extra completed evidence.

Migration seeds from the real turns that remain in v11 active/history/week records, deduplicating the same session/node appearing in more than one location. The legacy history keeps at most thirty completed conversations, so migration is described as importing retained records, not reconstructing all past learning. New durable coach state must not be continually rebuilt from that shrinking history or lose established evidence when old conversation history is trimmed.

Storage bounds and retention policy are explicit in the implementation and user-facing record view. All daily and evidence summaries derive from validated stored facts. Old XP, game victories, watched clips and collected vocabulary do not become new expression evidence.

All required learning transitions use the existing persistence-required update path. Failure leaves the current draft/task available and offers retry. Update activation, profile changes and exit must wait for pending required saves. A stale action cannot alter a newer prompt or another profile.

Optional recording storage failures remain separate from required learning-state failures. The learner can continue after an audio quota/storage error; an already-created audio ID is reused if only its progress reference needs retry. Local recordings stay in IndexedDB and are absent from learning JSON backups.

## Content and media

Twelve scenes each support practice, baseline and follow-up variants and complete in three to five response choices. A scene must have meaningful alternative paths and carry prior choices into later turns. All reachable paths must terminate and have a concrete communication focus. New content is original; it is not copied textbook text or a claim to provide a complete official course.

The expanded registry contains `cafe`, `directions`, `appointment`, `shopping`, `hotel`, `restaurant`, `transport`, `help`, `social`, `work`, `story` and `weekend`. The exact scene titles, opening nodes and resolver mapping remain the source of truth in `src/conversation/content.ts`. Content tests exhaustively traverse every scene/variant/choice path, validate expression annotations, and cover old-save compatibility.

Offline narration includes every reachable conversation partner/reference line and every expression-review partner/example line. Content-derived filenames keep existing audio paths stable. Generation uses the existing local macOS synthesis pipeline; every new file is decoded and checked for finite duration and audible signal. Production build checks source/manifest/file agreement before producing the service worker.

The first complete offline download becomes larger. Installation status must report actual cache readiness. Audio must play and finish with device speech disabled after a network disconnect, and the learner must be able to resume a persisted review and conversation offline. Generated speech is labelled as synthetic; this release does not introduce a human video library.

## Interface and integration boundaries

- `src/coach/`: catalog, types, engine, parser, derived daily route and expression review UI.
- `src/conversation/`: twelve-scene content, expression annotations and response-to-coach integration; existing conversation engine semantics stay intact.
- `src/learning/`: Progress 12 initialization, strict parsing, migration, key isolation and actual learning-day integration.
- App integration: Today route, expression-library entry, review overlay, profile/update suspension, navigation and persistence-required actions.
- Media scripts/player: catalog narration export, generation verification, content manifests and shared playback cancellation.

The frozen TypeScript data contract is in `src/coach/types.ts`. `CoachAction` supports minute preference, start, draft, mode, hint, typed/confirmed-transcript submit, spoken self-check, retry and next. In-session actions carry `sessionId`; the active session binds `expressionId` and `taskId`. The authored catalog exports `coachExpressions`, `getCoachExpression`, `getCoachTask` and `getCoachNarration`.

The required high-level query is `getDailyPlan(progress, day)`. Its `DailyCoachPlan` returns minute preference, day, completion, review/conversation targets and completed counts, optional next review and conversation with an explainable reason, and resume flags. It produces a deterministic bounded route from validated progress and a local calendar day; the view does not persist a fabricated completion flag.

## Release acceptance

1. A new learner can complete today's route and see a clear stopping point.
2. A returning learner resumes the exact unfinished review or conversation and receives an explainable next recommendation.
3. Hinted, unhinted, typed, transcribed and self-checked responses remain distinct across save, reload, migration and backup.
4. An expression is practised in another authored context without the app claiming unseen speech accuracy or a vocabulary-size increase.
5. Every path in all twelve scenes works; the original three traces remain loadable.
6. Default/named profiles migrate from v11 without changing original bytes; corrupt latest data is protected.
7. Required save failure is recoverable and cannot advance learning; optional audio failure cannot trap the learner.
8. New media decode and play offline, and the existing courses/games/update/install flows still pass regression.
9. Unit/integration coverage meets the repository's 80% thresholds; independent review has no unresolved P1/P2; browser and public checks record actual results.
10. Deploy to the existing HTTPS IP with a verified archive and atomic activation, retaining v0.12 release `4fd0a654321b657b` for rollback.

Real iOS/Android microphone/installation behaviour and a week of real learning remain separate observations. Browser emulation, fake dates and synthetic test microphones do not establish those outcomes.
