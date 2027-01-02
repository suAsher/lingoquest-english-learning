import {
  addActivityDay,
  localDate,
  parseActivityDays,
} from "../learning/activity-dates";
import { findPassage, isPassageId, readerPassages } from "./content";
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

function parsePassage(value: unknown, id: string): ReaderPassageProgress {
  const raw = object(value);
  if (!Array.isArray(raw.checks) || raw.checks.length > MAX_READER_CHECKS)
    fail();
  const score = (value: unknown) => {
    const q = object(value);
    const result = {
      answered: count(q.answered, 20),
      correct: count(q.correct, 20),
    };
    if (result.correct > result.answered) fail();
    return result;
  };
  const questions = raw.questions === null ? null : score(raw.questions);
  const items = findPassage(id)!.questions;
  const choices = raw.choices;
  if (
    choices !== undefined &&
    (!Array.isArray(choices) || choices.length !== items.length)
  )
    fail();
  if (
    raw.pendingAloud !== undefined &&
    (raw.pendingAloud !== true ||
      !questions ||
      !Array.isArray(raw.quietDays) ||
      !raw.quietDays.length)
  )
    fail();
  return {
    ...(Array.isArray(choices)
      ? {
          choices: choices.map((option, index) =>
            count(option, items[index].options.length - 1),
          ),
        }
      : {}),
    ...(raw.readDays === undefined
      ? {}
      : { readDays: parseActivityDays(raw.readDays) }),
    ...(raw.quietDays === undefined
      ? {}
      : { quietDays: parseActivityDays(raw.quietDays) }),
    ...(raw.pendingAloud ? { pendingAloud: true } : {}),
    openedAt: timestamp(raw.openedAt),
    lastAt: timestamp(raw.lastAt),
    step: member(raw.step, READER_STEPS),
    translations: count(raw.translations),
    lookups: count(raw.lookups),
    questions,
    ...(raw.firstQuestions === undefined
      ? {}
      : { firstQuestions: score(raw.firstQuestions) }),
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
        .map(([id, entry]) => [id, parsePassage(entry, id)]),
    ),
  };
}

export const createReaderState = (): ReaderState => ({ passages: {} });

function touch(
  state: ReaderState | undefined,
  id: string,
  now: string,
  change: (entry: ReaderPassageProgress) => ReaderPassageProgress,
  /** Only looked at. What to read next follows the texts that were worked on. */
  looking = false,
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
      [id]: { ...change(previous), lastAt: looking ? previous.lastAt : now },
    },
  };
}

export type ReaderEvent =
  | { type: "open"; id: string }
  | { type: "step"; id: string; step: ReaderStep }
  | { type: "aid"; id: string; aid: "translation" | "lookup" }
  | {
      type: "questions";
      id: string;
      answered: number;
      correct: number;
      choices?: number[];
    }
  | { type: "quiet"; id: string }
  | { type: "check"; id: string; record: Omit<ReaderCheckRecord, "at"> }
  | { type: "self-smooth"; id: string; value: boolean };

export function applyReaderEvent(
  state: ReaderState | undefined,
  event: ReaderEvent,
  now = new Date().toISOString(),
): ReaderState {
  const looking =
    ["open", "step", "aid"].includes(event.type) &&
    Boolean(state?.passages[event.id]?.questions);
  const change = (entry: ReaderPassageProgress): ReaderPassageProgress => {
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
          ...(entry.questions && !entry.firstQuestions
            ? { firstQuestions: entry.questions }
            : {}),
          choices: event.choices,
          questions: {
            answered: Math.min(event.answered, 20),
            correct: Math.min(event.correct, event.answered, 20),
          },
        };
      case "quiet":
        if (
          entry.questions?.answered !== findPassage(event.id)?.questions.length
        )
          return entry;
        return {
          ...entry,
          step: "summary",
          pendingAloud: true,
          quietDays: addActivityDay(entry.quietDays, localDate(new Date(now))),
        };
      case "check":
        return {
          ...entry,
          pendingAloud: undefined,
          readDays: addActivityDay(aloudDays(entry), localDate(new Date(now))),
          checks: [...entry.checks, { ...event.record, at: now }].slice(
            -MAX_READER_CHECKS,
          ),
        };
      case "self-smooth":
        return { ...entry, selfSmooth: event.value ? now : null };
    }
  };
  return touch(state, event.id, now, change, looking);
}

