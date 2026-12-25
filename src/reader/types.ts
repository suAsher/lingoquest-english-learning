import type { CurriculumStageId } from "../curriculum/stages";

/** Graded reading. Marks are reading aids, never a pronunciation grade or level. */
export interface ReaderSentence {
  en: string;
  zh: string;
  /** Sense groups; joined with single spaces they equal `en`. */
  chunks: string[];
}

export interface ReaderGlossEntry {
  term: string;
  zh: string;
}

export interface ReaderQuestion {
  promptZh: string;
  options: string[];
  answer: number;
  whyZh: string;
}

export interface ReaderPassage {
  id: string;
  titleZh: string;
  titleEn: string;
  /** Describes the material, not the learner. */
  stage: CurriculumStageId;
  sentences: ReaderSentence[];
  glossary: ReaderGlossEntry[];
  preview: string[];
  questions: ReaderQuestion[];
  /** Sentence indexes per read-aloud part; each part fits one 30-second check. */
  checkSegments: number[][];
}

export const READER_STEPS = [
  "preview",
  "read",
  "questions",
  "check",
  "summary",
] as const;
export type ReaderStep = (typeof READER_STEPS)[number];

export type WordMark =
  | "matched"
  | "review"
  | "omitted"
  | "uncertain"
  | "text-missing"
  | "text-changed"
  | "text-ok";

export type ReaderCheckSource = "phoneme" | "transcript" | "self";

export interface ReaderCheckRecord {
  at: string;
  source: ReaderCheckSource;
  /** Parts that were read; may be fewer than the passage has. */
  segments: number;
  words: number;
  matched: number;
  review: number;
  omitted: number;
  uncertain: number;
}

export interface ReaderPassageProgress {
  openedAt: string;
  lastAt: string;
  step: ReaderStep;
  /** Reading aids are recorded apart from independent reading. */
  translations: number;
  lookups: number;
  questions: { answered: number; correct: number } | null;
  /** The first result, kept once the questions have been answered again. */
  firstQuestions?: { answered: number; correct: number };
  checks: ReaderCheckRecord[];
  /** History survives the cap on detailed reading checks. */
  readDays?: string[];
  quietDays?: string[];
  pendingAloud?: boolean;
  choices?: number[];
  /** Learner's own judgement; never inferred from marks. */
  selfSmooth: string | null;
}

export interface ReaderState {
  passages: Record<string, ReaderPassageProgress>;
}
