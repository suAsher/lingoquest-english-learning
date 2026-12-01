import { episodeId, isCheckId, isEpisodeId, listenCatalog } from "./catalog";
import {
  LISTEN_STEPS,
  type ListenCheckResult,
  type ListenEpisodeProgress,
  type ListenState,
  type ListenStep,
} from "./types";

export const MAX_CHECK_ATTEMPTS = 5;
const INVALID = "听力记录格式无效，请保留备份后重试。";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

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

function parseEpisode(value: unknown): ListenEpisodeProgress {
  const raw = object(value);
  let blind: ListenEpisodeProgress["blind"] = null;
  if (raw.blind !== null) {
    const item = object(raw.blind);
    blind = {
      plays: count(item.plays, 1000),
      answered: count(item.answered, 10),
      correct: count(item.correct, 10),
    };
    if (blind.correct > blind.answered) fail();
  }
  let dictation: ListenEpisodeProgress["dictation"] = null;
  if (raw.dictation !== null) {
    const item = object(raw.dictation);
    dictation = {
      total: count(item.total, 20),
      firstTry: count(item.firstTry, 20),
      shown: count(item.shown, 20),
    };
    if (dictation.firstTry + dictation.shown > dictation.total) fail();
  }
  // Records saved before 0.21 have no pattern or speak fields.
  let pattern: ListenEpisodeProgress["pattern"] = null;
  if (raw.pattern !== null && raw.pattern !== undefined) {
    const item = object(raw.pattern);
    pattern = {
      items: count(item.items, 30),
      firstTry: count(item.firstTry, 30),
    };
    if (pattern.firstTry > pattern.items) fail();
  }
  let speak: ListenEpisodeProgress["speak"] = null;
  if (raw.speak !== null && raw.speak !== undefined) {
    const item = object(raw.speak);
    speak = {
      answers: count(item.answers, 10),
      keywordHits: count(item.keywordHits, 60),
      keywordTotal: count(item.keywordTotal, 60),
      selfOk: count(item.selfOk, 10),
    };
    if (speak.keywordHits > speak.keywordTotal || speak.selfOk > speak.answers)
      fail();
  }
  // "shadow" was a step of its own before 0.21; it now lives inside "speak".
  const step = raw.step === "shadow" ? "speak" : raw.step;
  if (!LISTEN_STEPS.includes(step as ListenStep)) fail();
  if (
    raw.done !== null &&
    (typeof raw.done !== "string" || !DAY.test(raw.done))
  )
    fail();
  return {
    openedAt: timestamp(raw.openedAt),
    lastAt: timestamp(raw.lastAt),
    step: step as ListenStep,
    blind,
    reveals: count(raw.reveals),
    lookups: count(raw.lookups),
    dictation,
    pattern,
    speak,
    done: raw.done as string | null,
  };
}

function parseCheckResult(value: unknown): ListenCheckResult {
  const raw = object(value);
  const result = {
    at: timestamp(raw.at),
    plays: count(raw.plays, 20),
    correct: count(raw.correct, 10),
    total: count(raw.total, 10),
  };
  if (result.correct > result.total) fail();
  return result;
}

export function parseListenState(value: unknown): ListenState {
  const raw = object(value);
  const entries = Object.entries(object(raw.episodes));
  if (entries.length > 2000) fail();
  const checks =
    raw.checks === undefined ? [] : Object.entries(object(raw.checks));
  if (checks.length > 500) fail();
  // Retired episodes and checks are dropped instead of failing the whole backup.
  const kept = checks
    .filter(([id]) => isCheckId(id))
    .map(([id, list]): [string, ListenCheckResult[]] => {
      if (!Array.isArray(list) || list.length > MAX_CHECK_ATTEMPTS) fail();
      return [id, list.map(parseCheckResult)];
    });
  return {
    episodes: Object.fromEntries(
      entries
        .filter(([id]) => isEpisodeId(id))
        .map(([id, entry]) => [id, parseEpisode(entry)]),
    ),
    ...(kept.length ? { checks: Object.fromEntries(kept) } : {}),
  };
}

export const createListenState = (): ListenState => ({ episodes: {} });

export type ListenEvent =
  | { type: "open"; id: string }
  | { type: "step"; id: string; step: ListenStep }
  | {
      type: "blind";
      id: string;
      plays: number;
      answered: number;
      correct: number;
    }
  | { type: "aid"; id: string; aid: "reveal" | "lookup" }
  | {
      type: "dictation";
      id: string;
      total: number;
      firstTry: number;
      shown: number;
    }
  | { type: "pattern"; id: string; items: number; firstTry: number }
  | {
      type: "speak";
      id: string;
      answers: number;
      keywordHits: number;
      keywordTotal: number;
      selfOk: number;
    }
  | { type: "done"; id: string; day: string };

