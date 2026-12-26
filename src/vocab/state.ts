import {
  MAX_BOOK,
  MAX_MEANINGS,
  MAX_LOG_DAYS,
  MAX_PLACEMENTS,
  STABLE_STAGE,
  VOCAB_SIZE,
} from "./engine";
import type {
  PlacementResult,
  SavedAs,
  VocabCard,
  VocabDayLog,
  VocabState,
} from "./types";

const INVALID = "词汇记录格式无效，请保留备份后重试。";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function fail(): never {
  throw new Error(INVALID);
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  return value as Record<string, unknown>;
}
function count(value: unknown, max: number): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > max
  )
    fail();
  return value;
}
function day(value: unknown): string {
  if (
    typeof value !== "string" ||
    !DAY.test(value) ||
    Number.isNaN(Date.parse(value))
  )
    fail();
  return value;
}
function rank(value: unknown): number {
  const number = typeof value === "string" ? Number(value) : value;
  if (
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number < 1 ||
    number > VOCAB_SIZE
  )
    fail();
  return number;
}

function parseCard(value: unknown): VocabCard {
  const raw = object(value);
  const card: VocabCard = {
    s: count(raw.s, STABLE_STAGE),
    d: day(raw.d),
    l: count(raw.l, 999),
  };
  if (raw.pending !== undefined) {
    if (raw.pending !== true || card.s !== 6 || card.l !== 0) fail();
    card.pending = true;
  }
  return card;
}
function parseLog(value: unknown): VocabDayLog {
  const raw = object(value);
  const entry = {
    n: count(raw.n, 5000),
    r: count(raw.r, 100_000),
    c: count(raw.c, 100_000),
    ...(raw.k === undefined ? {} : { k: count(raw.k, VOCAB_SIZE) }),
  };
  if (entry.c > entry.r) fail();
  return entry;
}
function parsePlacement(value: unknown): PlacementResult {
  const raw = object(value);
  const pair = (input: unknown, max: number) => {
    const item = object(input);
    const result = {
      answered: count(item.answered, max),
      correct: count(item.correct, max),
    };
    if (result.correct > result.answered) fail();
    return result;
  };
  if (
    typeof raw.at !== "string" ||
    raw.at.length > 40 ||
    Number.isNaN(Date.parse(raw.at))
  )
    fail();
  return {
    at: raw.at,
    heard: count(raw.heard, VOCAB_SIZE),
    seen: count(raw.seen, VOCAB_SIZE),
    listening: pair(raw.listening, 20),
    sentences: pair(raw.sentences, 20),
    startRank: rank(raw.startRank),
  };
}

function parseMore(
  value: unknown,
  book: number[],
  bookAs: Record<string, SavedAs>,
): Record<string, (SavedAs | null)[]> {
  return Object.fromEntries(
    Object.entries(object(value)).map(([key, list]) => {
      const id = rank(key);
      if (
        !book.includes(id) ||
        String(id) !== key ||
        !Array.isArray(list) ||
        !list.length ||
        list.length >= MAX_MEANINGS
      )
        fail();
      const meanings = list.map((item) =>
        item === null ? null : parseSavedAs(item),
      );
      const terms = [bookAs[key], ...meanings].map((item) => item?.term ?? "");
      if (new Set(terms).size !== terms.length) fail();
      return [key, meanings];
    }),
  );
}

function parseSavedAs(value: unknown): SavedAs {
  const raw = object(value);
  const text = (input: unknown) => {
    if (typeof input !== "string" || !input.trim() || input.length > 80) fail();
    return input;
  };
  return { term: text(raw.term), zh: text(raw.zh) };
}

export function parseVocabState(value: unknown): VocabState {
  const raw = object(value);
  if (raw.list !== "ngsl-1.2") fail();
  const cards = Object.entries(object(raw.cards));
  const log = Object.entries(object(raw.log));
  if (
    cards.length > VOCAB_SIZE ||
    log.length > MAX_LOG_DAYS ||
    !Array.isArray(raw.book) ||
    raw.book.length > MAX_BOOK ||
    !Array.isArray(raw.placements) ||
    raw.placements.length > MAX_PLACEMENTS
  )
    fail();
  const book = raw.book.map(rank);
  if (new Set(book).size !== book.length) fail();
  const bookDue = Object.entries(
    raw.bookDue === undefined ? {} : object(raw.bookDue),
  );
  if (bookDue.length > book.length) fail();
  const bookAs = Object.fromEntries(
    Object.entries(raw.bookAs === undefined ? {} : object(raw.bookAs)).map(
      ([key, value]) => {
        const id = rank(key);
        if (!book.includes(id) || String(id) !== key) fail();
        return [key, parseSavedAs(value)];
      },
    ),
  );
  const bookMore =
    raw.bookMore === undefined ? {} : parseMore(raw.bookMore, book, bookAs);
  return {
    list: "ngsl-1.2",
    startRank: rank(raw.startRank),
    cards: Object.fromEntries(
      cards.map(([key, card]) => [String(rank(key)), parseCard(card)]),
    ),
    log: Object.fromEntries(
      log.map(([key, entry]) => [day(key), parseLog(entry)]),
    ),
    book,
    ...(bookDue.length
      ? {
          bookDue: Object.fromEntries(
            bookDue.map(([key, value]) => {
              const id = rank(key);
              if (!book.includes(id) || String(id) !== key) fail();
              return [key, day(value)];
            }),
          ),
        }
      : {}),
    ...(Object.keys(bookAs).length ? { bookAs } : {}),
    ...(Object.keys(bookMore).length ? { bookMore } : {}),
    placements: raw.placements.map(parsePlacement),
  };
}

export function recordPlacement(
  state: VocabState,
  result: PlacementResult,
): VocabState {
  return {
    ...state,
    startRank: result.startRank,
    placements: [...state.placements, result].slice(-MAX_PLACEMENTS),
  };
}
