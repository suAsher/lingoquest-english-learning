import type { LearningUnit, UnitStudy } from "../types";
import type { Exercise, Word } from "../../learning/types";
import type { CourseSlide, ScenarioStep } from "../../experience/types";

export type StudyText = UnitStudy;
type Seed = {
  id: string;
  day: number;
  title: string;
  theme: string;
  goal: string;
  emoji: string;
  location: string;
  words: Omit<Word, "id">[];
  slides: CourseSlide[];
  checks: Omit<Exercise, "id">[];
  steps: Omit<ScenarioStep, "id">[];
  study: StudyText;
  speaking: LearningUnit["speaking"];
};

export function buildUnit(seed: Seed): LearningUnit & { study: StudyText } {
  const words = seed.words.map((word, index) => ({
    ...word,
    id: `path-${seed.id}-card-${index + 1}`,
  }));
  const phraseIds = words.map((word) => word.id);
  return {
    id: seed.id,
    day: seed.day,
    title: seed.title,
    theme: seed.theme,
    goal: seed.goal,
    minutes: 22,
    words,
    course: {
      id: `path-${seed.id}`,
      title: seed.title,
      subtitle: seed.goal,
      emoji: seed.emoji,
      minutes: 10,
      phraseIds,
      slides: seed.slides,
      checks: seed.checks.map((check, index) => ({
        ...check,
        id: `path-${seed.id}-check-${index + 1}`,
      })),
    },
    scenario: {
      id: `path-${seed.id}`,
      title: `${seed.title}：生活对话`,
      subtitle: seed.goal,
      location: seed.location,
      emoji: seed.emoji,
      minutes: 5,
      phraseIds,
      steps: seed.steps.map((step, index) => ({
        ...step,
        id: `path-${seed.id}-turn-${index + 1}`,
      })),
    },
    speaking: seed.speaking,
    study: seed.study,
  };
}

export function word(
  english: string,
  meaning: string,
  phonetic: string,
  example: string,
  translation: string,
  expression = false,
): Omit<Word, "id"> {
  return {
    english,
    meaning,
    phonetic,
    example,
    translation,
    kind: expression ? "expression" : "word",
  };
}
export function question(
  type: Exercise["type"],
  prompt: string,
  english: string,
  translation: string,
  options: string[],
  answer: string,
  explanation: string,
): Omit<Exercise, "id"> {
  return { type, prompt, english, translation, options, answer, explanation };
}
export function turn(
  line: string,
  translation: string,
  prompt: string,
  answer: string,
  response: string,
  reason: string,
  wrong: [string, string][],
  acceptedAnswers?: string[],
): Omit<ScenarioStep, "id"> {
  return {
    character: "Alex · 练习伙伴",
    line,
    translation,
    prompt,
    options: [
      {
        text: wrong[0][0],
        correct: false,
        reply: "Please check the situation and try again.",
        explanation: wrong[0][1],
      },
      { text: answer, correct: true, reply: response, explanation: reason },
      {
        text: wrong[1][0],
        correct: false,
        reply: "That does not answer my question yet.",
        explanation: wrong[1][1],
      },
    ],
    ...(acceptedAnswers ? { acceptedAnswers } : {}),
  };
}
