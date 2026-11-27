import {
  createConversationContext,
  getConversationScenario,
  getConversationTurn,
} from "./content";
import type {
  ConversationAction,
  ConversationFeedback,
  ConversationSession,
  ConversationState,
  ConversationStats,
  ConversationWeekSummary,
} from "./types";
export const MAX_CONVERSATION_HISTORY = 30;
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function conversationToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function isConversationDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export function addConversationDays(day: string, amount: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}
export function normalizeConversationAnswer(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function createConversationState(): ConversationState {
  return {
    sequence: 0,
    active: null,
    history: [],
    week: null,
    practiceDays: [],
  };
}
export function getCurrentConversationTurn(session: ConversationSession) {
  return session.complete
    ? null
    : getConversationTurn(
        session.scenarioId,
        session.variant,
        session.nodeId,
        session.slots,
      );
}
export function getConversationStats(
  session: ConversationSession,
): ConversationStats {
  return {
    turns: session.turns.length,
    withoutHints: session.turns.filter((t) => t.hints === 0).length,
    selfChecks: session.turns.filter((t) => t.source === "self").length,
    textChecks: session.turns.filter((t) => t.source === "text").length,
    transcribed: session.turns.filter((t) => t.source === "transcript").length,
    retries: session.turns.reduce((n, t) => n + t.retries, 0),
    speaking: session.turns.filter((t) => t.modality === "speak").length,
  };
}
export function getConversationWeekSummary(
  state: ConversationState,
  day = conversationToday(),
): ConversationWeekSummary {
  const baseline = state.week?.baseline ?? null,
    followup = state.week?.followup ?? null;
  const availableDay = state.week
    ? addConversationDays(state.week.startedDay, 6)
    : null;
  const daysRemaining =
    availableDay && isConversationDay(day)
      ? Math.max(
          0,
          Math.ceil(
            (Date.parse(`${availableDay}T12:00:00Z`) -
              Date.parse(`${day}T12:00:00Z`)) /
              86400000,
          ),
        )
      : 0;
  const status = followup
    ? "complete"
    : baseline
      ? daysRemaining
        ? "waiting"
        : "ready"
      : state.active?.kind === "baseline" && !state.active.complete
        ? "baseline-in-progress"
        : "not-started";
  return {
    status,
    availableDay,
    daysRemaining,
    baseline,
    followup,
    baselineStats: baseline ? getConversationStats(baseline) : null,
    followupStats: followup ? getConversationStats(followup) : null,
  };
}
function begin(
  state: ConversationState,
  action: Extract<ConversationAction, { type: "start" }>,
  day: string,
): ConversationState {
  if (
    (state.active && !state.active.complete) ||
    state.sequence >= 1_000_000 ||
    !getConversationScenario(action.scenarioId) ||
    !["practice", "baseline", "followup"].includes(action.kind)
  )
    return state;
  if (action.kind === "baseline" && state.week) return state;
  if (
    action.kind === "followup" &&
    (!state.week ||
      state.week.followup ||
      state.week.baseline.scenarioId !== action.scenarioId ||
      day < addConversationDays(state.week.startedDay, 6))
  )
    return state;
  const { nodeId, slots } = createConversationContext(
    action.scenarioId,
    action.kind,
  );
  const active: ConversationSession = {
    id: state.sequence + 1,
    scenarioId: action.scenarioId,
    variant: action.kind,
    kind: action.kind,
    day,
    completedDay: null,
    nodeId,
    slots: { ...slots },
    modality: "speak",
    draft: "",
    hints: action.kind === "practice" ? 2 : 0,
    retries: 0,
    feedback: null,
    turns: [],
    recordings: [],
    complete: false,
  };
  return { ...state, sequence: active.id, active };
}
function feedback(
  state: ConversationState,
  value: ConversationFeedback,
): ConversationState {
  return {
    ...state,
    active: { ...state.active!, feedback: value },
    practiceDays: [...new Set([...state.practiceDays, value.day])].sort(),
  };
}
function finishStep(state: ConversationState, day: string): ConversationState {
  const session = state.active!,
    fb = session.feedback!,
    turn = getCurrentConversationTurn(session);
  if (fb?.status !== "accepted" || !turn) return state;
  const choice = turn.choices.find((c) => c.id === fb.choiceId);
  if (!choice) return state;
  const complete = choice.next === null;
  const entry = {
    nodeId: turn.id,
    partner: turn.partner,
    response: fb.response,
    choiceId: choice.id,
    source: fb.source,
    modality: fb.modality,
    hints: fb.hints,
    retries: session.retries,
    day: fb.day,
  };
  const active: ConversationSession = {
    ...session,
    nodeId: choice.next ?? session.nodeId,
    slots: { ...session.slots, ...choice.updates },
    draft: "",
    hints: 0,
    retries: 0,
    feedback: null,
    turns: [...session.turns, entry],
    complete,
    completedDay: complete ? day : null,
  };
  if (!complete) return { ...state, active };
  const week =
    session.kind === "baseline"
      ? { startedDay: day, baseline: active, followup: null }
      : session.kind === "followup"
        ? { ...state.week!, followup: active }
        : state.week;
  return {
    ...state,
    active,
    week,
    history: [...state.history, active].slice(-MAX_CONVERSATION_HISTORY),
  };
}
export function applyConversationAction(
  state: ConversationState,
  action: ConversationAction,
  day = conversationToday(),
): ConversationState {
  if (
    !action ||
    !isConversationDay(day) ||
    day < (state.practiceDays.at(-1) ?? "") ||
    day < (state.active?.completedDay ?? state.active?.day ?? "")
  )
    return state;
  if (action.type === "start") return begin(state, action, day);
  const session = state.active;
  if (
    !session ||
    session.complete ||
    action.sessionId !== session.id ||
    action.nodeId !== session.nodeId
  )
    return state;
  const turn = getCurrentConversationTurn(session);
  if (!turn) return state;
  const set = (patch: Partial<ConversationSession>) => ({
    ...state,
    active: { ...session, ...patch },
  });
  if (action.type === "recording") {
    if (
      session.modality !== "speak" ||
      typeof action.recordingId !== "string" ||
      !UUID.test(action.recordingId)
    )
      return state;
    return set({
      recordings: [
        ...session.recordings.filter((r) => r.nodeId !== session.nodeId),
        { nodeId: session.nodeId, recordingId: action.recordingId },
      ],
    });
  }
  if (action.type === "next") return finishStep(state, day);
  if (action.type === "retry")
    return session.feedback
      ? set({
          feedback: null,
          hints: Math.max(session.hints, session.feedback.hints, 2) as 2,
          retries: Math.min(99, session.retries + 1),
        })
      : state;
  if (action.type === "assess") {
    if (session.feedback?.status !== "unverified") return state;
    const choice = turn.choices.find((c) => c.id === action.choiceId);
    if (!choice) return state;
    return feedback(state, {
      ...session.feedback,
      status: "accepted",
      choiceId: choice.id,
      source: "self",
      hints: 2,
      message: `按你的确认，${choice.labelZh}。`,
      day,
    });
  }
  if (session.feedback) return state;
  if (action.type === "draft")
    return typeof action.value === "string" && action.value.length <= 500
      ? set({ draft: action.value })
      : state;
  if (action.type === "modality")
    return ["write", "speak"].includes(action.value)
      ? set({ modality: action.value })
      : state;
  if (action.type === "hint")
    return [1, 2].includes(action.level)
      ? set({ hints: Math.max(session.hints, action.level) as 1 | 2 })
      : state;
  if (action.type === "spoken") {
    if (
      session.modality !== "speak" ||
      !["met", "retry", "unsure"].includes(action.assessment)
    )
      return state;
    const choice = turn.choices.find((c) => c.id === action.choiceId);
    if (action.assessment === "met" && !choice) return state;
    return feedback(state, {
      status: action.assessment === "met" ? "accepted" : "retry",
      message:
        action.assessment === "met"
          ? `按你的确认，${choice!.labelZh}。`
          : turn.focus,
      response: "",
      choiceId: action.assessment === "met" ? choice!.id : null,
      source: "self",
      modality: "speak",
      hints: session.hints,
      day,
    });
  }
  if (action.type === "submit") {
    const value = action.value ?? session.draft,
      input = action.input ?? "typed";
    if (
      typeof value !== "string" ||
      value.length > 500 ||
      !value.trim() ||
      !["typed", "transcript"].includes(input) ||
      (input === "typed" && session.modality !== "write") ||
      (input === "transcript" && session.modality !== "speak")
    )
      return state;
    const matches = turn.choices.filter((c) =>
      c.accepted.some(
        (answer) =>
          normalizeConversationAnswer(answer) ===
          normalizeConversationAnswer(value),
      ),
    );
    const choice = matches.length === 1 ? matches[0] : null;
    return feedback(state, {
      status: choice ? "accepted" : "unverified",
      message: choice
        ? `已核对本题表达：${choice.labelZh}。`
        : `这句话暂时无法自动核对。${turn.focus}`,
      response: value,
      choiceId: choice?.id ?? null,
      source: input === "transcript" ? "transcript" : "text",
      modality: session.modality,
      hints: session.hints,
      day,
    });
  }
  return state;
}
