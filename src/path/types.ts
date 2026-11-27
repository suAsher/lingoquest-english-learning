import type { Word } from "../learning/types";
import type { MicroCourse, Scenario } from "../experience/types";

export interface UnitStudy {
  title: string;
  paragraphs: { en: string; zh: string }[];
  grammar: {
    title: string;
    explanation: string;
    examples: { en: string; zh: string }[];
    contrast?: { wrong: string; correct: string; reason: string };
  }[];
  retellCues: string[];
  transferPrompt: string;
}

/** Original graded material. Day is a unit's ordinal, not a calendar deadline. */
export interface LearningUnit {
  id: string;
  day: number;
  title: string;
  theme: string;
  goal: string;
  minutes: number;
  words: Word[];
  course: MicroCourse;
  scenario: Scenario;
  study?: UnitStudy;
  speaking: {
    prompt: string;
    modelAnswer: string;
    translation: string;
    checklist: string[];
    seconds: number;
  };
}
