import type { Exercise, Word } from "../learning/types";

export type Topic = "life" | "travel" | "social";
export interface ClipScene {
  start: number;
  end: number;
  en: string;
  zh: string;
}
export interface QuickCheck {
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
}
export interface ShortClip {
  id: string;
  title: string;
  subtitle: string;
  topic: Topic;
  level: "A0" | "A1" | "A2";
  seconds: number;
  color: string;
  emoji: string;
  videoSrc: string;
  posterSrc: string;
  scenes: ClipScene[];
  phraseId: string;
  challenge: QuickCheck;
  scenarioId: string;
  courseId: string;
}
export interface ScenarioOption {
  text: string;
  correct: boolean;
  reply: string;
  explanation: string;
}
export interface ScenarioStep {
  id: string;
  character: string;
  line: string;
  translation: string;
  prompt: string;
  options: ScenarioOption[];
  acceptedAnswers?: string[];
}
export interface Scenario {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  emoji: string;
  minutes: number;
  phraseIds: string[];
  steps: ScenarioStep[];
}
export interface CourseSlide {
  title: string;
  body: string;
  en: string;
  zh: string;
  tip: string;
}
export interface MicroCourse {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  minutes: number;
  phraseIds: string[];
  slides: CourseSlide[];
  checks: Exercise[];
}
export type ExperiencePhrase = Word;
export type ActivityId =
  | `clip:${string}`
  | `scenario:${string}`
  | `course:${string}`;
export interface ActivitySession {
  index: number;
  answers: string[];
  mistakes: number;
  slide?: number;
}
export interface ActivityFeedback {
  correct: boolean;
  complete: boolean;
  awardedXP: number;
  feedback: string;
}
export interface ExperienceState {
  savedPhraseIds: string[];
  completedActivities: ActivityId[];
  activityLog: Record<string, ActivityId[]>;
  sessions: Record<string, ActivitySession>;
  lastClipId: string | null;
  watchedClipIds: string[];
}
