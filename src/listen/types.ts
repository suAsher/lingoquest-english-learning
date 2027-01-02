/** L1 slow and simple, L2 everyday speed, L3 natural speed with richer language. */
export type ListenLevel = "L1" | "L2" | "L3";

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
  /** English versions for English-first study; options keep the same order. */
  promptEn?: string;
  optionsEn?: string[];
  answer: number;
  whyZh: string;
}
export interface ListenPattern {
  en: string;
  zh: string;
  /** `take` names a newer recording of a sentence that was changed after it was published. */
  examples: { en: string; zh: string; take?: number }[];
}
export interface ListenEpisode {
  n: number;
  titleZh: string;
  titleEn: string;
  level: ListenLevel;
  sceneZh: string;
  sceneEn?: string;
  lines: ListenLine[];
  questions: ListenQuestion[];
  /** Lines to write down; `blanks` are exact words of that line. */
  dictation: { line: number; blanks: string[] }[];
  patterns: ListenPattern[];
  glossary: { term: string; zh: string }[];
}
/** Speaking drill for one pattern: the fixed words and two situations to use it in. */
export interface ListenDrill {
  frame: string[];
  situations: { zh: string; en?: string; sample: string; take?: number }[];
}
export interface ListenSpeak {
  qEn: string;
  qZh: string;
  sample: string;
  keywords: string[];
}
export interface ListenRetell {
  keywords: string[];
  sample: string;
  sampleZh: string;
}
export interface ListenEpisodeExtra {
  n: number;
  patterns: ListenDrill[];
  speak: ListenSpeak[];
  retell: ListenRetell;
}
/** An unseen dialogue, listened to without text, to check progress honestly. */
export interface ListenCheck {
  after: number;
  level: ListenLevel;
  titleZh: string;
  sceneZh: string;
  sceneEn?: string;
  lines: ListenLine[];
  questions: ListenQuestion[];
}
export interface ListenExtras {
  id: string;
  episodes: ListenEpisodeExtra[];
  checks: ListenCheck[];
}
export interface ListenStory {
  id: string;
  titleZh: string;
  titleEn: string;
  introZh: string;
  characters: ListenCharacter[];
  episodes: ListenEpisode[];
  extras?: ListenExtras;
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
    level: ListenLevel;
    lines: number;
  }[];
  checks: { after: number; level: ListenLevel; titleZh: string }[];
}

export const LISTEN_STEPS = [
  "blind",
  "study",
  "dictation",
  "pattern",
  "speak",
  "summary",
] as const;
export type ListenStep = (typeof LISTEN_STEPS)[number];

/** Index in the original exercise (zero-based), or the vocabulary rank for a word. */
export interface ListenReview {
  id: string;
  kind: "blind" | "dictation" | "pattern" | "speak" | "word";
  index: number;
  label: string;
  due: string;
  /** Preserve the original sentence when a word occurs more than once. */
  line?: number;
  /** The single word was chosen on purpose, although the line uses a phrase. */
  plain?: true;
  /** Which situation of a pattern to practise. Set when opened from the growth page, never saved. */
  variant?: number;
  /** Its English stood on the page it was opened from. Never saved. */
  seen?: true;
}

/** A second meaning of the same word waiting in the same episode. */
export type AlsoReview = Pick<ListenReview, "label" | "due" | "line" | "plain">;
/** Older versions read only the first meaning, so the others travel in a field of their own. */
export type StoredReview = Omit<ListenReview, "id"> & { also?: AlsoReview[] };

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
  /** Pattern drills: items done, right on the first check, and judged right by the learner. */
  pattern: { items: number; firstTry: number; self?: number } | null;
  /**
   * Speaking: keyword coverage is a text check of typed or transcribed answers, and
   * `selfOk` is the learner's own judgement — neither is a speaking score.
   */
  speak: {
    answers: number;
    keywordHits: number;
    keywordTotal: number;
    selfOk: number;
  } | null;
  /** Day the episode was finished (YYYY-MM-DD). */
  done: string | null;
  skipped?: string;
  favorite?: boolean;
  /** Only authored prompts or headwords are stored, never a learner's answer. */
  reviews?: StoredReview[];
  /** Local dates on which the learner answered again, independent of initial completion. */
  reviewDays?: string[];
}

export interface ListenCheckResult {
  at: string;
  plays: number;
  correct: number;
  total: number;
}

export interface ListenState {
  episodes: Record<string, ListenEpisodeProgress>;
  /** Stage-check attempts by check id, oldest first. Only the first is truly "unseen". */
  checks?: Record<string, ListenCheckResult[]>;
  /** The series the learner chose to follow. Detours never change it. */
  course?: string;
}
