/**
 * Vocabulary: the New General Service List 1.2 (2,809 core words) and the New Academic Word
 * List 1.2 (957 academic words), CC BY-SA 4.0, with
 * original glosses and example sentences. Counts describe words practised in this app,
 * never a certified vocabulary size.
 */
export interface VocabWord {
  /** Frequency rank, 1-based; also the stable id. */
  rank: number;
  word: string;
  ipa: string;
  zh: string;
  example: string;
  /** The exact token of the word inside `example`. */
  form: string;
  exampleZh: string;
  /** Simple English definition that never uses the word itself. */
  def: string;
}

/** [word, ipa, zh, example, form, exampleZh, def]; index = rank - 1. */
export type VocabTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export type VocabBandId = "L0" | "L1" | "L2" | "L3" | "L4";
export interface VocabBand {
  id: VocabBandId;
  title: string;
  from: number;
  to: number;
  goal: string;
}

export interface VocabCard {
  /** 0 = introduced today, 1–6 = learning, 7 = stable. */
  s: number;
  /** Local day (YYYY-MM-DD) the card is next due. */
  d: string;
  /** Times answered wrong. */
  l: number;
  /** Self-reported familiarity, still awaiting a real review. */
  pending?: true;
}

export type ExerciseKind =
  | "intro"
  | "sight"
  | "sound"
  | "cloze"
  | "recall"
  | "build";

export interface VocabDayLog {
  /** New words started. */
  n: number;
  /** Review answers. */
  r: number;
  /** Correct review answers. */
  c: number;
  /** Self-reported words. They do not use up the day's new words. */
  k?: number;
}

export interface PlacementResult {
  at: string;
  /** Estimated known words among the 2,809, by sound only. */
  heard: number;
  /** Estimated known words among the 2,809, by sight. */
  seen: number;
  listening: { answered: number; correct: number };
  sentences: { answered: number; correct: number };
  startRank: number;
}

export interface SavedAs {
  term: string;
  zh: string;
}

export interface SavedFrom {
  at: string;
  due?: string;
}

export interface VocabState {
  /** Word-list revision the ranks refer to. */
  list: "ngsl-1.2";
  /** New words begin here; set by the level test, 1 by default. */
  startRank: number;
  cards: Record<string, VocabCard>;
  log: Record<string, VocabDayLog>;
  /** Starred words (ranks). */
  book: number[];
  /** One-off checks for words saved from vocabulary. Episode stars use their original audio. */
  bookDue?: Record<string, string>;
  /** The phrase or meaning a word was saved for in an episode: "hold up", not "hold". */
  bookAs?: Record<string, SavedAs>;
  /**
   * Where a saved entry was met, by `savedKey`: "work-5:3" is a line of an episode, "asking-way:2"
   * a sentence of a text. `due` is the day a phrase from a text comes back.
   */
  bookFrom?: Record<string, SavedFrom>;
  /** Further meanings saved for the same word. `null` is the plain word. */
  bookMore?: Record<string, (SavedAs | null)[]>;
  placements: PlacementResult[];
}

/** New words a day. Up to 0.38 the same numbers were called minutes and gave 5, 8 and 12 words. */
export type DailyWords = 5 | 10 | 20 | 30;
