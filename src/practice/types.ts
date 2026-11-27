import type { PracticeTurn } from "./content-types";
export type PracticeMode = "full" | "quick" | "review";
export type PracticeModality = "listen" | "read" | "write" | "speak";
export type PracticeAssessment = "met" | "retry" | "unsure";
export interface PracticeStep {
  id: string;
  kind: "listen" | "guided" | "challenge" | "transfer";
  phraseId: string;
  turn?: PracticeTurn;
}
export interface PracticeFeedback {
  source: "answer" | "self" | "unverified";
  success: boolean | null;
  message: string;
  needsAssessment: boolean;
}
export interface PracticeSession {
  id: number;
  unitId: string;
  contentVersion: number;
  mode: PracticeMode;
  day: string;
  steps: PracticeStep[];
  index: number;
  complete: boolean;
  modality: "write" | "speak";
  hintLevel: 0 | 1 | 2;
  subtitles: boolean;
  draft: string;
  feedback: PracticeFeedback | null;
}
export interface PracticeAttempt {
  id: number;
  sessionId: number;
  unitId: string;
  contentVersion: number;
  stepId: string;
  phraseId: string;
  kind: PracticeStep["kind"];
  day: string;
  modality: PracticeModality;
  hints: number;
  source: PracticeFeedback["source"];
  success: boolean | null;
  response: string;
  retained: boolean;
}
export interface PracticeReview {
  key: string;
  unitId: string;
  phraseId: string;
  modality: PracticeModality;
  due: string;
  lastDay: string;
  streak: number;
  /** Zero is a pending speaking task created by quiet practice, never speech evidence. */
  attempts: number;
}
export interface PracticeState {
  sequence: number;
  attemptSequence: number;
  active: PracticeSession | null;
  attempts: PracticeAttempt[];
  completed: Record<string, string>;
  reviews: Record<string, PracticeReview>;
  exposures: Record<string, string>;
  practiceDays: string[];
}
type AtStep = { sessionId: number; stepId: string };
export type PracticeAction =
  | {
      type: "start";
      unitId?: string;
      mode?: PracticeMode;
      modality?: "write" | "speak";
      reviewKey?: string;
    }
  | { type: "expose"; phraseId: string }
  | (AtStep & { type: "draft"; value: string })
  | (AtStep & { type: "modality"; value: "write" | "speak" })
  | (AtStep & { type: "hint"; level: 1 | 2 })
  | (AtStep & { type: "subtitles" })
  | (AtStep & {
      type: "submit";
      value?: string;
      assessment?: PracticeAssessment;
    })
  | (AtStep & { type: "assess"; assessment: PracticeAssessment })
  | (AtStep & { type: "next" })
  | (AtStep & { type: "retry" });
