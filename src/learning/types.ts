export interface Exercise {
  id: string;
  type: "choice" | "listen" | "build";
  prompt: string;
  english: string;
  translation: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface Word {
  kind?: "word" | "expression";
  id: string;
  english: string;
  meaning: string;
  phonetic: string;
  example: string;
  translation: string;
}

export interface Lesson {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  emoji: string;
  unit: number;
  minutes: number;
  words: Word[];
  exercises: Exercise[];
}

export interface DailyStats {
  xp: number;
  lessons: number;
  reviews: number;
  activities: number;
}
export interface ReviewCard {
  wordId: string;
  due: string;
  interval: number;
  streak: number;
}
export interface Progress {
  version: 12;
  name: string;
  dailyGoal: number;
  xp: number;
  completedLessons: string[];
  history: Record<string, DailyStats>;
  reviews: Record<string, ReviewCard>;
  completions: Record<string, string[]>;
  reviewLog: Record<string, string[]>;
  experience: ExperienceState;
  games: GameState;
  defense: DefenseState;
  adventure: AdventureState;
  coach?: import("../coach/types").CoachState;
  conversation?: import("../conversation/types").ConversationState;
  practice?: import("../practice/types").PracticeState;
  harbor?: import("../harbor/types").HarborState;
  starter?: import("../study/starter").StarterState;
  evidence?: import("./evidence").EvidenceState;
  challenge?: import("../study/challenge").ChallengeState;
  route?: import("../study/route").RouteState;
  focus?: import("../study/causes").FocusState;
  month?: import("../study/month").MonthState;
  reader?: import("../reader/types").ReaderState;
  vocab?: import("../vocab/types").VocabState;
  listen?: import("../listen/types").ListenState;
  prefs?: import("../study/support").StudyPrefs;
}
import type { ExperienceState } from "../experience/types";
import type { GameState } from "../games/types";
import type { DefenseState } from "../defense/types";
import type { AdventureState } from "../adventure/types";
