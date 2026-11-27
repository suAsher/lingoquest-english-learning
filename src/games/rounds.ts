import { isCorrect, normalizeAnswer } from "../learning/engine";
import {
  assertGameMode,
  canBuild,
  GAME_COUNTS,
  getBuildText,
  getGameUnit,
  getGameWord,
  MAX_GAME_SEQUENCE,
  shuffleGameItems,
} from "./catalog";
import type { GameBoard, GameMode, GameSession, GameSummary } from "./types";
import type { Word } from "../learning/types";

function boardWords(mode: GameMode, session: GameSession): Word[] {
  assertGameMode(mode);
  getGameUnit(session.unitId);
  if (
    !Number.isSafeInteger(session.seed) ||
    session.seed < 1 ||
    session.seed > MAX_GAME_SEQUENCE ||
    session.wordIds.length !== GAME_COUNTS[mode] ||
    new Set(session.wordIds).size !== session.wordIds.length
  )
    throw new Error("游戏关卡数据无效。");
  const words = session.wordIds.map(getGameWord);
  if (
    new Set(words.map((word) => normalizeAnswer(word.english))).size !==
      words.length ||
    new Set(words.map((word) => normalizeAnswer(word.meaning))).size !==
      words.length ||
    (mode === "build" &&
      (words.some((word) => !canBuild(word)) ||
        new Set(
          words.map((word) => normalizeAnswer(getBuildText(word).sentence)),
        ).size !== words.length))
  )
    throw new Error("游戏词句重复或不适合这关。");
  return words;
}
function makeQuestion(word: Word, seed: number) {
  const { sentence, translation } = getBuildText(word);
  const tokens = sentence
    .trim()
    .split(/\s+/)
    .map((text, at) => ({ id: `${word.id}:${at}`, text }));
  const mixed = shuffleGameItems(tokens, seed);
  const shuffled = mixed.every((token, at) => token.id === tokens[at].id)
    ? [...mixed.slice(1), mixed[0]]
    : mixed;
  return {
    id: word.id,
    english: word.english,
    meaning: word.meaning,
    sentence,
    translation,
    tokens: shuffled,
  };
}
function makeChoices(words: Word[], mode: GameMode, seed: number) {
  let choices = shuffleGameItems(words, seed + 31).map((word) => ({
    id: word.id,
    label: word.meaning,
  }));
  if (
    mode === "match" &&
    choices.some((choice, index) => choice.id === words[index].id)
  ) {
    const offset = 1 + (seed % (words.length - 1));
    choices = [...words.slice(offset), ...words.slice(0, offset)].map(
      (word) => ({ id: word.id, label: word.meaning }),
    );
  }
  return choices;
}
export function getGameBoard(mode: GameMode, session: GameSession): GameBoard {
  const words = boardWords(mode, session);
  return {
    mode,
    unitId: session.unitId,
    seed: session.seed,
    questions: words.map((word, index) =>
      makeQuestion(word, session.seed + index * 11),
    ),
    choices: makeChoices(words, mode, session.seed),
  };
}
export function isGameAnswerCorrect(
  mode: GameMode,
  session: GameSession,
  id: string,
  answer: string,
): boolean {
  const question = getGameBoard(mode, session).questions.find(
    (item) => item.id === id,
  );
  return Boolean(
    question &&
    (mode === "build" ? isCorrect(answer, question.sentence) : answer === id),
  );
}
export function getGameSummary(
  mode: GameMode,
  session: GameSession,
): GameSummary {
  const board = getGameBoard(mode, session);
  const results = board.questions.map(
    (question) => session.results[question.id],
  );
  const verified = results.filter(
    (result, index) =>
      result?.answer !== null &&
      result?.answer !== undefined &&
      isGameAnswerCorrect(
        mode,
        session,
        board.questions[index].id,
        result.answer,
      ),
  );
  const solved = verified.length;
  return {
    solved,
    total: board.questions.length,
    firstTry: verified.filter(
      (result) =>
        result?.answer !== null &&
        result?.answer !== undefined &&
        result.mistakes === 0 &&
        !result.hinted,
    ).length,
    hinted: results.filter((result) => result?.hinted).length,
    mistakes: results.reduce((sum, result) => sum + (result?.mistakes ?? 0), 0),
    complete: solved === board.questions.length,
    words: session.wordIds.map((id) => ({ ...getGameWord(id) })),
  };
}
