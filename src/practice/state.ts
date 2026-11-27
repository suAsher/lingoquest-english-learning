import { getPracticeUnit, practiceUnits } from "./content";
import {
  getUnitSteps,
  isPracticeDay,
  MAX_PRACTICE_ATTEMPTS,
  normalizePracticeAnswer,
  practiceReviewKey,
} from "./engine";
import type {
  PracticeAttempt,
  PracticeModality,
  PracticeSession,
  PracticeState,
  PracticeStep,
} from "./types";

const invalid = (): never => {
  throw new Error("口语练习存档格式无效，原记录未被修改。");
};
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const int = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const str = (v: unknown, max = 500): v is string =>
  typeof v === "string" && v.length <= max;
const one = (v: unknown, values: unknown[]) => values.includes(v);
const directions = ["listen", "read", "write", "speak"];
const sources = ["answer", "self", "unverified"];
const phrases = new Set(
  practiceUnits.flatMap((u) => u.expressions.map((p) => p.phraseId)),
);
function safeTree(v: unknown, depth = 0): boolean {
  if (depth > 14) return false;
  if (Array.isArray(v)) return v.every((x) => safeTree(x, depth + 1));
  if (record(v))
    return (
      (Object.getPrototypeOf(v) === Object.prototype ||
        Object.getPrototypeOf(v) === null) &&
      Object.entries(v).every(
        ([k, x]) =>
          !["__proto__", "constructor", "prototype"].includes(k) &&
          safeTree(x, depth + 1),
      )
    );
  return v === null || ["string", "number", "boolean"].includes(typeof v);
}
const allSteps = (unitId: string) => {
  const u = getPracticeUnit(unitId);
  return u
    ? [
        ...getUnitSteps(u),
        ...u.transfer.map((turn) => ({
          id: turn.id,
          kind: "transfer" as const,
          phraseId: turn.phraseId,
          turn,
        })),
      ]
    : [];
};
function parseAttempt(
  v: unknown,
  max: number,
  sequence: number,
): PracticeAttempt {
  if (
    !record(v) ||
    !int(v.id, 1, max) ||
    !int(v.sessionId, 1, sequence) ||
    !str(v.unitId) ||
    !str(v.stepId) ||
    !str(v.phraseId)
  )
    return invalid();
  const unit = getPracticeUnit(v.unitId),
    step = allSteps(v.unitId).find(
      (s) =>
        s.id === v.stepId && s.kind === v.kind && s.phraseId === v.phraseId,
    );
  if (
    !unit ||
    v.contentVersion !== unit.version ||
    !step ||
    !isPracticeDay(v.day) ||
    !one(v.modality, directions) ||
    !int(v.hints, 0, 2) ||
    !one(v.source, sources) ||
    !one(v.success, [true, false, null]) ||
    !str(v.response) ||
    typeof v.retained !== "boolean"
  )
    return invalid();
  const listening = step.kind === "listen";
  if (
    listening !== one(v.modality, ["listen", "read"]) ||
    (v.modality === "read" && v.hints !== 2) ||
    (v.kind === "guided" && v.hints !== 2)
  )
    return invalid();
  if (v.source === "answer") {
    if (v.modality === "speak" || typeof v.success !== "boolean")
      return invalid();
    if (
      listening &&
      (!unit.listen.options.includes(v.response) ||
        v.success !== (v.response === unit.listen.answer))
    )
      return invalid();
    if (
      !listening &&
      (v.success !== true ||
        !step.turn!.accepted.some(
          (a) =>
            normalizePracticeAnswer(a) ===
            normalizePracticeAnswer(v.response as string),
        ))
    )
      return invalid();
  } else if (
    listening ||
    (v.source === "unverified" &&
      (v.modality !== "write" || v.success !== null)) ||
    (v.source === "self" && v.modality === "write" && v.hints !== 2)
  )
    return invalid();
  if (
    v.retained &&
    (v.kind !== "transfer" || v.hints !== 0 || v.success !== true)
  )
    return invalid();
  if (v.modality === "speak" && v.response !== "") return invalid();
  return {
    id: v.id,
    sessionId: v.sessionId,
    unitId: unit.id,
    contentVersion: unit.version,
    stepId: step.id,
    phraseId: step.phraseId,
    kind: step.kind,
    day: v.day,
    modality: v.modality as PracticeModality,
    hints: v.hints,
    source: v.source as PracticeAttempt["source"],
    success: v.success as boolean | null,
    response: v.response,
    retained: v.retained,
  };
}
function parseSession(
  v: unknown,
  state: PracticeState,
): PracticeSession | null {
  if (v === null) return state.sequence === 0 ? null : invalid();
  if (
    !record(v) ||
    !int(v.id, 1, state.sequence) ||
    v.id !== state.sequence ||
    !str(v.unitId)
  )
    return invalid();
  const unit = getPracticeUnit(v.unitId);
  if (
    !unit ||
    v.contentVersion !== unit.version ||
    !isPracticeDay(v.day) ||
    !one(v.mode, ["full", "quick", "review"]) ||
    !Array.isArray(v.steps) ||
    !v.steps.length ||
    v.steps.length > 20 ||
    !int(v.index, 0, v.steps.length - 1) ||
    typeof v.complete !== "boolean" ||
    !one(v.modality, ["write", "speak"]) ||
    !int(v.hintLevel, 0, 2) ||
    typeof v.subtitles !== "boolean" ||
    !str(v.draft)
  )
    return invalid();
  const canonical = allSteps(unit.id);
  const steps = v.steps.map((raw) => {
    if (!record(raw)) return invalid();
    const expected = canonical.find(
      (s) => s.id === raw.id && s.kind === raw.kind,
    );
    if (!expected || JSON.stringify(raw) !== JSON.stringify(expected))
      return invalid();
    return expected;
  });
  if (
    (v.mode === "full" &&
      JSON.stringify(steps) !== JSON.stringify(getUnitSteps(unit))) ||
    (v.mode !== "full" && steps.length !== 1)
  )
    return invalid();
  if (
    v.complete &&
    (v.index !== steps.length - 1 ||
      v.feedback !== null ||
      v.draft !== "" ||
      v.subtitles !== false)
  )
    return invalid();
  const current = steps[v.index];
  if (
    !v.complete &&
    ((current.kind === "guided" && v.hintLevel !== 2) ||
      (v.subtitles && current.kind !== "listen") ||
      (v.subtitles && v.hintLevel !== 2))
  )
    return invalid();
  let feedback: PracticeSession["feedback"] = null;
  if (v.feedback !== null) {
    if (
      !record(v.feedback) ||
      !one(v.feedback.source, sources) ||
      !one(v.feedback.success, [true, false, null]) ||
      !str(v.feedback.message, 1000) ||
      typeof v.feedback.needsAssessment !== "boolean"
    )
      return invalid();
    const a = state.attempts.at(-1);
    if (
      !a ||
      a.sessionId !== v.id ||
      a.stepId !== current.id ||
      a.source !== v.feedback.source ||
      a.success !== v.feedback.success ||
      v.feedback.needsAssessment !== (a.source === "unverified")
    )
      return invalid();
    feedback = {
      source: a.source,
      success: a.success,
      needsAssessment: v.feedback.needsAssessment,
      message: v.feedback.message,
    };
  }
  if (
    state.attempts.some(
      (a) =>
        a.sessionId === v.id &&
        (a.day < (v.day as string) ||
          a.unitId !== v.unitId ||
          !steps.some((s) => s.id === a.stepId)),
    )
  )
    return invalid();
  if (v.complete && v.mode === "full" && !state.completed[unit.id])
    return invalid();
  if (v.complete) {
    const last = state.attempts.at(-1);
    if (
      !last ||
      last.sessionId !== v.id ||
      last.stepId !== current.id ||
      last.source === "unverified"
    )
      return invalid();
  }
  return {
    id: v.id,
    unitId: unit.id,
    contentVersion: unit.version,
    mode: v.mode as PracticeSession["mode"],
    day: v.day,
    steps,
    index: v.index,
    complete: v.complete,
    modality: v.modality as "write" | "speak",
    hintLevel: v.hintLevel as 0 | 1 | 2,
    subtitles: v.subtitles,
    draft: v.draft,
    feedback,
  };
}
export function parsePracticeState(value: unknown): PracticeState {
  if (
    !safeTree(value) ||
    !record(value) ||
    !int(value.sequence, 0, 1_000_000) ||
    !int(value.attemptSequence, 0, 10_000_000) ||
    !Array.isArray(value.attempts) ||
    value.attempts.length > MAX_PRACTICE_ATTEMPTS ||
    !record(value.completed) ||
    Object.keys(value.completed).length > practiceUnits.length ||
    !record(value.reviews) ||
    Object.keys(value.reviews).length > phrases.size * 4 ||
    !record(value.exposures) ||
    Object.keys(value.exposures).length > phrases.size ||
    !Array.isArray(value.practiceDays) ||
    value.practiceDays.length > 20000 ||
    !value.practiceDays.every(isPracticeDay) ||
    new Set(value.practiceDays).size !== value.practiceDays.length
  )
    return invalid();
  const sequence = value.sequence,
    attemptSequence = value.attemptSequence;
  const attempts = value.attempts.map((a) =>
    parseAttempt(a, attemptSequence, sequence),
  );
  if (attempts.length !== Math.min(attemptSequence, MAX_PRACTICE_ATTEMPTS))
    return invalid();
  for (const [index, attempt] of attempts.entries()) {
    if (attempt.id !== attemptSequence - attempts.length + index + 1)
      return invalid();
    if (!attempt.retained) continue;
    const previous = attempts
      .slice(0, index)
      .reduce<
        PracticeAttempt | undefined
      >((last, a) => (a.phraseId === attempt.phraseId && a.modality === attempt.modality && a.contentVersion === attempt.contentVersion ? a : last), undefined);
    if (previous) {
      if (
        previous.day >= attempt.day ||
        previous.success !== true ||
        previous.hints !== 0
      )
        return invalid();
    } else if (
      attempts[0].id === 1 ||
      !value.practiceDays.some((day) => (day as string) < attempt.day)
    )
      return invalid();
  }
  if (
    attempts.some((a, i) => i > 0 && a.id <= attempts[i - 1].id) ||
    (attempts.length && attempts.at(-1)!.id !== attemptSequence) ||
    (!attempts.length && attemptSequence !== 0) ||
    attempts.some((a) => !(value.practiceDays as string[]).includes(a.day))
  )
    return invalid();
  const completed = Object.fromEntries(
    Object.entries(value.completed).map(([id, day]) => {
      if (
        !getPracticeUnit(id) ||
        !isPracticeDay(day) ||
        !(value.practiceDays as string[]).includes(day)
      )
        return invalid();
      return [id, day];
    }),
  );
  const exposures = Object.fromEntries(
    Object.entries(value.exposures).map(([id, day]) => {
      if (!phrases.has(id) || !isPracticeDay(day)) return invalid();
      return [id, day];
    }),
  );
  const reviews = Object.fromEntries(
    Object.entries(value.reviews).map(([key, r]) => {
      if (
        !record(r) ||
        !str(r.unitId) ||
        !str(r.phraseId) ||
        !one(r.modality, directions) ||
        r.key !== key ||
        key !== practiceReviewKey(r.phraseId, r.modality as PracticeModality) ||
        !isPracticeDay(r.due) ||
        !isPracticeDay(r.lastDay) ||
        r.due < r.lastDay ||
        !int(r.streak, 0, 4) ||
        !int(r.attempts, 0, 10_000_000) ||
        (r.attempts === 0 &&
          (r.modality !== "speak" || r.streak !== 0 || r.due !== r.lastDay)) ||
        !getPracticeUnit(r.unitId)?.expressions.some(
          (p) => p.phraseId === r.phraseId,
        ) ||
        !(value.practiceDays as string[]).includes(r.lastDay)
      )
        return invalid();
      return [
        key,
        {
          key,
          unitId: r.unitId,
          phraseId: r.phraseId,
          modality: r.modality as PracticeModality,
          lastDay: r.lastDay,
          due: r.due,
          streak: r.streak,
          attempts: r.attempts,
        },
      ];
    }),
  );
  if (
    attempts.some(
      (a) =>
        !reviews[practiceReviewKey(a.phraseId, a.modality)] ||
        !exposures[a.phraseId],
    )
  )
    return invalid();
  const result: PracticeState = {
    sequence,
    attemptSequence,
    attempts,
    completed,
    reviews,
    exposures,
    practiceDays: [...value.practiceDays] as string[],
    active: null,
  };
  return {
    sequence,
    attemptSequence,
    active: parseSession(value.active, result),
    attempts,
    completed,
    reviews,
    exposures,
    practiceDays: result.practiceDays,
  };
}
