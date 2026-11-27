import type { Progress } from "../learning/types";
import { getTodayStats, localDate } from "../learning/engine";
import {
  assertGameMode,
  GAME_XP,
  getDefaultGameUnitId,
  getGameUnit,
  MAX_GAME_SEQUENCE,
  selectGameWords,
} from "./catalog";
import { getGameBoard, getGameSummary, isGameAnswerCorrect } from "./rounds";
import type {
  GameAnswerResult,
  GameBoard,
  GameMode,
  GameSession,
  StartGameOptions,
} from "./types";

export function startGame(
  progress: Progress,
  mode: GameMode,
  options: StartGameOptions = {},
  date = new Date(),
): Progress {
  assertGameMode(mode);
  const day = localDate(date);
  if (options.unitId !== undefined) getGameUnit(options.unitId);
  const previous = progress.games.sessions[mode];
  if (previous && !options.restart && !getGameSummary(mode, previous).complete)
    return progress;
  if (progress.games.sequence >= MAX_GAME_SEQUENCE)
    throw new Error("关卡记录已达到上限，请保留备份后联系维护者。");
  const unitId =
    options.unitId ?? previous?.unitId ?? getDefaultGameUnitId(progress);
  const seed = progress.games.sequence + 1;
  const wordIds = selectGameWords(progress, mode, unitId, seed, date).map(
    (word) => word.id,
  );
  const session: GameSession = {
    unitId,
    seed,
    startedOn: day,
    wordIds,
    results: Object.fromEntries(
      wordIds.map((id) => [id, { answer: null, mistakes: 0, hinted: false }]),
    ),
  };
  return {
    ...progress,
    games: {
      ...progress.games,
      sequence: seed,
      sessions: { ...progress.games.sessions, [mode]: session },
    },
  };
}
function currentQuestion(
  progress: Progress,
  mode: GameMode,
  seed: number,
  questionId: string,
) {
  assertGameMode(mode);
  const session = progress.games.sessions[mode];
  if (!session || session.seed !== seed)
    throw new Error("这关已更新，请重新打开游戏后继续。");
  const board = getGameBoard(mode, session);
  if (!board.questions.some((question) => question.id === questionId))
    throw new Error("找不到这道游戏题。");
  const result = session.results[questionId];
  if (!result) throw new Error("游戏记录无效，请重新打开。");
  if (
    mode !== "match" &&
    result.answer === null &&
    board.questions.find(
      (question) => session.results[question.id].answer === null,
    )?.id !== questionId
  )
    throw new Error("请先完成当前题，再进入下一题。");
  return { session, board, result };
}
function replaceSession(
  progress: Progress,
  mode: GameMode,
  session: GameSession,
): Progress {
  return {
    ...progress,
    games: {
      ...progress.games,
      sessions: { ...progress.games.sessions, [mode]: session },
    },
  };
}
export function revealGameHint(
  progress: Progress,
  mode: GameMode,
  seed: number,
  questionId: string,
): Progress {
  const { session, result } = currentQuestion(progress, mode, seed, questionId);
  if (result.hinted || result.answer !== null) return progress;
  return replaceSession(progress, mode, {
    ...session,
    results: { ...session.results, [questionId]: { ...result, hinted: true } },
  });
}
function validateAnswer(board: GameBoard, mode: GameMode, answer: string) {
  if (
    typeof answer !== "string" ||
    !answer.trim() ||
    answer.length > 500 ||
    (mode !== "build" && !board.choices.some((choice) => choice.id === answer))
  )
    throw new Error("请选择这关中的答案，再试一次。");
}
function awardCompletedGame(
  progress: Progress,
  mode: GameMode,
  complete: boolean,
  date: Date,
) {
  const day = localDate(date);
  const awardedXP =
    complete && !progress.games.log[day]?.includes(mode) ? GAME_XP : 0;
  if (!awardedXP) return { progress, awardedXP };
  const stats = getTodayStats(progress, date);
  return {
    awardedXP,
    progress: {
      ...progress,
      xp: progress.xp + awardedXP,
      games: {
        ...progress.games,
        log: {
          ...progress.games.log,
          [day]: [...(progress.games.log[day] ?? []), mode],
        },
      },
      history: {
        ...progress.history,
        [day]: {
          ...stats,
          xp: stats.xp + awardedXP,
          activities: stats.activities + 1,
        },
      },
    },
  };
}
function resultMessage(
  mode: GameMode,
  correct: boolean,
  complete: boolean,
  awardedXP: number,
) {
  return correct
    ? complete
      ? awardedXP
        ? "这一关完成了，今天这类玩法的奖励已记录。"
        : "这一关完成了，重玩也有练习价值。"
      : "这一题解开了，继续下一步。"
    : mode === "build"
      ? "还没匹配本关目标句，可以撤回调整或看看提示；其他表达不在这关的核对范围。"
      : "这两个还没有对应上，看看例句，再试一次。";
}
export function submitGameAnswer(
  progress: Progress,
  mode: GameMode,
  seed: number,
  questionId: string,
  answer: string,
  date = new Date(),
): GameAnswerResult {
  localDate(date);
  const { session, result, board } = currentQuestion(
    progress,
    mode,
    seed,
    questionId,
  );
  validateAnswer(board, mode, answer);
  if (result.answer !== null)
    return {
      progress,
      correct: true,
      complete: getGameSummary(mode, session).complete,
      awardedXP: 0,
      message: "这一题已经解开，可以继续练习。",
    };
  const correct = isGameAnswerCorrect(mode, session, questionId, answer);
  const next = {
    ...session,
    results: {
      ...session.results,
      [questionId]: {
        ...result,
        answer: correct ? answer.trim() : null,
        mistakes: correct
          ? result.mistakes
          : Math.min(100_000, result.mistakes + 1),
      },
    },
  };
  const advanced = replaceSession(progress, mode, next);
  const complete = getGameSummary(mode, next).complete;
  const reward = awardCompletedGame(advanced, mode, complete, date);
  return {
    ...reward,
    correct,
    complete,
    message: resultMessage(mode, correct, complete, reward.awardedXP),
  };
}
