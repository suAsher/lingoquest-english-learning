import type {
  ExerciseKind,
  DailyWords,
  SavedAs,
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
export const STAGE_INTERVALS = [0, 1, 2, 4, 7, 15, 30, 120] as const;
export const MAX_BOOK = 500;
/** Meanings of one word that can be saved side by side. */
export const MAX_MEANINGS = 6;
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

/** `floor` is the smaller helping of new words served on a heavy review day. */
const plan: Record<
  DailyWords,
  { reviews: number; fresh: number; floor: number }
> = {
  5: { reviews: 20, fresh: 5, floor: 2 },
  10: { reviews: 50, fresh: 10, floor: 4 },
  20: { reviews: 100, fresh: 20, floor: 8 },
  30: { reviews: 150, fresh: 30, floor: 12 },
};
export const DAILY_WORDS: readonly DailyWords[] = [5, 10, 20, 30];
/** After this many "I know it" in a day the list stops offering more; a level test is quicker. */
const KNOWN_LIMIT = 100;

/**
 * New words for the whole day. Easing off before reviews reach the limit keeps them
 * from crowding new words out; only a backlog of two full rounds pauses them.
 */
function freshQuota(minutes: DailyWords, reviewsToday: number): number {
  const { reviews, fresh, floor } = plan[minutes];
  if (reviewsToday > reviews * 2) return 0;
  return reviewsToday > reviews * 0.75 ? floor : fresh;
}

/** Later stages rotate between exercise kinds so a word is never drilled one way only. */
export function exerciseFor(rank: number, stage: number): ExerciseKind {
  if (stage <= 1) return "sight";
  if (stage === 2) return "sound";
  if (stage === 3) return "cloze";
  if (stage === 4) return "recall";
  return (["build", "sound", "cloze"] as const)[(rank + stage) % 3];
}

/** A saved word and its regular review occupy one slot, at the earlier due date. */
function scheduledCards(state: VocabState): VocabState["cards"] {
  if (!state.bookDue) return state.cards;
  const cards = { ...state.cards };
  for (const [rank, d] of Object.entries(state.bookDue)) {
    if (!cards[rank] || d < cards[rank].d) cards[rank] = { s: 0, d, l: 0 };
  }
  return cards;
}

// A miss resets the stage to 1. A later correct review advances it again, even
// though the lifetime count of misses stays positive.
const missedLastTime = (card?: VocabCard) => card?.s === 1 && card.l > 0;

export function dueRanks(state: VocabState, today: string): number[] {
  const saved = new Set(state.book.filter((rank) => isSavedAs(state, rank)));
  const priority = (rank: string) =>
    missedLastTime(state.cards[rank]) ? 0 : saved.has(Number(rank)) ? 1 : 2;
  return Object.entries(scheduledCards(state))
    .filter(([, card]) => card.d <= today && card.s < STABLE_STAGE + 1)
    .sort(
      (a, b) =>
        a[1].d.localeCompare(b[1].d) ||
        priority(a[0]) - priority(b[0]) ||
        Number(a[0]) - Number(b[0]),
    )
    .map(([rank]) => Number(rank));
}

/** The next unseen words in frequency order, from the learner's starting rank, wrapping to earlier ones last. */
export function nextNewRanks(state: VocabState, count: number): number[] {
  const result: number[] = [];
  const start = Math.min(Math.max(state.startRank, 1), VOCAB_SIZE);
  for (let step = 0; step < VOCAB_SIZE && result.length < count; step++) {
    const rank = ((start - 1 + step) % VOCAB_SIZE) + 1;
    if (!state.cards[rank] && !state.bookDue?.[rank]) result.push(rank);
  }
  return result;
}

export interface SessionItem {
  rank: number;
  kind: ExerciseKind;
  /** A correction does not advance the schedule or change first-pass accuracy. */
  retry?: boolean;
  /** The quick check paired with today's introduction. */
  fresh?: boolean;
  fromBook?: boolean;
  missed?: boolean;
}

export interface SessionPlan {
  reviews: SessionItem[];
  fresh: number[];
  /** Due cards beyond today's portion, left for the next session. */
  remainingDue: number;
  /** The union is smaller than the sum when a missed word is also starred. */
  priority: { missed: number; saved: number; total: number };
}

export function buildSession(
  state: VocabState,
  today: string,
  minutes: DailyWords,
): SessionPlan {
  const due = dueRanks(state, today);
  const limit = plan[minutes];
  const reviews: SessionItem[] = due.slice(0, limit.reviews).map((rank) => ({
    rank,
    kind: exerciseFor(rank, state.cards[rank]?.s ?? 0),
    ...(isSavedAs(state, rank) ? { fromBook: true } : {}),
    ...(missedLastTime(state.cards[rank]) ? { missed: true } : {}),
  }));
  const log = state.log[today];
  const startedToday = log?.n ?? 0;
  // Count reviews already answered today as well, so finishing them does not raise
  // the quota and reopen a completed day. New words' own checks are left out.
  const reviewsToday = due.length + (log?.r ?? 0) - (log?.n ?? 0);
  const quota = freshQuota(minutes, reviewsToday);
  const fresh = nextNewRanks(
    state,
    (log?.k ?? 0) >= KNOWN_LIMIT ? 0 : Math.max(0, quota - startedToday),
  );
  return {
    reviews,
    fresh,
    remainingDue: Math.max(0, due.length - reviews.length),
    priority: {
      missed: reviews.filter((item) => item.missed).length,
      saved: reviews.filter((item) => item.fromBook).length,
      total: reviews.filter((item) => item.missed || item.fromBook).length,
    },
  };
}

/** Another helping after the day's words are done. It holds new words only. */
export const moreWords = (state: VocabState, count: number): SessionPlan => ({
  reviews: [],
  fresh: nextNewRanks(state, count),
  remainingDue: 0,
  priority: { missed: 0, saved: 0, total: 0 },
});

/**
 * "I already know this" gives its place to the next unseen word, so a learner who knows the
 * first page still gets new words today. `state` already holds the word as known.
 */
export function swapKnown(
  queue: SessionItem[],
  position: number,
  state: VocabState,
  today: string,
): SessionItem[] {
  const { rank } = queue[position];
  const waiting = new Set(queue.map((item) => item.rank));
  const next =
    (state.log[today]?.k ?? 0) >= KNOWN_LIMIT
      ? undefined
      : nextNewRanks(state, waiting.size + 1).find(
          (item) => !waiting.has(item),
        );
  return next === undefined
    ? queue.filter((item) => item.rank !== rank)
    : queue.map((item) =>
        item.rank === rank ? { ...item, rank: next } : item,
      );
}

/** Where new words begin. Words already started keep their schedule. */
export const startFrom = (state: VocabState, rank: number): VocabState =>
  valid(rank) && rank !== state.startRank
    ? { ...state, startRank: rank }
    : state;

/** Both clients run reviews first, then introductions and a check of each new word. */
export function sessionQueue(plan: SessionPlan): SessionItem[] {
  return [
    ...plan.reviews,
    ...plan.fresh.map((rank) => ({ rank, kind: "intro" as const })),
    ...plan.fresh.map((rank) => ({
      rank,
      kind: "sight" as const,
      fresh: true,
    })),
  ];
}

export function requeueMiss(
  queue: SessionItem[],
  position: number,
): SessionItem[] {
  const next = [...queue];
  next.splice(position + 4, 0, {
    rank: queue[position].rank,
    kind: "sight",
    retry: true,
  });
  return next;
}

export function sessionTally() {
  return {
    fresh: 0,
    known: 0,
    answered: 0,
    correct: 0,
    retries: 0,
    recovered: 0,
    missed: [] as number[],
  };
}

export type SessionTally = ReturnType<typeof sessionTally>;

export function scoreAnswer(
  tally: SessionTally,
  item: SessionItem,
  correct: boolean,
): SessionTally {
  if (item.retry)
    return {
      ...tally,
      retries: tally.retries + 1,
      recovered: tally.recovered + Number(correct),
    };
  return {
    ...tally,
    answered: tally.answered + 1,
    correct: tally.correct + Number(correct),
    missed: correct ? tally.missed : [...tally.missed, item.rank],
  };
}

/** Report actual next due dates. An unfinished batch can also have work left today. */
export function reviewPreview(state: VocabState, today: string): string {
  const schedule = scheduledCards(state);
  const due = Object.values(schedule);
  const left = due.filter((card) => card.d <= today).length;
  const lines = left ? [`今天还有 ${left} 个词待复习。`] : [];
  for (const pending of [false, true]) {
    // An earlier, optional book check does not supersede the later verification.
    const cards = (pending ? Object.values(state.cards) : due).filter(
      (card) => Boolean(card.pending) === pending && card.d > today,
    );
    if (!cards.length) continue;
    const date = cards.reduce(
      (day, card) => (card.d < day ? card.d : day),
      cards[0].d,
    );
    const when =
      date === addDays(today, 1)
        ? "明天"
        : `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`;
    const count = cards.filter((card) => card.d === date).length;
    const saved = Object.entries(state.bookDue ?? {}).filter(
      ([rank, d]) =>
        d === date && schedule[rank].d === date && !schedule[rank].pending,
    ).length;
    const extra = saved ? `（含 ${saved} 个生词本收藏）` : "";
    lines.push(
      pending
        ? `${when}抽查 ${count} 个自己说会的词${cards.length > count ? `，其余 ${cards.length - count} 个在之后` : ""}。`
        : `${when}复习 ${count} 个词${extra}。`,
    );
  }
  return lines.join("");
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
  change: Partial<Record<"n" | "r" | "c" | "k", number>>,
): VocabState["log"] {
  const entry = state.log[today] ?? { n: 0, r: 0, c: 0 };
  const known = (entry.k ?? 0) + (change.k ?? 0);
  return trimLog({
    ...state.log,
    [today]: {
      n: entry.n + (change.n ?? 0),
      r: entry.r + (change.r ?? 0),
      c: entry.c + (change.c ?? 0),
      ...(known ? { k: known } : {}),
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
      [rank]: { s: 6, d: addDays(today, 14), l: 0, pending: true },
    },
    log: bump(state, today, { k: 1 }),
  };
}

export function answer(
  state: VocabState,
  rank: number,
  correct: boolean,
  today: string,
): VocabState {
  const card = state.cards[rank];
  const saved = state.bookDue?.[rank];
  const bookCheck = saved && saved <= today;
  // Replaying an already-saved answer must not advance a card twice.
  if (!bookCheck && (!card || card.d > today)) return state;
  const stage = Math.min((card?.s ?? 0) + 1, STABLE_STAGE);
  // A successful early book check cannot shorten the interval needed to prove retention.
  const next: VocabCard =
    correct && card && card.d > today
      ? card
      : correct
        ? {
            s: stage,
            d: addDays(today, STAGE_INTERVALS[stage]),
            l: card?.l ?? 0,
          }
        : { s: 1, d: addDays(today, 1), l: Math.min((card?.l ?? 0) + 1, 999) };
  return {
    ...(bookCheck ? clearBookCheck(state, rank) : state),
    cards: { ...state.cards, [rank]: next },
    log: bump(state, today, { r: 1, c: correct ? 1 : 0 }),
  };
}

function clearBookCheck(state: VocabState, rank: number): VocabState {
  if (!state.bookDue?.[rank]) return state;
  const next = { ...state, bookDue: { ...state.bookDue } };
  delete next.bookDue[rank];
  if (!Object.keys(next.bookDue).length) {
    const { bookDue, ...rest } = next;
    return rest;
  }
  return next;
}

/** The meanings a word is saved for, oldest first. `null` is the plain word. */
export const savedMeanings = (
  state: Pick<VocabState, "book" | "bookAs" | "bookMore"> | undefined,
  rank: number,
): (SavedAs | null)[] =>
  state?.book.includes(rank)
    ? [state.bookAs?.[rank] ?? null, ...(state.bookMore?.[rank] ?? [])]
    : [];

const sameMeaning = (a?: SavedAs | null, b?: SavedAs | null) =>
  (a?.term ?? "") === (b?.term ?? "");

/** Whether this very meaning is saved: a phrase, or the plain word when none is given. */
export const isSavedAs = (
  state: Pick<VocabState, "book" | "bookAs" | "bookMore"> | undefined,
  rank: number,
  as?: SavedAs | null,
) => savedMeanings(state, rank).some((item) => sameMeaning(item, as));

/** Every saved entry, a word with two meanings counting twice. */
export const savedCount = (state: VocabState | undefined) =>
  (state?.book ?? []).reduce(
    (sum, rank) => sum + savedMeanings(state, rank).length,
    0,
  );

function without<T>(record: Record<string, T> | undefined, rank: number) {
  const kept = Object.entries(record ?? {}).filter(
    ([key]) => key !== String(rank),
  );
  return kept.length ? Object.fromEntries(kept) : undefined;
}

function withMeanings(
  state: VocabState,
  rank: number,
  meanings: (SavedAs | null)[],
): VocabState {
  const { bookAs, bookMore, bookFrom, ...rest } = state;
  const [first, ...more] = meanings;
  // Where it was met goes with the entry.
  const from = Object.fromEntries(
    Object.entries(bookFrom ?? {}).filter(
      ([key]) =>
        Number(key.split("|")[0]) !== rank ||
        meanings.some((item) => savedKey(rank, item) === key),
    ),
  );
  const as = {
    ...without(bookAs, rank),
    ...(first ? { [rank]: { term: first.term, zh: first.zh } } : {}),
  };
  const others = {
    ...without(bookMore, rank),
    ...(more.length ? { [rank]: more } : {}),
  };
  const has = state.book.includes(rank);
  return {
    ...rest,
    book: !meanings.length
      ? state.book.filter((item) => item !== rank)
      : has
        ? state.book
        : [...state.book, rank],
    ...(Object.keys(as).length ? { bookAs: as } : {}),
    ...(Object.keys(others).length ? { bookMore: others } : {}),
    ...(Object.keys(from).length ? { bookFrom: from } : {}),
  };
}

/** Saves one meaning next to any others of the word. The plain word can get a check tomorrow. */
export function saveToBook(
  state: VocabState,
  rank: number,
  as?: SavedAs | null,
  today?: string,
  /** The sentence it was met in. */
  at?: string,
): VocabState {
  const meanings = savedMeanings(state, rank);
  if (
    !valid(rank) ||
    isSavedAs(state, rank, as) ||
    meanings.length >= MAX_MEANINGS ||
    (!meanings.length && state.book.length >= MAX_BOOK)
  )
    return state;
  const saved = withMeanings(state, rank, [...meanings, as ?? null]);
  const next = at
    ? {
        ...saved,
        bookFrom: {
          ...saved.bookFrom,
          // The plain word is asked with the other words. A phrase waits with its sentence.
          [savedKey(rank, as)]: {
            at,
            ...(today && as ? { due: addDays(today, 1) } : {}),
          },
        },
      }
    : saved;
  return today && !as
    ? { ...next, bookDue: { ...next.bookDue, [rank]: addDays(today, 1) } }
    : next;
}

/** One saved entry: the word, or the word with the phrase it was saved for. */
export const savedKey = (rank: number, as?: { term: string } | null) =>
  as ? `${rank}|${as.term}` : String(rank);

export interface SavedReview {
  key: string;
  rank: number;
  term: string;
  zh: string;
  at: string;
  due: string;
}
/** Phrases from texts that come back with their sentence, the earliest first. */
export function savedReviews(state: VocabState | undefined): SavedReview[] {
  return Object.entries(state?.bookFrom ?? {})
    .flatMap(([key, { at, due }]) => {
      const rank = Number(key.split("|")[0]);
      const as = savedMeanings(state, rank).find(
        (item) => item && savedKey(rank, item) === key,
      );
      return due && as
        ? [{ key, rank, term: as.term, zh: as.zh, at, due }]
        : [];
    })
    .sort((a, b) => a.due.localeCompare(b.due));
}

/** Known again on or after its day, a phrase is done. Before that, or when missed, it stays. */
export function reviewSaved(
  state: VocabState,
  key: string,
  ok: boolean,
  today: string,
): VocabState {
  const from = state.bookFrom?.[key];
  if (!from || (ok && (!from.due || from.due > today))) return state;
  const { due: _due, ...rest } = from;
  return {
    ...state,
    bookFrom: {
      ...state.bookFrom,
      [key]: ok ? rest : { ...rest, due: addDays(today, 1) },
    },
  };
}

/** Removes one meaning and leaves the others. */
export function removeFromBook(
  state: VocabState,
  rank: number,
  as?: SavedAs | null,
): VocabState {
  if (!isSavedAs(state, rank, as)) return state;
  return withMeanings(
    as ? state : clearBookCheck(state, rank),
    rank,
    savedMeanings(state, rank).filter((item) => !sameMeaning(item, as)),
  );
}

/** Adds the plain word, or removes the word with everything saved under it. */
export const toggleBook = (
  state: VocabState,
  rank: number,
  today?: string,
): VocabState =>
  state.book.includes(rank)
    ? withMeanings(clearBookCheck(state, rank), rank, [])
    : saveToBook(state, rank, null, today);

export interface BandStats {
  band: VocabBand;
  total: number;
  learning: number;
  solid: number;
  pending: number;
}

/** Right on due days 0, 1, 3, 7 and 14 in a row. */
const SOLID = 5;
const bucketOf = (card: VocabCard) =>
  card.pending ? "pending" : card.s >= SOLID ? "solid" : "learning";

export type WordStage = "new" | "seen" | "kept" | "solid" | "weak" | "pending";

/**
 * What a card has shown so far. A miss starts the count again, so the stage number is the run of
 * right answers on different due days: 5 means at least five days over two weeks or more.
 */
export const WORD_STAGES: { id: WordStage; label: string; hint: string }[] = [
  {
    id: "solid",
    label: "稳定掌握",
    hint: "在不同日子连续答对满两周，或两周后抽查答对",
  },
  { id: "kept", label: "基本记住", hint: "隔天复习也答对了" },
  { id: "seen", label: "初步认识", hint: "学过并答对了一次" },
  { id: "new", label: "初次接触", hint: "刚看过词卡，还没自测" },
  { id: "weak", label: "需要巩固", hint: "最近答错过，再连续答对两次就恢复" },
  { id: "pending", label: "待验证", hint: "自己说会了，两周后抽查" },
];

export function wordStage(card: VocabCard): WordStage {
  if (card.pending) return "pending";
  if (card.s >= SOLID) return "solid";
  if (card.l > 0 && card.s <= 2) return "weak";
  return card.s >= 2 ? "kept" : card.s === 1 ? "seen" : "new";
}

export const cardStatus = (card?: VocabCard) =>
  card
    ? WORD_STAGES.find((stage) => stage.id === wordStage(card))!.label
    : "未学";

/** Words practised here: "solid" means reviewed correctly over at least two weeks. */
export function bandStats(state: VocabState): BandStats[] {
  const stats = vocabBands.map((band) => ({
    band,
    total: band.to - band.from + 1,
    learning: 0,
    solid: 0,
    pending: 0,
  }));
  for (const [rank, card] of Object.entries(state.cards)) {
    const entry = stats.find(
      (item) => Number(rank) >= item.band.from && Number(rank) <= item.band.to,
    );
    if (!entry) continue;
    entry[bucketOf(card)]++;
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

const senses = (gloss: string) =>
  gloss
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/…|\.{3}|\s/g, "")
    .split(/[；;，,、/]/)
    .filter(Boolean);

/** Two Chinese glosses that could both describe the word: "在…里" and "在（地点/时间）". */
export function sameSense(a: string, b: string): boolean {
  const right = senses(b);
  return senses(a).some((x) =>
    right.some((y) => x.includes(y) || y.includes(x)),
  );
}

const CONTEXT_WORDS = new Set(
  (
    "the a an of to in on at for with from by about into over after before under between through during without within against " +
    "and or but if so as than because while though although that which who whose what this these those it its there " +
    "be is are was were am been do does did have has had will would can could may might must shall should " +
    "not no any some each every both either neither such own just also still yet even only very too"
  ).split(" "),
);
/** Grammar words mean little alone, so they are asked with their example sentence. */
export const needsContext = (word: string) =>
  CONTEXT_WORDS.has(word.toLowerCase());

/**
 * Three wrong options from nearby ranks (similar difficulty), never sharing the target's
 * gloss or spelling. `keyOf` returns what is shown as an option for a rank. With `glossOf`,
 * words that could also be right are left out.
 */
export function distractors(
  rank: number,
  seed: number,
  keyOf: (rank: number) => string,
  glossOf?: (rank: number) => string,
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
      if (glossOf && sameSense(glossOf(rank), glossOf(candidate))) continue;
      used.add(key);
      picked.push(candidate);
    }
  }
  return picked;
}

export function shuffled<T>(items: readonly T[], seed: number): T[] {
  // Small or neighbouring seeds start with nearly the same number, which put the first item
  // last most of the time. Spreading them first makes every place equally likely.
  const spread = Math.imul(seed ^ (seed >>> 15), 0x9e3779b1);
  const random = seeded(spread ^ (spread >>> 13));
  random();
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const wordAudioUrl = (rank: number) => `/media/vocab/w/${rank}.m4a`;
export const exampleAudioUrl = (rank: number) => `/media/vocab/s/${rank}.m4a`;
