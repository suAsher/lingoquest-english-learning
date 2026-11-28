import { findPassage, isPassageId } from "./content";
import {
  READER_STEPS,
  type ReaderCheckRecord,
  type ReaderPassageProgress,
  type ReaderState,
  type ReaderStep,
} from "./types";

export const MAX_READER_CHECKS = 20;
const INVALID = "阅读记录格式无效，请保留备份后重试。";
const SOURCES = ["phoneme", "transcript", "self"] as const;

function fail(): never {
  throw new Error(INVALID);
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  return value as Record<string, unknown>;
}
function count(value: unknown, max = 100_000): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > max
  )
    fail();
  return value;
}
function timestamp(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 40 ||
    Number.isNaN(Date.parse(value))
  )
    fail();
  return value;
}
function member<T extends string>(value: unknown, values: readonly T[]): T {
  if (!values.includes(value as T)) fail();
  return value as T;
}

function parseCheck(value: unknown): ReaderCheckRecord {
  const raw = object(value);
  const record: ReaderCheckRecord = {
    at: timestamp(raw.at),
    source: member(raw.source, SOURCES),
    segments: count(raw.segments, 50),
    words: count(raw.words, 1000),
    matched: count(raw.matched, 1000),
    review: count(raw.review, 1000),
    omitted: count(raw.omitted, 1000),
    uncertain: count(raw.uncertain, 1000),
  };
  if (
    record.matched + record.review + record.omitted + record.uncertain >
    record.words
  )
    fail();
  if (record.source !== "phoneme" && record.matched !== 0) fail();
  return record;
}

function parsePassage(value: unknown): ReaderPassageProgress {
  const raw = object(value);
  if (!Array.isArray(raw.checks) || raw.checks.length > MAX_READER_CHECKS)
    fail();
  let questions: ReaderPassageProgress["questions"] = null;
  if (raw.questions !== null) {
    const q = object(raw.questions);
    questions = {
      answered: count(q.answered, 20),
      correct: count(q.correct, 20),
    };
    if (questions.correct > questions.answered) fail();
  }
  return {
    openedAt: timestamp(raw.openedAt),
    lastAt: timestamp(raw.lastAt),
    step: member(raw.step, READER_STEPS),
    translations: count(raw.translations),
    lookups: count(raw.lookups),
    questions,
    checks: raw.checks.map(parseCheck),
    selfSmooth: raw.selfSmooth === null ? null : timestamp(raw.selfSmooth),
  };
}

export function parseReaderState(value: unknown): ReaderState {
  const raw = object(value);
  const passages = object(raw.passages);
  const entries = Object.entries(passages);
  if (entries.length > 200) fail();
  // Unknown ids (e.g. a retired passage) are dropped rather than failing the whole backup.
  return {
    passages: Object.fromEntries(
      entries
        .filter(([id]) => isPassageId(id))
        .map(([id, entry]) => [id, parsePassage(entry)]),
    ),
  };
}

export const createReaderState = (): ReaderState => ({ passages: {} });

function touch(
  state: ReaderState | undefined,
  id: string,
  now: string,
  change: (entry: ReaderPassageProgress) => ReaderPassageProgress,
): ReaderState {
  if (!findPassage(id)) return state ?? createReaderState();
  const base = state ?? createReaderState();
  const previous: ReaderPassageProgress = base.passages[id] ?? {
    openedAt: now,
    lastAt: now,
    step: "preview",
    translations: 0,
    lookups: 0,
    questions: null,
    checks: [],
    selfSmooth: null,
  };
  return {
    passages: {
      ...base.passages,
      [id]: { ...change(previous), lastAt: now },
    },
  };
}

export type ReaderEvent =
  | { type: "open"; id: string }
  | { type: "step"; id: string; step: ReaderStep }
  | { type: "aid"; id: string; aid: "translation" | "lookup" }
  | { type: "questions"; id: string; answered: number; correct: number }
  | { type: "check"; id: string; record: Omit<ReaderCheckRecord, "at"> }
  | { type: "self-smooth"; id: string; value: boolean };

export function applyReaderEvent(
  state: ReaderState | undefined,
  event: ReaderEvent,
  now = new Date().toISOString(),
): ReaderState {
  return touch(state, event.id, now, (entry) => {
    switch (event.type) {
      case "open":
        return entry;
      case "step":
        return { ...entry, step: event.step };
      case "aid":
        return event.aid === "translation"
          ? {
              ...entry,
              translations: Math.min(entry.translations + 1, 100_000),
            }
          : { ...entry, lookups: Math.min(entry.lookups + 1, 100_000) };
      case "questions":
        return {
          ...entry,
          questions: {
            answered: Math.min(event.answered, 20),
            correct: Math.min(event.correct, event.answered, 20),
          },
        };
      case "check":
        return {
          ...entry,
          checks: [...entry.checks, { ...event.record, at: now }].slice(
            -MAX_READER_CHECKS,
          ),
        };
      case "self-smooth":
        return { ...entry, selfSmooth: event.value ? now : null };
    }
  });
}

/** Where to continue: the most recently touched unfinished passage. */
export function currentPassageId(
  state: ReaderState | undefined,
): string | null {
  const entries = Object.entries(state?.passages ?? {})
    .filter(([, entry]) => entry.step !== "summary")
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  return entries[0]?.[0] ?? null;
}
