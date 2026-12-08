import type {
  ExerciseKind,
  MinutesChoice,
  VocabBand,
  VocabCard,
  VocabState,
} from "./types";

/** The everyday core (NGSL 1.2). The level test and its estimates are about these words. */
export const CORE_SIZE = 2809;
/** All words: the core plus the 957-word academic list (NAWL 1.2), ranks 2810–3766. */
export const VOCAB_SIZE = 3766;
export const STABLE_STAGE = 7;
/** Days until the next review after reaching each stage. */
export const STAGE_INTERVALS = [0, 1, 2, 4, 7, 15, 30, 60] as const;
export const MAX_BOOK = 500;
export const MAX_LOG_DAYS = 120;
export const MAX_PLACEMENTS = 10;

export const vocabBands: VocabBand[] = [
  {
    id: "L0",
    title: "起步",
    from: 1,
    to: 300,
    goal: "问候、数字、时间和基本需求",
  },
  {
    id: "L1",
    title: "生存",
    from: 301,
    to: 1000,
    goal: "点餐、问路、购物、自我介绍",
  },
  {
    id: "L2",
    title: "日常",
    from: 1001,
    to: 2000,
    goal: "讲经历和计划，听懂日常对话大意",
  },
  {
    id: "L3",
    title: "独立",
    from: 2001,
    to: CORE_SIZE,
    goal: "工作沟通，表达观点和理由",
  },
  {
    id: "L4",
    title: "学术",
    from: CORE_SIZE + 1,
    to: VOCAB_SIZE,
    goal: "读文章、听讲座，为雅思打底",
  },
];

/** The four everyday bands the level test samples. */
export const coreBands = vocabBands.filter((band) => band.to <= CORE_SIZE);

export const bandOf = (rank: number) =>
  vocabBands.find((band) => rank >= band.from && rank <= band.to) ??
  vocabBands[vocabBands.length - 1];

export const createVocabState = (): VocabState => ({
  list: "ngsl-1.2",
  startRank: 1,
  cards: {},
  log: {},
  book: [],
  placements: [],
});

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

const plan: Record<MinutesChoice, { reviews: number; fresh: number }> = {
  5: { reviews: 20, fresh: 5 },
  10: { reviews: 40, fresh: 8 },
  20: { reviews: 70, fresh: 12 },
};

/** Later stages rotate between exercise kinds so a word is never drilled one way only. */
export function exerciseFor(rank: number, stage: number): ExerciseKind {
  if (stage <= 1) return "sight";
  if (stage === 2) return "sound";
  if (stage === 3) return "cloze";
  if (stage === 4) return "recall";
  return (["build", "sound", "cloze"] as const)[(rank + stage) % 3];
}

export function dueRanks(state: VocabState, today: string): number[] {
  return Object.entries(state.cards)
    .filter(([, card]) => card.d <= today && card.s < STABLE_STAGE + 1)
    .sort((a, b) => a[1].d.localeCompare(b[1].d) || Number(a[0]) - Number(b[0]))
    .map(([rank]) => Number(rank));
}

/** The next unseen words in frequency order, from the learner's starting rank, wrapping to earlier ones last. */
export function nextNewRanks(state: VocabState, count: number): number[] {
  const result: number[] = [];
  const start = Math.min(Math.max(state.startRank, 1), VOCAB_SIZE);
  for (let step = 0; step < VOCAB_SIZE && result.length < count; step++) {
    const rank = ((start - 1 + step) % VOCAB_SIZE) + 1;
    if (!state.cards[rank]) result.push(rank);
  }
  return result;
}

export interface SessionItem {
  rank: number;
  kind: ExerciseKind;
}

export interface SessionPlan {
  reviews: SessionItem[];
  fresh: number[];
  /** Due cards beyond today's portion, left for the next session. */
  remainingDue: number;
}

export function buildSession(
  state: VocabState,
  today: string,
  minutes: MinutesChoice,
): SessionPlan {
  const due = dueRanks(state, today);
  const limit = plan[minutes];
  const reviews = due.slice(0, limit.reviews).map((rank) => ({
    rank,
    kind: exerciseFor(rank, state.cards[rank].s),
  }));
  const startedToday = state.log[today]?.n ?? 0;
  // A heavy review day leaves less room for new words; a finished quota adds none.
  const room = Math.max(0, limit.fresh - startedToday);
  const fresh = due.length > limit.reviews ? [] : nextNewRanks(state, room);
  return {
    reviews,
    fresh,
    remainingDue: Math.max(0, due.length - reviews.length),
  };
}

function trimLog(log: VocabState["log"]): VocabState["log"] {
  const days = Object.keys(log).sort();
  if (days.length <= MAX_LOG_DAYS) return log;
  return Object.fromEntries(
    days.slice(-MAX_LOG_DAYS).map((day) => [day, log[day]]),
  );
}

