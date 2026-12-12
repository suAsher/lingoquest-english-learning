import type {
  CoachEvidence,
  CoachFeedback,
  CoachSession,
  CoachState,
} from "./types";
import { getCoachExpression, getCoachTask } from "./content";
import { getConversationScenario } from "../conversation/content";
import {
  isConversationDay,
  normalizeConversationAnswer,
} from "../conversation/engine";
const INVALID = "表达练习存档格式无效，请保留备份后重试。";
function fail(): never {
  throw new Error(INVALID);
}
function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) fail();
  return v as Record<string, unknown>;
}
function integer(v: unknown, max = 1_000_000): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0 || v > max)
    fail();
  return v;
}
function text(v: unknown, max = 500): string {
  if (typeof v !== "string" || v.length > max) fail();
  return v;
}
function day(v: unknown): string {
  if (!isConversationDay(v)) fail();
  return v;
}
function member<T extends string | number>(
  v: unknown,
  values: readonly T[],
): T {
  if (!values.includes(v as T)) fail();
  return v as T;
}
function array(v: unknown, max: number): unknown[] {
  if (!Array.isArray(v) || v.length > max) fail();
  return v;
}
function feedback(raw: unknown, session: CoachSession): CoachFeedback | null {
  if (raw === null) return null;
  const v = object(raw),
    task = getCoachTask(session.taskId)!;
  const result: CoachFeedback = {
    status: member(v.status, ["accepted", "unverified", "retry"]),
    message: text(v.message, 800),
    response: text(v.response),
    source: member(v.source, ["text", "transcript", "self"]),
    modality: member(v.modality, ["write", "speak"]),
    hints: member(v.hints, [0, 1, 2]),
    retries: integer(v.retries, 1000),
    day: day(v.day),
  };
  if (
    result.day < session.day ||
    result.modality !== session.modality ||
    result.hints < session.hints ||
    result.retries !== session.retries ||
    !result.response.trim()
  )
    fail();
  if (
    (result.source === "text" && result.modality !== "write") ||
    (result.source === "transcript" && result.modality !== "speak") ||
    (result.source === "self" &&
      result.modality === "write" &&
      result.hints !== 2)
  )
    fail();
  const matched = task.accepted.some(
    (x) =>
      normalizeConversationAnswer(x) ===
      normalizeConversationAnswer(result.response),
  );
  // Older clients did not recognize contractions and equivalent requests.
  // A pending prompt stays pending without awarding retrospective credit.
  const oldPrompt =
    result.status === "unverified" &&
    result.message === `这句暂时无法自动核对。${task.focus}`;
  if (
    result.source !== "self" &&
    !oldPrompt &&
    (result.status === "retry" || (result.status === "accepted") !== matched)
  )
    fail();
  return result;
}
function session(raw: unknown, sequence: number): CoachSession {
  const v = object(raw),
    id = integer(v.id);
  if (!id || id > sequence) fail();
  const task = getCoachTask(text(v.taskId, 80));
  if (!task || v.expressionId !== task.expressionId) fail();
  const result: CoachSession = {
    id,
    expressionId: task.expressionId,
    taskId: task.id,
    day: day(v.day),
    completedDay: v.completedDay === null ? null : day(v.completedDay),
    modality: member(v.modality, ["write", "speak"]),
    draft: text(v.draft),
    hints: member(v.hints, [0, 1, 2]),
    retries: integer(v.retries, 1000),
    feedback: null,
    complete: v.complete === true,
  };
  if (typeof v.complete !== "boolean") fail();
  result.feedback = feedback(v.feedback, result);
  if (
    result.complete !== Boolean(result.completedDay) ||
    (result.completedDay &&
      (result.completedDay < result.day ||
        result.feedback?.status !== "accepted" ||
        result.completedDay < result.feedback.day))
  )
    fail();
  return result;
}
function evidence(raw: unknown): CoachEvidence {
  const v = object(raw),
    id = text(v.id, 100),
    expression = getCoachExpression(text(v.expressionId, 30)),
    context = getConversationScenario(text(v.context, 30));
  if (
    !expression ||
    !context ||
    !/^([rc]):[1-9]\d{0,6}(?::[a-z][a-z0-9-]{0,50})?$/.test(id) ||
    (id.startsWith("c:") && id.split(":").length !== 3) ||
    (id.startsWith("r:") && id.split(":").length !== 2)
  )
    fail();
  const result: CoachEvidence = {
    id,
    expressionId: expression.id,
    context: context.id,
    day: day(v.day),
    source: member(v.source, ["text", "transcript", "self"]),
    modality: member(v.modality, ["write", "speak"]),
    hints: member(v.hints, [0, 1, 2]),
    retries: integer(v.retries, 1000),
    response: text(v.response),
  };
  if (
    (!result.response.trim() &&
      !(
        id.startsWith("c:") &&
        result.source === "self" &&
        result.modality === "speak"
      )) ||
    (result.source === "text" && result.modality !== "write") ||
    (result.source === "transcript" && result.modality !== "speak") ||
    (result.source === "self" &&
      result.modality === "write" &&
      result.hints !== 2)
  )
    fail();
  if (id.startsWith("r:")) {
    const task = getCoachTask(text(v.taskId, 80));
    if (
      !task ||
      task.expressionId !== result.expressionId ||
      task.context !== result.context
    )
      fail();
    result.taskId = task.id;
    if (
      result.source !== "self" &&
      !task.accepted.some(
        (x) =>
          normalizeConversationAnswer(x) ===
          normalizeConversationAnswer(result.response),
      )
    )
      fail();
  } else if (v.taskId !== undefined) fail();
  return result;
}
export function parseCoachState(raw: unknown): CoachState {
  const v = object(raw),
    sequence = integer(v.sequence),
    history = array(v.history, 60).map((x) => session(x, sequence)),
    active = v.active === null ? null : session(v.active, sequence);
  const entries = array(v.evidence, 720).map(evidence),
    days = array(v.practiceDays, 20000).map(day);
  if (
    new Set(entries.map((x) => x.id)).size !== entries.length ||
    new Set(history.map((x) => x.id)).size !== history.length ||
    new Set(days).size !== days.length ||
    days.some((x, i) => i > 0 && x <= days[i - 1]) ||
    entries.some((x, i) => i > 0 && x.day < entries[i - 1].day) ||
    history.some((x, i) => !x.complete || (i > 0 && x.id <= history[i - 1].id))
  )
    fail();
  if (
    (active && active.id !== sequence) ||
    (!active && sequence !== 0) ||
    history.some((x) => x.id > sequence)
  )
    fail();
  for (const s of history) {
    const e = entries.find((x) => x.id === `r:${s.id}`),
      fb = s.feedback!;
    if (
      !e ||
      e.taskId !== s.taskId ||
      e.day !== s.completedDay ||
      e.source !== fb.source ||
      e.modality !== fb.modality ||
      e.hints !== fb.hints ||
      e.retries !== fb.retries ||
      e.response !== fb.response ||
      !days.includes(fb.day)
    )
      fail();
  }
  if (active?.feedback && !days.includes(active.feedback.day)) fail();
  if (
    active?.complete &&
    JSON.stringify(active) !==
      JSON.stringify(history.find((x) => x.id === active.id))
  )
    fail();
  if (active && !active.complete && history.some((x) => x.id === active.id))
    fail();
  if (
    entries.some(
      (x) => x.id.startsWith("r:") && Number(x.id.slice(2)) > sequence,
    )
  )
    fail();
  return {
    minutes: member(v.minutes, [2, 10, 20]),
    sequence,
    active,
    history,
    evidence: entries,
    practiceDays: days,
  };
}
