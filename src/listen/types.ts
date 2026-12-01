/** Listening episodes: original serial dialogues. Results describe one sitting, never a level. */
export interface ListenCharacter {
  id: string;
  name: string;
  roleZh: string;
  voice: string;
}
export interface ListenLine {
  who: string;
  en: string;
  zh: string;
}
export interface ListenQuestion {
  promptZh: string;
  options: string[];
  answer: number;
  whyZh: string;
}
export interface ListenPattern {
  en: string;
  zh: string;
  examples: { en: string; zh: string }[];
}
export interface ListenEpisode {
  n: number;
  titleZh: string;
  titleEn: string;
  level: "L1" | "L2";
  sceneZh: string;
  lines: ListenLine[];
  questions: ListenQuestion[];
  /** Lines to write down; `blanks` are exact words of that line. */
  dictation: { line: number; blanks: string[] }[];
  patterns: ListenPattern[];
  glossary: { term: string; zh: string }[];
}
export interface ListenStory {
  id: string;
  titleZh: string;
  titleEn: string;
  introZh: string;
  characters: ListenCharacter[];
  episodes: ListenEpisode[];
}

/** Small index shipped with the main bundle; full stories load on demand. */
export interface ListenCatalogStory {
  id: string;
  titleZh: string;
  titleEn: string;
  introZh: string;
  episodes: {
    n: number;
    titleZh: string;
    titleEn: string;
    level: "L1" | "L2";
    lines: number;
  }[];
}

export const LISTEN_STEPS = [
  "blind",
  "study",
  "dictation",
  "shadow",
  "summary",
] as const;
export type ListenStep = (typeof LISTEN_STEPS)[number];

export interface ListenEpisodeProgress {
  openedAt: string;
  lastAt: string;
  step: ListenStep;
  /** First blind listen: plays before answering, and gist answers. */
  blind: { plays: number; answered: number; correct: number } | null;
  /** Reading aids, recorded apart from listening unaided. */
  reveals: number;
  lookups: number;
  dictation: { total: number; firstTry: number; shown: number } | null;
  /** Day the episode was finished (YYYY-MM-DD). */
  done: string | null;
}

export interface ListenState {
  episodes: Record<string, ListenEpisodeProgress>;
}
