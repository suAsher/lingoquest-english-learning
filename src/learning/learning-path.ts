import { learningUnits, type LearningUnit } from "../path";
import { allWords } from "./catalog";
import { localDate } from "./engine";
import type { Progress, Word } from "./types";

export function getUnitStatus(progress: Progress, unit: LearningUnit) {
  const courseId = `course:${unit.course.id}` as const;
  const scenarioId = `scenario:${unit.scenario.id}` as const;
  const courseDone = progress.experience.completedActivities.includes(courseId);
  const scenarioDone =
    progress.experience.completedActivities.includes(scenarioId);
  return {
    courseDone,
    scenarioDone,
    completed: courseDone && scenarioDone,
    started:
      courseDone ||
      scenarioDone ||
      Boolean(
        progress.experience.sessions[courseId] ||
        progress.experience.sessions[scenarioId],
      ),
  };
}

export function getNextUnit(progress: Progress): LearningUnit | undefined {
  return learningUnits.find((unit) => !getUnitStatus(progress, unit).completed);
}

export function getPathStats(progress: Progress) {
  const statuses = learningUnits.map((unit) => getUnitStatus(progress, unit));
  return {
    completedUnits: statuses.filter((status) => status.completed).length,
    totalUnits: learningUnits.length,
    completedTasks: statuses.reduce(
      (count, status) =>
        count + Number(status.courseDone) + Number(status.scenarioDone),
      0,
    ),
    totalTasks: learningUnits.length * 2,
  };
}

/** A card label classification, not a claim about the learner's vocabulary size. */
export function isWordCard(word: Word): boolean {
  if (word.kind) return word.kind === "word";
  return /^[\p{L}][\p{L}'’-]*$/u.test(word.english.normalize("NFKC").trim());
}

export function getVocabularyStats(progress: Progress, date = new Date()) {
  const cards = allWords.filter((word) => Boolean(progress.reviews[word.id]));
  const wordLabels = new Set(
    cards
      .filter(isWordCard)
      .map((word) => word.english.normalize("NFKC").trim().toLowerCase()),
  );
  const day = localDate(date);
  return {
    collectedEntries: cards.length,
    distinctWords: wordLabels.size,
    phrases: cards.filter((word) => !isWordCard(word)).length,
    dueEntries: cards.filter((word) => progress.reviews[word.id].due <= day)
      .length,
    familiarEntries: cards.filter(
      (word) => progress.reviews[word.id].streak >= 3,
    ).length,
  };
}
