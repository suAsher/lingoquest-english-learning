import {
  createConversationContext,
  getConversationScenario,
  getConversationTurn,
} from "./content";
import {
  addConversationDays,
  applyConversationAction,
  createConversationState,
  isConversationDay,
  MAX_CONVERSATION_HISTORY,
  normalizeConversationAnswer,
  UUID,
} from "./engine";
import type {
  ConversationFeedback,
  ConversationResponse,
  ConversationSession,
  ConversationState,
} from "./types";
const invalid = (): never => {
  throw new Error("连续对话存档格式无效，原记录未被修改。");
};
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const string = (v: unknown, max = 500): v is string =>
  typeof v === "string" && v.length <= max;
function canonical(v: unknown): unknown {
  return Array.isArray(v)
    ? v.map(canonical)
    : record(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, canonical(v[k])]),
        )
      : v;
}
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
function safe(v: unknown, depth = 0): boolean {
  if (depth > 15) return false;
  if (Array.isArray(v)) return v.every((x) => safe(x, depth + 1));
  if (record(v))
    return (
      (Object.getPrototypeOf(v) === Object.prototype ||
        Object.getPrototypeOf(v) === null) &&
      Object.entries(v).every(
        ([k, x]) =>
          !["__proto__", "prototype", "constructor"].includes(k) &&
          safe(x, depth + 1),
      )
    );
  return v === null || ["string", "number", "boolean"].includes(typeof v);
}
function checkResponse(
  v: unknown,
  turn: NonNullable<ReturnType<typeof getConversationTurn>>,
  day: string,
  minHints: number,
): ConversationResponse {
  if (
    !record(v) ||
    v.nodeId !== turn.id ||
    v.partner !== turn.partner ||
    !string(v.response) ||
    !integer(v.hints, minHints, 2) ||
    !integer(v.retries, 0, 99) ||
    !isConversationDay(v.day) ||
    v.day < day ||
    !["speak", "write"].includes(String(v.modality)) ||
    !["text", "transcript", "self"].includes(String(v.source))
  )
    return invalid();
  const choice = turn.choices.find((c) => c.id === v.choiceId);
  if (!choice) return invalid();
  const matches = turn.choices.filter((c) =>
    c.accepted.some(
      (a) =>
        normalizeConversationAnswer(a) ===
        normalizeConversationAnswer(v.response as string),
    ),
  );
  if (v.retries > 0 && v.hints !== 2) return invalid();
  if (
    v.source === "text" &&
    (v.modality !== "write" ||
      matches.length !== 1 ||
      matches[0].id !== choice.id)
  )
    return invalid();
  if (
    v.source === "transcript" &&
    (v.modality !== "speak" ||
      matches.length !== 1 ||
      matches[0].id !== choice.id)
  )
    return invalid();
  // An answer self-checked before the accepted phrases expanded may now
  // match its original branch. Preserve the self-check and its hint count.
  if (
    v.source === "self" &&
    (v.response === ""
      ? v.modality !== "speak"
      : v.hints !== 2 || (matches.length === 1 && matches[0].id !== choice.id))
  )
    return invalid();
  return {
    nodeId: turn.id,
    partner: turn.partner,
    response: v.response,
    choiceId: choice.id,
    source: v.source as ConversationResponse["source"],
    modality: v.modality as "write" | "speak",
    hints: v.hints as 0 | 1 | 2,
    retries: v.retries,
    day: v.day,
  };
}
function readFeedback(
  raw: unknown,
  session: ConversationSession,
): ConversationFeedback | null {
  if (raw === null) return null;
  if (
    !record(raw) ||
    !["accepted", "retry", "unverified"].includes(String(raw.status)) ||
    !["text", "transcript", "self"].includes(String(raw.source)) ||
    !isConversationDay(raw.day) ||
    raw.day < (session.turns.at(-1)?.day ?? session.day) ||
    !string(raw.response) ||
    raw.modality !== session.modality ||
    !integer(raw.hints, session.hints, 2) ||
    !string(raw.message, 1000)
  )
    return invalid();
  let state: ConversationState = {
    ...createConversationState(),
    sequence: session.id,
    active: session,
  };
  const at = { sessionId: session.id, nodeId: session.nodeId };
  if (raw.source === "self" && raw.response === "") {
    state = applyConversationAction(
      state,
      {
        ...at,
        type: "spoken",
        assessment: raw.status === "accepted" ? "met" : "unsure",
        choiceId: typeof raw.choiceId === "string" ? raw.choiceId : undefined,
      },
      raw.day,
    );
  } else {
    state = applyConversationAction(
      state,
      {
        ...at,
        type: "submit",
        value: raw.response,
        input: raw.modality === "speak" ? "transcript" : "typed",
      },
      raw.day,
    );
    if (raw.source === "self") {
      // Replay a saved self-check at the same node even when the current
      // matcher recognizes that choice. The full feedback must still agree.
      const active = state.active;
      const feedback = active?.feedback;
      if (
        active &&
        feedback?.status === "accepted" &&
        feedback.choiceId === raw.choiceId
      ) {
        state = {
          ...state,
          active: {
            ...active,
            feedback: { ...feedback, status: "unverified", choiceId: null },
          },
        };
      }
      state = applyConversationAction(
        state,
        { ...at, type: "assess", choiceId: String(raw.choiceId) },
        raw.day,
      );
    }
  }
  return equal(state.active?.feedback, raw)
    ? state.active!.feedback
    : invalid();
}
function readSession(v: unknown): ConversationSession {
  if (
    !record(v) ||
    !integer(v.id, 1, 1_000_000) ||
    !getConversationScenario(v.scenarioId as never) ||
    !["practice", "baseline", "followup"].includes(String(v.kind)) ||
    v.variant !== v.kind ||
    !isConversationDay(v.day) ||
    typeof v.complete !== "boolean" ||
    !string(v.nodeId, 80) ||
    !record(v.slots) ||
    !string(v.draft) ||
    !["speak", "write"].includes(String(v.modality)) ||
    !integer(v.hints, 0, 2) ||
    !integer(v.retries, 0, 99) ||
    !Array.isArray(v.turns) ||
    v.turns.length > 5 ||
    !Array.isArray(v.recordings) ||
    v.recordings.length > 5
  )
    return invalid();
  if (
    v.complete
      ? !isConversationDay(v.completedDay) ||
        v.completedDay < v.day ||
        v.turns.length < 3 ||
        v.feedback !== null ||
        v.draft !== "" ||
        v.hints !== 0 ||
        v.retries !== 0
      : v.completedDay !== null
  )
    return invalid();
  const initial = createConversationContext(
    v.scenarioId as never,
    v.variant as never,
  );
  let slots = { ...initial.slots },
    nodeId = initial.nodeId,
    ended = false,
    previousDay = v.day;
  const turns: ConversationResponse[] = [];
  for (const item of v.turns) {
    if (ended) return invalid();
    const turn = getConversationTurn(
      v.scenarioId as never,
      v.variant as never,
      nodeId,
      slots,
    );
    if (!turn) return invalid();
    const response = checkResponse(
      item,
      turn,
      previousDay,
      v.kind === "practice" && turns.length === 0 ? 2 : 0,
    );
    const choice = turn.choices.find((c) => c.id === response.choiceId)!;
    slots = { ...slots, ...choice.updates };
    nodeId = choice.next ?? nodeId;
    ended = choice.next === null;
    previousDay = response.day;
    turns.push(response);
  }
  if (
    ended !== v.complete ||
    nodeId !== v.nodeId ||
    !equal(slots, v.slots) ||
    (v.complete && String(v.completedDay) < previousDay) ||
    (!v.complete &&
      v.kind === "practice" &&
      turns.length === 0 &&
      v.hints !== 2) ||
    (!v.complete && v.retries > 0 && v.hints !== 2)
  )
    return invalid();
  const allowedNodes = [
    ...turns.map((t) => t.nodeId),
    ...(!v.complete ? [nodeId] : []),
  ];
  const recordings = v.recordings.map((r) => {
    if (
      !record(r) ||
      typeof r.nodeId !== "string" ||
      !allowedNodes.includes(r.nodeId) ||
      typeof r.recordingId !== "string" ||
      !UUID.test(r.recordingId)
    )
      return invalid();
    return { nodeId: r.nodeId, recordingId: r.recordingId };
  });
  if (new Set(recordings.map((r) => r.nodeId)).size !== recordings.length)
    return invalid();
  const session: ConversationSession = {
    id: v.id,
    scenarioId: v.scenarioId as never,
    variant: v.variant as never,
    kind: v.kind as never,
    day: v.day,
    completedDay: v.completedDay as string | null,
    nodeId,
    slots,
    modality: v.modality as "write" | "speak",
    draft: v.draft,
    hints: v.hints as 0 | 1 | 2,
    retries: v.retries,
    feedback: null,
    turns,
    recordings,
    complete: v.complete,
  };
  const feedback = readFeedback(v.feedback, session);
  if (v.complete && turns.at(-1)?.modality !== v.modality) return invalid();
  return { ...session, feedback };
}
export function parseConversationState(raw: unknown): ConversationState {
  if (
    !safe(raw) ||
    !record(raw) ||
    !integer(raw.sequence, 0, 1_000_000) ||
    !Array.isArray(raw.history) ||
    raw.history.length > MAX_CONVERSATION_HISTORY ||
    !Array.isArray(raw.practiceDays) ||
    raw.practiceDays.length > 20000 ||
    raw.practiceDays.some((d) => !isConversationDay(d))
  )
    return invalid();
  const days = [...new Set(raw.practiceDays as string[])].sort();
  if (!equal(days, raw.practiceDays)) return invalid();
  const active = raw.active === null ? null : readSession(raw.active);
  const history = raw.history.map(readSession);
  if (
    raw.sequence === 0
      ? active !== null ||
        history.length > 0 ||
        days.length > 0 ||
        raw.week !== null
      : !active || active.id !== raw.sequence
  )
    return invalid();
  const completed = raw.sequence - (active && !active.complete ? 1 : 0);
  if (history.length !== Math.min(MAX_CONVERSATION_HISTORY, completed))
    return invalid();
  for (let i = 0; i < history.length; i++) {
    const entry = history[i];
    if (
      !entry.complete ||
      entry.id !== completed - history.length + i + 1 ||
      (i > 0 && entry.day < history[i - 1].completedDay!) ||
      (active && active.id === entry.id && !equal(active, entry))
    )
      return invalid();
  }
  if (
    active &&
    !active.complete &&
    history.at(-1) &&
    active.day < history.at(-1)!.completedDay!
  )
    return invalid();
  let week: ConversationState["week"] = null;
  if (raw.week !== null) {
    if (!record(raw.week) || !isConversationDay(raw.week.startedDay))
      return invalid();
    const baseline = readSession(raw.week.baseline),
      followup =
        raw.week.followup === null ? null : readSession(raw.week.followup);
    if (
      !baseline.complete ||
      baseline.kind !== "baseline" ||
      raw.week.startedDay !== baseline.completedDay ||
      baseline.id > raw.sequence
    )
      return invalid();
    if (
      followup &&
      (!followup.complete ||
        followup.kind !== "followup" ||
        followup.scenarioId !== baseline.scenarioId ||
        followup.day < addConversationDays(raw.week.startedDay, 6) ||
        followup.id <= baseline.id ||
        followup.id > raw.sequence)
    )
      return invalid();
    for (const snapshot of [baseline, followup].filter(
      Boolean,
    ) as ConversationSession[]) {
      const saved = history.find((h) => h.id === snapshot.id);
      if (saved && !equal(saved, snapshot)) return invalid();
    }
    week = { startedDay: raw.week.startedDay, baseline, followup };
  }
  for (const entry of [...history, ...(active ? [active] : [])]) {
    if (
      entry.kind === "baseline" &&
      (entry.complete ? !week || entry.id !== week.baseline.id : week !== null)
    )
      return invalid();
    if (
      entry.kind === "followup" &&
      (!week ||
        entry.scenarioId !== week.baseline.scenarioId ||
        entry.day < addConversationDays(week.startedDay, 6) ||
        (entry.complete
          ? entry.id !== week.followup?.id
          : week.followup !== null))
    )
      return invalid();
  }
  for (const session of [
    ...history,
    ...(active ? [active] : []),
    ...(week ? [week.baseline, ...(week.followup ? [week.followup] : [])] : []),
  ]) {
    if (
      session.turns.some((t) => !days.includes(t.day)) ||
      (session.feedback && !days.includes(session.feedback.day))
    )
      return invalid();
  }
  return { sequence: raw.sequence, active, history, week, practiceDays: days };
}