export function applyListenEvent(
  state: ListenState | undefined,
  event: ListenEvent,
  now = new Date().toISOString(),
): ListenState {
  const base = state ?? createListenState();
  if (!isEpisodeId(event.id)) return base;
  const previous: ListenEpisodeProgress = base.episodes[event.id] ?? {
    openedAt: now,
    lastAt: now,
    step: "blind",
    blind: null,
    reveals: 0,
    lookups: 0,
    dictation: null,
    pattern: null,
    speak: null,
    done: null,
  };
  let next = previous;
  switch (event.type) {
    case "open":
      break;
    case "step":
      next = { ...previous, step: event.step };
      break;
    case "blind":
      // Only the first blind attempt is kept: later ones are no longer "unseen".
      if (!previous.blind)
        next = {
          ...previous,
          blind: {
            plays: Math.min(event.plays, 1000),
            answered: Math.min(event.answered, 10),
            correct: Math.min(event.correct, event.answered, 10),
          },
        };
      break;
    case "aid":
      next =
        event.aid === "reveal"
          ? { ...previous, reveals: Math.min(previous.reveals + 1, 100_000) }
          : { ...previous, lookups: Math.min(previous.lookups + 1, 100_000) };
      break;
    case "dictation":
      next = {
        ...previous,
        dictation: {
          total: Math.min(event.total, 20),
          firstTry: Math.min(event.firstTry, event.total, 20),
          shown: Math.min(
            event.shown,
            Math.max(0, event.total - event.firstTry),
            20,
          ),
        },
      };
      break;
    case "pattern":
      next = {
        ...previous,
        pattern: {
          items: Math.min(event.items, 30),
          firstTry: Math.min(event.firstTry, event.items, 30),
        },
      };
      break;
    case "speak":
      next = {
        ...previous,
        speak: {
          answers: Math.min(event.answers, 10),
          keywordHits: Math.min(event.keywordHits, event.keywordTotal, 60),
          keywordTotal: Math.min(event.keywordTotal, 60),
          selfOk: Math.min(event.selfOk, event.answers, 10),
        },
      };
      break;
    case "done":
      next = { ...previous, step: "summary", done: previous.done ?? event.day };
      break;
  }
  return {
    ...base,
    episodes: { ...base.episodes, [event.id]: { ...next, lastAt: now } },
  };
}

/** Record one stage-check attempt. Early attempts are kept so the first stays visible. */
export function recordCheck(
  state: ListenState | undefined,
  id: string,
  result: Omit<ListenCheckResult, "at">,
  now = new Date().toISOString(),
): ListenState {
  const base = state ?? createListenState();
  if (!isCheckId(id)) return base;
  const previous = base.checks?.[id] ?? [];
  if (previous.length >= MAX_CHECK_ATTEMPTS) return base;
  const entry: ListenCheckResult = {
    at: now,
    plays: Math.min(result.plays, 20),
    total: Math.min(result.total, 10),
    correct: Math.min(result.correct, result.total, 10),
  };
  return { ...base, checks: { ...base.checks, [id]: [...previous, entry] } };
}

/** Continue the latest unfinished episode; otherwise the next unopened one, story by story. */
export function nextEpisodeId(state: ListenState | undefined): string | null {
  const episodes = state?.episodes ?? {};
  const unfinished = Object.entries(episodes)
    .filter(([, entry]) => !entry.done)
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  if (unfinished[0]) return unfinished[0][0];
  // Stay in the storyline touched most recently.
  const recent = Object.entries(episodes).sort((a, b) =>
    b[1].lastAt.localeCompare(a[1].lastAt),
  )[0]?.[0];
  const recentStory = recent?.slice(0, recent.lastIndexOf("-"));
  const ordered = [
    ...listenCatalog.filter((story) => story.id === recentStory),
    ...listenCatalog.filter((story) => story.id !== recentStory),
  ];
  for (const story of ordered)
    for (const episode of story.episodes) {
      const id = episodeId(story.id, episode.n);
      if (!episodes[id]) return id;
    }
  return null;
}

export const doneCount = (state: ListenState | undefined, storyId?: string) =>
  Object.entries(state?.episodes ?? {}).filter(
    ([id, entry]) =>
      entry.done && (!storyId || id.slice(0, id.lastIndexOf("-")) === storyId),
  ).length;
