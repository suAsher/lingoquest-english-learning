import { answerKey } from "../study/answer-key";
import { getPracticeUnit, practiceUnits } from "./content";
import type { PracticeUnit } from "./content-types";
import type {
  PracticeAction,
  PracticeAttempt,
  PracticeFeedback,
  PracticeModality,
  PracticeReview,
  PracticeSession,
  PracticeState,
  PracticeStep,
} from "./types";

export const MAX_PRACTICE_ATTEMPTS = 500;
export const practiceToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const isPracticeDay = (day: unknown): day is string =>
  typeof day === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day + "T12:00:00Z")) &&
  new Date(day + "T12:00:00Z").toISOString().slice(0, 10) === day;
export const createPracticeState = (): PracticeState => ({
  sequence: 0,
  attemptSequence: 0,
  active: null,
  attempts: [],
  completed: {},
  reviews: {},
  exposures: {},
  practiceDays: [],
});
export const getSessionStep = (
  session: PracticeSession,
): PracticeStep | undefined =>
  session.complete ? undefined : session.steps[session.index];
export const practiceReviewKey = (
  phraseId: string,
  modality: PracticeModality,
) => `${modality}:${phraseId}`;
/** Two typed answers count as the same when their keys match (see study/answer-key). */
export const normalizePracticeAnswer = (value: string) => answerKey(value);
export const getDuePractice = (
  state: PracticeState,
  day = practiceToday(),
): PracticeReview[] =>
  Object.values(state.reviews)
    .filter((r) => r.due <= day)
    .sort((a, b) => a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
export const getRecommendedUnit = (state: PracticeState): PracticeUnit =>
  practiceUnits.find((u) => !state.completed[u.id]) ?? practiceUnits[0];
export function getPracticeSummary(state: PracticeState) {
  return {
    attempts: state.attempts.length,
    spoken: state.attempts.filter((a) => a.modality === "speak").length,
    independent: state.attempts.filter(
      (a) =>
        a.success === true &&
        a.hints === 0 &&
        (a.modality === "write" || a.modality === "speak"),
    ).length,
    retained: state.attempts.filter((a) => a.retained).length,
    completedUnits: Object.keys(state.completed).length,
    practicedUnits: new Set(state.attempts.map((a) => a.unitId)).size,
    latest: state.attempts.at(-1) ?? null,
  };
}

export function getUnitSteps(unit: PracticeUnit): PracticeStep[] {
  return [
    {
      id: `${unit.id}:listen`,
      kind: "listen",
      phraseId: unit.expressions[0].phraseId,
    },
    ...unit.guided.map((turn) => ({
      id: turn.id,
      kind: "guided" as const,
      phraseId: turn.phraseId,
      turn,
    })),
    ...unit.challenge.map((turn) => ({
      id: turn.id,
      kind: "challenge" as const,
      phraseId: turn.phraseId,
      turn,
    })),
  ];
}
function reviewSteps(
  unit: PracticeUnit,
  review: PracticeReview,
  day: string,
): PracticeStep[] {
  if (review.modality === "listen" || review.modality === "read")
    return getUnitSteps(unit).slice(0, 1);
  let kind: "transfer" | "challenge" | "guided" =
    review.lastDay < day ? "transfer" : "challenge";
  let turns = unit[kind].filter((t) => t.phraseId === review.phraseId);
  if (!turns.length && kind === "challenge") {
    kind = "guided";
    turns = unit.guided.filter((t) => t.phraseId === review.phraseId);
  }
  return turns
    .slice(0, 1)
    .map((turn) => ({ id: turn.id, kind, phraseId: turn.phraseId, turn }));
}
function start(
  state: PracticeState,
  action: Extract<PracticeAction, { type: "start" }>,
  day: string,
): PracticeState {
  if (state.sequence >= 1_000_000 || (state.active && !state.active.complete))
    return state;
  const mode = action.mode ?? "full";
  if (
    !["full", "quick", "review"].includes(mode) ||
    (action.modality !== undefined &&
      !["write", "speak"].includes(action.modality))
  )
    return state;
  const due = getDuePractice(state, day);
  const review = action.reviewKey
    ? state.reviews[action.reviewKey]
    : mode === "review"
      ? due.find((r) => !action.unitId || r.unitId === action.unitId)
      : mode === "quick" && !action.unitId
        ? due[0]
        : undefined;
  if (
    (action.reviewKey && (!review || mode === "full")) ||
    (mode === "review" && !review) ||
    (review && action.unitId && review.unitId !== action.unitId)
  )
    return state;
  const unit = getPracticeUnit(
    review?.unitId ?? action.unitId ?? getRecommendedUnit(state).id,
  );
  if (!unit) return state;
  const steps = review
    ? reviewSteps(unit, review, day)
    : mode === "full"
      ? getUnitSteps(unit)
      : unit.challenge.slice(0, 1).map((turn) => ({
          id: turn.id,
          kind: "challenge" as const,
          phraseId: turn.phraseId,
          turn,
        }));
  if (!steps.length) return state;
  const active: PracticeSession = {
    id: state.sequence + 1,
    unitId: unit.id,
    contentVersion: unit.version,
    mode,
    day,
    steps,
    index: 0,
    complete: false,
    modality:
      action.modality ?? (review?.modality === "write" ? "write" : "speak"),
    hintLevel: steps[0].kind === "guided" ? 2 : 0,
    subtitles: false,
    draft: "",
    feedback: null,
  };
  return { ...state, sequence: active.id, active };
}
function shift(day: string, offset: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
function addAttempt(
  state: PracticeState,
  attempt: Omit<PracticeAttempt, "id" | "retained">,
  feedback: PracticeFeedback,
): PracticeState {
  if (state.attemptSequence >= 10_000_000) return state;
  const key = practiceReviewKey(attempt.phraseId, attempt.modality),
    previous = state.reviews[key];
  const independent = attempt.success === true && attempt.hints === 0;
  const retained = Boolean(
    independent &&
    attempt.kind === "transfer" &&
    previous &&
    previous.attempts > 0 &&
    previous.streak > 0 &&
    previous.lastDay < attempt.day,
  );
  const streak = independent
    ? previous?.lastDay === attempt.day && previous.attempts > 0
      ? Math.max(1, previous.streak)
      : Math.min(4, (previous?.streak ?? 0) + 1)
    : 0;
  const repeatedToday =
    previous?.lastDay === attempt.day && previous.attempts > 0;
  const todayAttempts = state.attempts.filter(
    (a) =>
      a.phraseId === attempt.phraseId &&
      a.modality === attempt.modality &&
      a.day === attempt.day,
  ).length;
  const pauseUntilTomorrow =
    repeatedToday && (state.active!.mode === "review" || todayAttempts >= 2);
  const review: PracticeReview = {
    key,
    unitId: attempt.unitId,
    phraseId: attempt.phraseId,
    modality: attempt.modality,
    lastDay: attempt.day,
    due: shift(
      attempt.day,
      independent ? [0, 1, 3, 7, 14][streak] : pauseUntilTomorrow ? 1 : 0,
    ),
    streak,
    attempts: Math.min(10_000_000, (previous?.attempts ?? 0) + 1),
  };
  const speakingKey = practiceReviewKey(attempt.phraseId, "speak");
  const pendingSpeaking =
    attempt.modality === "write" && !state.reviews[speakingKey]
      ? {
          [speakingKey]: {
            ...review,
            key: speakingKey,
            modality: "speak" as const,
            due: attempt.day,
            streak: 0,
            attempts: 0,
          },
        }
      : {};
  const event: PracticeAttempt = {
    id: state.attemptSequence + 1,
    sessionId: attempt.sessionId,
    unitId: attempt.unitId,
    contentVersion: attempt.contentVersion,
    stepId: attempt.stepId,
    phraseId: attempt.phraseId,
    kind: attempt.kind,
    day: attempt.day,
    modality: attempt.modality,
    hints: attempt.hints,
    source: attempt.source,
    success: attempt.success,
    response: attempt.response,
    retained,
  };
  return {
    ...state,
    attemptSequence: event.id,
    attempts: [...state.attempts, event].slice(-MAX_PRACTICE_ATTEMPTS),
    reviews: { ...state.reviews, ...pendingSpeaking, [key]: review },
    exposures: { ...state.exposures, [attempt.phraseId]: attempt.day },
    practiceDays: [...new Set([...state.practiceDays, attempt.day])]
      .sort()
      .slice(-20000),
    active: { ...state.active!, feedback },
  };
}
function submit(
  state: PracticeState,
  action: Extract<PracticeAction, { type: "submit" }>,
  day: string,
): PracticeState {
  const session = state.active!,
    step = getSessionStep(session)!,
    unit = getPracticeUnit(session.unitId)!;
  if (session.feedback) return state;
  const value = action.value ?? session.draft;
  if (typeof value !== "string" || value.length > 500) return state;
  const listen = step.kind === "listen";
  if (listen && !unit.listen.options.includes(value)) return state;
  const assessment = action.assessment;
  if (
    !listen &&
    session.modality === "speak" &&
    !["met", "retry", "unsure"].includes(assessment ?? "")
  )
    return state;
  if (!listen && session.modality === "write" && !value.trim()) return state;
  const matched = listen
    ? value === unit.listen.answer
    : step.turn!.accepted.some(
        (v) => normalizePracticeAnswer(v) === normalizePracticeAnswer(value),
      );
  const source =
    listen || (session.modality === "write" && matched)
      ? "answer"
      : session.modality === "speak"
        ? "self"
        : "unverified";
  const success =
    source === "answer"
      ? matched
      : source === "self"
        ? assessment === "unsure"
          ? null
          : assessment === "met"
        : null;
  const feedback: PracticeFeedback = {
    source,
    success,
    needsAssessment: source === "unverified",
    message: listen
      ? unit.listen.explanation
      : success === true
        ? step.turn!.success
        : source === "unverified"
          ? "这句话还未自动核实。对照示例检查意思；未匹配不代表英语错误。"
          : step.turn!.focus,
  };
  return addAttempt(
    state,
    {
      sessionId: session.id,
      unitId: unit.id,
      contentVersion: unit.version,
      stepId: step.id,
      phraseId: step.phraseId,
      kind: step.kind,
      day,
      modality: listen
        ? session.subtitles
          ? "read"
          : "listen"
        : session.modality,
      hints: listen
        ? Math.max(session.hintLevel, session.subtitles ? 2 : 0)
        : session.hintLevel,
      source,
      success,
      response: listen || session.modality === "write" ? value : "",
    },
    feedback,
  );
}
function assess(
  state: PracticeState,
  action: Extract<PracticeAction, { type: "assess" }>,
  day: string,
): PracticeState {
  const session = state.active!,
    step = getSessionStep(session)!;
  if (
    !session.feedback?.needsAssessment ||
    !["met", "retry", "unsure"].includes(action.assessment)
  )
    return state;
  const success =
    action.assessment === "unsure" ? null : action.assessment === "met";
  const latest = state.attempts.at(-1)!;
  return addAttempt(
    { ...state, active: { ...session, hintLevel: 2 } },
    { ...latest, day, hints: 2, source: "self", success },
    {
      source: "self",
      success,
      needsAssessment: false,
      message: success ? step.turn!.success : step.turn!.focus,
    },
  );
}
/** All user actions preserve state identity when stale or invalid. */
export function applyPracticeAction(
  state: PracticeState,
  action: PracticeAction,
  day = practiceToday(),
): PracticeState {
  if (!isPracticeDay(day)) return state;
  if (action.type === "start") return start(state, action, day);
  if (action.type === "expose") {
    if (
      !practiceUnits.some((u) =>
        u.expressions.some((p) => p.phraseId === action.phraseId),
      )
    )
      return state;
    return state.exposures[action.phraseId] === day
      ? state
      : { ...state, exposures: { ...state.exposures, [action.phraseId]: day } };
  }
  const session = state.active,
    step = session ? getSessionStep(session) : undefined;
  if (
    !session ||
    !step ||
    action.sessionId !== session.id ||
    action.stepId !== step.id ||
    day < session.day
  )
    return state;
  if (action.type === "submit") return submit(state, action, day);
  if (action.type === "assess") return assess(state, action, day);
  if (action.type === "next") {
    if (!session.feedback || session.feedback.needsAssessment) return state;
    const complete = session.index + 1 === session.steps.length;
    const index = complete ? session.index : session.index + 1;
    return {
      ...state,
      completed:
        complete && session.mode === "full"
          ? { ...state.completed, [session.unitId]: day }
          : state.completed,
      active: {
        ...session,
        complete,
        index,
        hintLevel: session.steps[index].kind === "guided" ? 2 : 0,
        subtitles: false,
        draft: "",
        feedback: null,
      },
    };
  }
  if (action.type === "retry")
    return session.feedback
      ? {
          ...state,
          active: { ...session, feedback: null, draft: "", hintLevel: 2 },
        }
      : state;
  if (session.feedback) return state;
  if (action.type === "draft")
    return typeof action.value === "string" && action.value.length <= 500
      ? { ...state, active: { ...session, draft: action.value } }
      : state;
  if (action.type === "modality")
    return ["write", "speak"].includes(action.value)
      ? { ...state, active: { ...session, modality: action.value, draft: "" } }
      : state;
  if (action.type === "hint")
    return [1, 2].includes(action.level) && action.level > session.hintLevel
      ? { ...state, active: { ...session, hintLevel: action.level } }
      : state;
  if (action.type === "subtitles")
    return step.kind === "listen"
      ? { ...state, active: { ...session, subtitles: true, hintLevel: 2 } }
      : state;
  return state;
}
