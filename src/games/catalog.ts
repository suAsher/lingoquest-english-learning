import { allWords } from "../learning/catalog";
import { learningUnits } from "../path";
import { getRecommendedTask } from "../learning/graded-curriculum";
import { curriculumStages } from "../curriculum/stages";
import { localDate, normalizeAnswer } from "../learning/engine";
import type { Progress, Word } from "../learning/types";
import { GAME_MODES, type GameMode } from "./types";

export const GAME_XP = 5;
export const GAME_COUNTS: Record<GameMode, number> = {
  match: 4,
  build: 3,
  listen: 3,
};
export const MAX_GAME_SEQUENCE = 1_000_000;
export function assertGameMode(mode: unknown): asserts mode is GameMode {
  if (!GAME_MODES.includes(mode as GameMode))
    throw new Error("找不到这个游戏玩法。");
}
export function getGameUnit(unitId: string) {
  const unit = learningUnits.find((item) => item.id === unitId);
  if (!unit) throw new Error("找不到这个学习单元。");
  return unit;
}
export function getDefaultGameUnitId(progress: Progress): string {
  const next = getRecommendedTask(progress);
  if (next?.unitId) return next.unitId;
  const stage = curriculumStages.find((item) => item.id === next?.stageId);
  return (
    learningUnits.find((unit) => unit.day === stage?.toDay)?.id ??
    learningUnits.at(-1)!.id
  );
}
export function getGameWord(id: string): Word {
  const word = allWords.find((item) => item.id === id);
  if (!word) throw new Error("游戏词句暂时无法读取。");
  return word;
}
export function getBuildText(word: Word) {
  const expression =
    word.kind === "expression" || (!word.kind && /\s/.test(word.english));
  return {
    sentence: expression ? word.english : word.example,
    translation: expression ? word.meaning : word.translation,
  };
}
export function canBuild(word: Word) {
  const count = getBuildText(word).sentence.trim().split(/\s+/).length;
  return count >= 3 && count <= 14;
}
/** Stable ordering is for reproducible practice, never a source of paid random rewards. */
export function shuffleGameItems<T>(items: readonly T[], seed: number): T[] {
  const score = (index: number) => {
    let n = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
    n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
    n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
    return (n ^ (n >>> 16)) >>> 0;
  };
  return items
    .map((value, index) => ({ value, index, score: score(index) }))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((item) => item.value);
}
export function selectGameWords(
  progress: Progress,
  mode: GameMode,
  unitId: string,
  seed: number,
  date = new Date(),
): Word[] {
  assertGameMode(mode);
  const unit = getGameUnit(unitId);
  const day = localDate(date);
  const due = allWords.filter((word) => progress.reviews[word.id]?.due <= day);
  const candidates = [
    ...shuffleGameItems(due, seed),
    ...shuffleGameItems(unit.words, seed + 17),
  ];
  const selected = candidates.reduce<Word[]>((words, word) => {
    if (
      words.length >= GAME_COUNTS[mode] ||
      (mode === "build" && !canBuild(word))
    )
      return words;
    if (
      words.some(
        (old) =>
          normalizeAnswer(old.english) === normalizeAnswer(word.english) ||
          normalizeAnswer(old.meaning) === normalizeAnswer(word.meaning) ||
          (mode === "build" &&
            normalizeAnswer(getBuildText(old).sentence) ===
              normalizeAnswer(getBuildText(word).sentence)),
      )
    )
      return words;
    return [...words, word];
  }, []);
  if (selected.length !== GAME_COUNTS[mode])
    throw new Error("这个单元暂时没有足够的游戏词句，请换一个单元。");
  return selected;
}
