import { describe, expect, it } from "vitest";
import { learningUnits } from "../path";
import { createInitialProgress, localDate } from "./engine";
import { allWords } from "./catalog";
import { getActivityDefinition, getActivityIds } from "./activity-catalog";
import { collectPhrase, submitActivityAnswer } from "./experience";
import { parseProgress } from "./storage";
import {
  getNextUnit,
  getPathStats,
  getUnitStatus,
  getVocabularyStats,
  isWordCard,
} from "./learning-path";

const date = new Date(2026, 9, 28);
function finish(
  progress: ReturnType<typeof createInitialProgress>,
  id: string,
) {
  const definition = getActivityDefinition(id)!;
  for (const q of definition.questions)
    progress = submitActivityAnswer(progress, id, q.answers[0], date).progress;
  return progress;
}
describe("foundation learning path", () => {
  it("registers twenty-six complete units without changing the original activity IDs", () => {
    expect(learningUnits).toHaveLength(26);
    expect(learningUnits.map((u) => u.day)).toEqual(
      Array.from({ length: 26 }, (_, i) => i + 1),
    );
    expect(new Set(learningUnits.map((u) => u.id)).size).toBe(26);
    expect(getActivityIds()).toContain("scenario:cafe");
    for (const u of learningUnits) {
      expect(getActivityDefinition(`course:${u.course.id}`)?.phraseIds).toEqual(
        u.course.phraseIds,
      );
      expect(
        getActivityDefinition(`scenario:${u.scenario.id}`)?.questions.length,
      ).toBe(4);
      expect(
        u.words.every((w) => allWords.some((known) => known.id === w.id)),
      ).toBe(true);
    }
  });
  it("recommends the first incomplete learning unit and derives tasks from actual activity receipts", () => {
    const initial = createInitialProgress();
    const first = learningUnits[0];
    expect(getNextUnit(initial)?.id).toBe(first.id);
    expect(getUnitStatus(initial, first)).toEqual({
      courseDone: false,
      scenarioDone: false,
      completed: false,
      started: false,
    });
    expect(getPathStats(initial)).toEqual({
      completedUnits: 0,
      totalUnits: 26,
      completedTasks: 0,
      totalTasks: 52,
    });
    const studied = finish(initial, `course:${first.course.id}`);
    expect(getUnitStatus(studied, first)).toEqual({
      courseDone: true,
      scenarioDone: false,
      completed: false,
      started: true,
    });
    expect(getNextUnit(studied)?.id).toBe(first.id);
    const completed = finish(studied, `scenario:${first.scenario.id}`);
    expect(getUnitStatus(completed, first).completed).toBe(true);
    expect(getNextUnit(completed)?.id).toBe(learningUnits[1].id);
    expect(getPathStats(completed).completedTasks).toBe(2);
    expect(parseProgress(JSON.stringify(completed))).toEqual(completed);
  });
  it("counts saved partial sessions as started without claiming completion", () => {
    const first = learningUnits[0];
    const q = getActivityDefinition(`scenario:${first.scenario.id}`)!
      .questions[0];
    const started = submitActivityAnswer(
      createInitialProgress(),
      `scenario:${first.scenario.id}`,
      q.answers[0],
      date,
    ).progress;
    expect(getUnitStatus(started, first)).toEqual({
      courseDone: false,
      scenarioDone: false,
      completed: false,
      started: true,
    });
    expect(getPathStats(started).completedTasks).toBe(0);
  });
  it("has no next unit only after all fifty-two registered tasks are complete", () => {
    let progress = createInitialProgress();
    for (const unit of learningUnits) {
      progress = finish(progress, `course:${unit.course.id}`);
      progress = finish(progress, `scenario:${unit.scenario.id}`);
    }
    expect(getNextUnit(progress)).toBeUndefined();
    expect(getPathStats(progress)).toEqual({
      completedUnits: 26,
      totalUnits: 26,
      completedTasks: 52,
      totalTasks: 52,
    });
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
  });
  it("treats collection and review streaks as app-local cards, not measured vocabulary ability", () => {
    let progress = createInitialProgress();
    const cards = learningUnits[0].words;
    for (const card of cards) progress = collectPhrase(progress, card.id, date);
    const first = cards[0].id;
    progress = {
      ...progress,
      reviews: {
        ...progress.reviews,
        [first]: { ...progress.reviews[first], streak: 3 },
      },
    };
    const stats = getVocabularyStats(progress, date);
    expect(stats).toEqual({
      collectedEntries: 6,
      distinctWords: 4,
      phrases: 2,
      dueEntries: 6,
      familiarEntries: 1,
    });
    expect(getVocabularyStats(createInitialProgress(), date)).toEqual({
      collectedEntries: 0,
      distinctWords: 0,
      phrases: 0,
      dueEntries: 0,
      familiarEntries: 0,
    });
    expect(isWordCard(cards[0])).toBe(true);
    expect(isWordCard(cards[4])).toBe(false);
    expect(isWordCard({ ...cards[0], kind: "expression" })).toBe(false);
    expect(isWordCard({ ...cards[4], kind: "word" })).toBe(true);
    expect(localDate(date)).toBe("2026-10-28");
  });
});