function bump(
  state: VocabState,
  today: string,
  change: Partial<Record<"n" | "r" | "c", number>>,
): VocabState["log"] {
  const entry = state.log[today] ?? { n: 0, r: 0, c: 0 };
  return trimLog({
    ...state.log,
    [today]: {
      n: entry.n + (change.n ?? 0),
      r: entry.r + (change.r ?? 0),
      c: entry.c + (change.c ?? 0),
    },
  });
}

const valid = (rank: number) =>
  Number.isSafeInteger(rank) && rank >= 1 && rank <= VOCAB_SIZE;

/** Start learning a word: it is checked once more later in the same session. */
export function introduce(
  state: VocabState,
  rank: number,
  today: string,
): VocabState {
  if (!valid(rank) || state.cards[rank]) return state;
  return {
    ...state,
    cards: { ...state.cards, [rank]: { s: 0, d: today, l: 0 } },
    log: bump(state, today, { n: 1 }),
  };
}

/**
 * "I already know this": skip the drills but keep one spot check in two weeks, so a
 * claim is confirmed by an answer rather than taken on trust.
 */
export function markKnown(
  state: VocabState,
  rank: number,
  today: string,
): VocabState {
  if (!valid(rank) || state.cards[rank]) return state;
  return {
    ...state,
    cards: {
      ...state.cards,
      [rank]: { s: 6, d: addDays(today, 14), l: 0 },
    },
  };
}

export function answer(
  state: VocabState,
  rank: number,
  correct: boolean,
  today: string,
): VocabState {
  const card = state.cards[rank];
  if (!card) return state;
  const next: VocabCard = correct
    ? {
        s: Math.min(card.s + 1, STABLE_STAGE),
        d: addDays(today, STAGE_INTERVALS[Math.min(card.s + 1, STABLE_STAGE)]),
        l: card.l,
      }
    : { s: 1, d: addDays(today, 1), l: Math.min(card.l + 1, 999) };
  return {
    ...state,
    cards: { ...state.cards, [rank]: next },
    log: bump(state, today, { r: 1, c: correct ? 1 : 0 }),
  };
}

export function toggleBook(state: VocabState, rank: number): VocabState {
  if (!valid(rank)) return state;
  const has = state.book.includes(rank);
  if (!has && state.book.length >= MAX_BOOK) return state;
  return {
    ...state,
    book: has
      ? state.book.filter((item) => item !== rank)
      : [...state.book, rank],
  };
}

export interface BandStats {
  band: VocabBand;
  total: number;
  learning: number;
  solid: number;
}

/** Words practised here: "solid" means reviewed correctly over at least two weeks. */
export function bandStats(state: VocabState): BandStats[] {
  const stats = vocabBands.map((band) => ({
    band,
    total: band.to - band.from + 1,
    learning: 0,
    solid: 0,
  }));
  for (const [rank, card] of Object.entries(state.cards)) {
    const entry = stats.find(
      (item) => Number(rank) >= item.band.from && Number(rank) <= item.band.to,
    );
    if (!entry) continue;
    if (card.s >= 5) entry.solid++;
    else entry.learning++;
  }
  return stats;
}

/** Small deterministic generator so options stay stable while a card is on screen. */
export function seeded(seed: number): () => number {
  let value = seed >>> 0 || 1;
  return () => {
    value ^= value << 13;
    value >>>= 0;
    value ^= value >>> 17;
    value ^= value << 5;
    value >>>= 0;
    return value / 0x100000000;
  };
}

/**
 * Three wrong options from nearby ranks (similar difficulty), never sharing the target's
 * gloss or spelling. `keyOf` returns what is shown as an option for a rank.
 */
export function distractors(
  rank: number,
  seed: number,
  keyOf: (rank: number) => string,
  count = 3,
): number[] {
  const random = seeded(rank * 7919 + seed);
  const used = new Set([keyOf(rank)]);
  const picked: number[] = [];
  for (
    let spread = 40;
    picked.length < count && spread <= VOCAB_SIZE;
    spread *= 2
  ) {
    for (let tries = 0; tries < 60 && picked.length < count; tries++) {
      const offset = Math.floor(random() * (spread * 2 + 1)) - spread;
      const candidate = rank + offset;
      if (!valid(candidate) || candidate === rank) continue;
      const key = keyOf(candidate);
      if (used.has(key)) continue;
      used.add(key);
      picked.push(candidate);
    }
  }
  return picked;
}

export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const random = seeded(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const wordAudioUrl = (rank: number) => `/media/vocab/w/${rank}.m4a`;
export const exampleAudioUrl = (rank: number) => `/media/vocab/s/${rank}.m4a`;
