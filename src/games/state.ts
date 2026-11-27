import { getActivityDefinition } from "../learning/activity-catalog";
import {
  GAME_MODES,
  type DailyPlan,
  type GameMode,
  type GameResult,
  type GameSession,
  type GameState,
} from "./types";
import { getGameUnit, MAX_GAME_SEQUENCE } from "./catalog";
import { getGameBoard, getGameSummary, isGameAnswerCorrect } from "./rounds";

const INVALID = "学习存档中的游戏记录无效。";
function fail(): never {
  throw new Error(INVALID);
}
function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function integer(value: unknown, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
  );
}
export function isGameDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
function readLog(value: unknown): GameState["log"] {
  if (!record(value) || Object.keys(value).length > 20_000) fail();
  return Object.fromEntries(
    Object.entries(value).map(([day, modes]) => {
      if (
        !isGameDay(day) ||
        !Array.isArray(modes) ||
        modes.length < 1 ||
        modes.length > 3 ||
        new Set(modes).size !== modes.length ||
        modes.some((mode) => !GAME_MODES.includes(mode))
      )
        fail();
      return [day, [...modes] as GameMode[]];
    }),
  );
}
function readPlan(value: unknown): DailyPlan | null {
  if (value === null) return null;
  if (
    !record(value) ||
    !isGameDay(value.day) ||
    typeof value.unitId !== "string" ||
    !record(value.task) ||
    !["course", "scenario"].includes(value.task.kind as string) ||
    typeof value.task.id !== "string" ||
    typeof value.learningDone !== "boolean"
  )
    fail();
  getGameUnit(value.unitId);
  if (!getActivityDefinition(`${value.task.kind}:${value.task.id}`)) fail();
  return {
    day: value.day,
    unitId: value.unitId,
    task: { kind: value.task.kind as "course" | "scenario", id: value.task.id },
    learningDone: value.learningDone,
  };
}
function readSession(
  value: unknown,
  mode: GameMode,
  sequence: number,
): GameSession {
  if (
    !record(value) ||
    typeof value.unitId !== "string" ||
    !integer(value.seed, sequence) ||
    value.seed < 1 ||
    !isGameDay(value.startedOn) ||
    !Array.isArray(value.wordIds) ||
    value.wordIds.some((id) => typeof id !== "string") ||
    !record(value.results) ||
    Object.keys(value.results).length !== value.wordIds.length
  )
    fail();
  const session: GameSession = {
    unitId: value.unitId,
    seed: value.seed,
    startedOn: value.startedOn,
    wordIds: [...value.wordIds] as string[],
    results: {},
  };
  const board = getGameBoard(mode, session);
  const source = value.results;
  const results = Object.fromEntries(
    board.questions.map((question) => {
      const raw = source[question.id];
      if (
        !record(raw) ||
        !integer(raw.mistakes, 100_000) ||
        typeof raw.hinted !== "boolean" ||
        (raw.answer !== null &&
          (typeof raw.answer !== "string" ||
            raw.answer.length > 500 ||
            !isGameAnswerCorrect(mode, session, question.id, raw.answer)))
      )
        fail();
      return [
        question.id,
        {
          answer: raw.answer === null ? null : (raw.answer as string).trim(),
          mistakes: raw.mistakes,
          hinted: raw.hinted,
        } satisfies GameResult,
      ];
    }),
  );
  if (mode !== "match") {
    const firstUnsolved = board.questions.findIndex(
      (question) => results[question.id].answer === null,
    );
    if (
      firstUnsolved >= 0 &&
      board.questions
        .slice(firstUnsolved)
        .some((question) => results[question.id].answer !== null)
    )
      fail();
  }
  return { ...session, results };
}
/** Parse only game state; the outer progress parser reconciles history and XP. */
export function parseGameState(value: unknown): GameState {
  try {
    if (
      !record(value) ||
      !integer(value.sequence, MAX_GAME_SEQUENCE) ||
      ![3, 10, 15].includes(value.minutes as number) ||
      !record(value.sessions) ||
      Object.keys(value.sessions).length > 3 ||
      Object.keys(value.sessions).some(
        (mode) => !GAME_MODES.includes(mode as GameMode),
      ) ||
      !Array.isArray(value.spokenDays) ||
      value.spokenDays.length > 20_000 ||
      new Set(value.spokenDays).size !== value.spokenDays.length ||
      value.spokenDays.some((day) => !isGameDay(day))
    )
      fail();
    const sequence = value.sequence;
    const log = readLog(value.log);
    const played = new Set(Object.values(log).flat());
    const entries = Object.entries(value.sessions).map(([mode, raw]) => {
      const name = mode as GameMode;
      const session = readSession(raw, name, sequence);
      if (getGameSummary(name, session).complete && !played.has(name)) fail();
      return [name, session] as const;
    });
    if (
      new Set(entries.map(([, session]) => session.seed)).size !==
      entries.length
    )
      fail();
    return {
      sequence,
      minutes: value.minutes as GameState["minutes"],
      sessions: Object.fromEntries(entries),
      log,
      spokenDays: [...value.spokenDays] as string[],
      dailyPlan: readPlan(value.dailyPlan),
    };
  } catch {
    return fail();
  }
}
