import { coachExpressions, getCoachExpression, getCoachTask } from "./content";
import {
  conversationToday,
  isConversationDay,
  normalizeConversationAnswer,
} from "../conversation/engine";
import {
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import type { ConversationState } from "../conversation/types";
import type {
  CoachAction,
  CoachState,
  CoachEvidence,
  CoachFeedback,
} from "./types";
export { getCoachLibrary, getDailyPlan } from "./library";
export { getCoachTask } from "./content";
export const MAX_COACH_EVIDENCE = 720,
  MAX_COACH_HISTORY = 60;
export function createCoachState(): CoachState {
  return {
    minutes: 10,
    sequence: 0,
    active: null,
    history: [],
    evidence: [],
    practiceDays: [],
  };
}
function addEvidence(state: CoachState, evidence: CoachEvidence): CoachState {
  if (state.evidence.some((x) => x.id === evidence.id)) return state;
  const protectedIds = new Set(state.history.map((x) => `r:${x.id}`));
  const all = [...state.evidence, evidence].sort((a, b) =>
    a.day.localeCompare(b.day),
  );
  const protectedEntries = all.filter((x) => protectedIds.has(x.id));
  const others = all
    .filter((x) => !protectedIds.has(x.id))
    .slice(-(MAX_COACH_EVIDENCE - protectedEntries.length));
  const retained = new Set([...protectedEntries, ...others].map((x) => x.id));
  return { ...state, evidence: all.filter((x) => retained.has(x.id)) };
}
export function ingestConversationEvidence(
  state: CoachState,
  conversation: ConversationState,
): CoachState {
  const sessions = [
    ...conversation.history,
    conversation.week?.baseline,
    conversation.week?.followup,
    conversation.active,
  ].filter((x) => x != null);
  let next = state;
  for (const session of sessions) {
    let context = createConversationContext(
      session.scenarioId,
      session.variant,
    );
    for (const response of session.turns) {
      const turn = getConversationTurn(
        session.scenarioId,
        session.variant,
        context.nodeId,
        context.slots,
      );
      if (!turn) break;
      const choice = turn.choices.find((x) => x.id === response.choiceId);
      if (!choice) break;
      if (turn.expressionId && getCoachExpression(turn.expressionId))
        next = addEvidence(next, {
          id: `c:${session.id}:${response.nodeId}`,
          expressionId: turn.expressionId,
          context: session.scenarioId,
          day: response.day,
          source: response.source,
          modality: response.modality,
          hints: response.hints,
          retries: response.retries,
          response: response.response,
        });
      context = {
        nodeId: choice.next ?? "",
        slots: { ...context.slots, ...choice.updates },
      };
    }
  }
  return next;
}
function feedback(state: CoachState, value: CoachFeedback): CoachState {
  return {
    ...state,
    active: { ...state.active!, feedback: value },
    practiceDays: [...new Set([...state.practiceDays, value.day])].sort(),
  };
}
export function applyCoachAction(
  state: CoachState,
  action: CoachAction,
  day = conversationToday(),
): CoachState {
  if (!isConversationDay(day)) return state;
  if (action.type === "minutes")
    return [2, 10, 20].includes(action.value) && action.value !== state.minutes
      ? { ...state, minutes: action.value }
      : state;
  if (action.type === "start") {
    if ((state.active && !state.active.complete) || state.sequence >= 1_000_000)
      return state;
    const expression = getCoachExpression(
      action.expressionId ?? coachExpressions[0].id,
    );
    if (!expression) return state;
    const previous = state.evidence
      .filter((x) => x.expressionId === expression.id)
      .at(-1);
    const task =
      expression.tasks.find((x) => x.context !== previous?.context) ??
      expression.tasks[0];
    return {
      ...state,
      sequence: state.sequence + 1,
      active: {
        id: state.sequence + 1,
        expressionId: expression.id,
        taskId: task.id,
        day,
        completedDay: null,
        modality: "speak",
        draft: "",
        hints: 0,
        retries: 0,
        feedback: null,
        complete: false,
      },
    };
  }
  const s = state.active;
  if (!s || s.complete || action.sessionId !== s.id || day < s.day)
    return state;
  const task = getCoachTask(s.taskId)!;
  if (action.type === "draft")
    return typeof action.value === "string" &&
      action.value.length <= 500 &&
      !s.feedback
      ? { ...state, active: { ...s, draft: action.value } }
      : state;
  if (action.type === "modality")
    return !s.feedback && ["write", "speak"].includes(action.value)
      ? { ...state, active: { ...s, modality: action.value } }
      : state;
  if (action.type === "hint")
    return !s.feedback &&
      [1, 2].includes(action.level) &&
      action.level > s.hints
      ? { ...state, active: { ...s, hints: action.level } }
      : state;
  if (action.type === "retry")
    return s.feedback
      ? {
          ...state,
          active: {
            ...s,
            feedback: null,
            hints: Math.max(s.hints, 2) as 2,
            retries: Math.min(1000, s.retries + 1),
          },
        }
      : state;
  if (action.type === "next") {
    if (s.feedback?.status !== "accepted") return state;
    const complete = { ...s, complete: true, completedDay: day };
    return addEvidence(
      {
        ...state,
        active: complete,
        history: [...state.history, complete].slice(-MAX_COACH_HISTORY),
      },
      {
        id: `r:${s.id}`,
        expressionId: s.expressionId,
        context: task.context,
        day,
        source: s.feedback.source,
        modality: s.feedback.modality,
        hints: s.feedback.hints,
        retries: s.feedback.retries,
        response: s.feedback.response,
        taskId: task.id,
      },
    );
  }
  if (action.type === "spoken") {
    if (
      !["met", "retry", "unsure"].includes(action.assessment) ||
      s.feedback?.status === "accepted" ||
      s.feedback?.status === "retry"
    )
      return state;
    const assisted =
      s.modality === "write" || s.feedback?.status === "unverified";
    return feedback(state, {
      status:
        action.assessment === "met"
          ? "accepted"
          : action.assessment === "retry"
            ? "retry"
            : "unverified",
      message:
        action.assessment === "met"
          ? "已按你的自查记录，可以继续。"
          : task.focus,
      response: s.feedback?.response ?? (s.draft || "口述后自查"),
      source: "self",
      modality: s.modality,
      hints: assisted ? 2 : s.hints,
      retries: s.retries,
      day,
    });
  }
  if (action.type === "submit") {
    if (s.feedback) return state;
    const input = action.input ?? "typed";
    if (
      (input !== "typed" && input !== "transcript") ||
      (input === "typed" && s.modality !== "write") ||
      (input === "transcript" && s.modality !== "speak")
    )
      return state;
    const value = action.value ?? s.draft;
    if (typeof value !== "string" || !value.trim() || value.length > 500)
      return state;
    const matches = task.accepted.some(
      (x) =>
        normalizeConversationAnswer(x) === normalizeConversationAnswer(value),
    );
    return feedback(
      { ...state, active: { ...s, draft: value } },
      {
        status: matches ? "accepted" : "unverified",
        message: matches
          ? "这句表达符合本题范例。"
          : `这句暂时无法自动核对。${task.focus}`,
        response: value,
        source: input === "transcript" ? "transcript" : "text",
        modality: s.modality,
        hints: s.hints,
        retries: s.retries,
        day,
      },
    );
  }
  return state;
}
