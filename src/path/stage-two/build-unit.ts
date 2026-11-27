import type { CourseSlide, ScenarioStep } from "../../experience/types";
import type { Exercise, Word } from "../../learning/types";
import type { LearningUnit, UnitStudy } from "../types";

export type StudyText = UnitStudy;

type WordSeed = Omit<Word, "id" | "kind"> & { key: string };
const rotate = <T>(items: T[], offset: number): T[] => [
  ...items.slice(offset % items.length),
  ...items.slice(0, offset % items.length),
];
export interface SentenceUnitSeed {
  id: string;
  day: number;
  title: string;
  theme: string;
  goal: string;
  emoji: string;
  words: WordSeed[];
  slides: CourseSlide[];
  checks: Omit<Exercise, "id">[];
  scenario: {
    title: string;
    subtitle: string;
    location: string;
    steps: Omit<ScenarioStep, "id">[];
  };
  speaking: LearningUnit["speaking"];
  study: StudyText;
}

/** Shared wiring only; dialogues, readings, grammar and checks are individually authored. */
export function buildSentenceUnit(
  seed: SentenceUnitSeed,
): LearningUnit & { study: StudyText } {
  const prefix = `path-${seed.id}`;
  const words: Word[] = seed.words.map(({ key, ...word }, index) => ({
    ...word,
    id: `${prefix}-${key}`,
    kind: index < 4 ? "word" : "expression",
  }));
  const phraseIds = words.map((word) => word.id);
  return {
    id: seed.id,
    day: seed.day,
    title: seed.title,
    theme: seed.theme,
    goal: seed.goal,
    minutes: 18,
    words,
    course: {
      id: prefix,
      title: seed.title,
      subtitle: seed.goal,
      emoji: seed.emoji,
      minutes: 9,
      phraseIds,
      slides: seed.slides,
      checks: seed.checks.map((check, index) => ({
        ...check,
        id: `${prefix}-check-${index + 1}`,
        options:
          check.type === "build"
            ? [...check.options]
            : rotate(check.options, seed.day + index),
      })),
    },
    scenario: {
      ...seed.scenario,
      id: prefix,
      emoji: seed.emoji,
      minutes: 5,
      phraseIds,
      steps: seed.scenario.steps.map((step, index) => ({
        ...step,
        id: `${prefix}-turn-${index + 1}`,
        options: rotate(step.options, seed.day + index),
      })),
    },
    speaking: seed.speaking,
    study: seed.study,
  };
}
