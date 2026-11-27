import type { Progress, Word } from "../learning/types";

export const GAME_MODES = ["match", "build", "listen"] as const;
export type GameMode = (typeof GAME_MODES)[number];
export type DailyMinutes = 3 | 10 | 15;
export interface GameResult {
  answer: string | null;
  mistakes: number;
  hinted: boolean;
}
export interface GameSession {
  unitId: string;
  seed: number;
  startedOn: string;
  wordIds: string[];
  results: Record<string, GameResult>;
}
export interface DailyLearningTask {
  kind: "course" | "scenario";
  id: string;
}
export interface DailyPlan {
  day: string;
  unitId: string;
  task: DailyLearningTask;
  learningDone: boolean;
}
export interface GameState {
  sequence: number;
  minutes: DailyMinutes;
  sessions: Partial<Record<GameMode, GameSession>>;
  log: Record<string, GameMode[]>;
  spokenDays: string[];
  dailyPlan: DailyPlan | null;
}
export interface GameQuestion {
  id: string;
  english: string;
  meaning: string;
  sentence: string;
  translation: string;
  tokens: { id: string; text: string }[];
}
export interface GameBoard {
  mode: GameMode;
  unitId: string;
  seed: number;
  questions: GameQuestion[];
  choices: { id: string; label: string }[];
}
export interface GameSummary {
  solved: number;
  total: number;
  firstTry: number;
  hinted: number;
  mistakes: number;
  complete: boolean;
  words: Word[];
}
export interface GameFeedback {
  correct: boolean;
  complete: boolean;
  awardedXP: number;
  message: string;
}
export interface GameAnswerResult extends GameFeedback {
  progress: Progress;
}
export interface StartGameOptions {
  unitId?: string;
  restart?: boolean;
}