/** Looking at the word list of a text is not reading it. */
export const begun = (entry: ReaderPassageProgress | undefined): boolean =>
  Boolean(
    entry &&
    (entry.step !== "preview" ||
      entry.questions ||
      entry.checks.length ||
      entry.quietDays?.length),
  );

/** Where to continue: the most recently touched unfinished passage. */
export function currentPassageId(
  state: ReaderState | undefined,
): string | null {
  const entries = Object.entries(state?.passages ?? {})
    // Going back into a finished text does not make it unfinished.
    .filter(
      ([, entry]) =>
        entry.step !== "summary" &&
        begun(entry) &&
        !entry.checks.length &&
        !entry.quietDays?.length,
    )
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  return entries[0]?.[0] ?? null;
}

export function aloudDays(entry: ReaderPassageProgress): string[] {
  return (
    entry.readDays ?? entry.checks.map((check) => localDate(new Date(check.at)))
  );
}

/** Question numbers of a passage whose latest answer is still wrong. */
export function wrongQuestions(
  id: string,
  entry: ReaderPassageProgress | undefined,
): number[] {
  const questions = findPassage(id)?.questions ?? [];
  if (!entry?.choices) return [];
  return questions.flatMap((question, index) =>
    entry.choices![index] === question.answer ? [] : [index],
  );
}

/**
 * How a text stands in a list, the same on every page: what was achieved comes first, and
 * reading aloud is a choice rather than something left undone.
 */
/** The first try and the latest one, told apart where they differ. */
function scores({ questions, firstQuestions }: ReaderPassageProgress): string {
  const now = `${questions!.correct}/${questions!.answered}`;
  // The first result is kept apart from the second try on. Until then there is only one.
  const first = firstQuestions
    ? `${firstQuestions.correct}/${firstQuestions.answered}`
    : now;
  return `第一次答对 ${first}${first === now ? "" : `，最近 ${now}`}`;
}
export function readingMark(
  id: string,
  entry: ReaderPassageProgress | undefined,
): {
  /** Something to go on with, or "" */
  todo: string;
  done: string;
  aloud: string;
} {
  if (!entry || !begun(entry)) return { todo: "", done: "", aloud: "" };
  const wrong = wrongQuestions(id, entry).length;
  const read =
    entry.step === "summary" ||
    entry.checks.length > 0 ||
    Boolean(entry.quietDays?.length);
  const { questions } = entry;
  return {
    todo: !read ? "继续读" : wrong ? `${wrong} 题再练` : "",
    done: read ? `✓ 精读完成${questions ? `，${scores(entry)}` : ""}` : "",
    aloud: !read
      ? ""
      : entry.pendingAloud
        ? "可选 · 朗读练习"
        : entry.checks.length
          ? "朗读过了"
          : "",
  };
}

/** Everything left to do in passages already read, most recent first. */
export function readerTasks(state: ReaderState | undefined) {
  const entries = Object.entries(state?.passages ?? {}).sort((a, b) =>
    b[1].lastAt.localeCompare(a[1].lastAt),
  );
  const named = (id: string) => ({ id, title: findPassage(id)!.titleZh });
  return {
    mistakes: entries.flatMap(([id, entry]) => {
      const wrong = wrongQuestions(id, entry).length;
      return wrong ? [{ ...named(id), wrong }] : [];
    }),
    aloud: entries.flatMap(([id, entry]) =>
      entry.pendingAloud ? [named(id)] : [],
    ),
  };
}

/** The home card always opens the passage described on it. */
export function readerToday(state: ReaderState | undefined, day: string) {
  const entries = Object.entries(state?.passages ?? {});
  const pending = entries
    .filter(([, e]) => e.pendingAloud)
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt))[0]?.[0];
  const aloud = entries.some(([, e]) => aloudDays(e).includes(day));
  const quiet = entries.some(([, e]) => e.quietDays?.includes(day));
  const current = currentPassageId(state);
  const passage =
    findPassage(current ?? pending ?? "") ??
    readerPassages.find((p) => !begun(state?.passages[p.id])) ??
    readerPassages[0];
  return {
    done: aloud || quiet,
    aloud,
    quiet,
    pending: pending ?? null,
    id: passage.id,
    title: passage.titleZh,
    started: Boolean(current || pending),
  };
}
