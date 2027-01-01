import {
  episodeId,
  isCheckId,
  isEpisodeId,
  listenCatalog,
  parseEpisodeId,
} from "./catalog";
import { MAX_BOOK, VOCAB_SIZE } from "../vocab/engine";
import { addActivityDay, parseActivityDays } from "../learning/activity-dates";
import {
  LISTEN_STEPS,
  type AlsoReview,
  type ListenCheckResult,
  type ListenEpisodeProgress,
  type ListenReview,
  type ListenState,
  type ListenStep,
  type StoredReview,
} from "./types";

export type { ListenReview } from "./types";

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

function validDay(value: unknown): value is string {
  return (
    typeof value === "string" &&
    DAY.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

type ReviewItem = StoredReview;
const MAX_ALSO = 5;
// All series share the same template: 2 gist, 3 dictations, 3 × 3 drills, 2 answers + retell.
const LAST_INDEX = {
  blind: 1,
  dictation: 2,
  pattern: 8,
  speak: 2,
  word: VOCAB_SIZE,
};
const MAX_REVIEWS = MAX_BOOK + 17;

function parseReview(value: unknown): ReviewItem {
  const item = object(value);
  if (
    typeof item.kind !== "string" ||
    !Object.prototype.hasOwnProperty.call(LAST_INDEX, item.kind)
  )
    fail();
  const kind = item.kind as ListenReview["kind"];
  const index = count(item.index, LAST_INDEX[kind]);
  if (
    (kind === "word" && index === 0) ||
    typeof item.label !== "string" ||
    !item.label.trim() ||
    item.label.length > 180 ||
    !validDay(item.due)
  )
    fail();
  const also = item.also === undefined ? [] : parseAlso(kind, index, item.also);
  return {
    kind,
    index,
    label: item.label,
    due: item.due,
    ...(item.line === undefined ? {} : { line: count(item.line, 200) }),
    ...(item.plain === true ? { plain: true as const } : {}),
    ...(also.length ? { also } : {}),
  };
}

function parseAlso(
  kind: ListenReview["kind"],
  index: number,
  value: unknown,
): AlsoReview[] {
  if (kind !== "word" || !Array.isArray(value) || value.length > MAX_ALSO)
    fail();
  return value.map((entry) => {
    const { label, due, line, plain } = parseReview({
      ...object(entry),
      kind,
      index,
      also: undefined,
    });
    return {
      label,
      due,
      ...(line === undefined ? {} : { line }),
      ...(plain ? { plain } : {}),
    };
  });
}

/** Two meanings of one word are separate tasks. */
const sameTask = (
  a: Pick<ListenReview, "label" | "plain">,
  b: Pick<ListenReview, "label" | "plain">,
) => a.label === b.label && Boolean(a.plain) === Boolean(b.plain);

const tasksOf = ({ also = [], ...item }: ReviewItem): ReviewItem[] => [
  item,
  ...also.map((other) => ({ kind: item.kind, index: item.index, ...other })),
];
const packed = ([first, ...others]: ReviewItem[]): ReviewItem[] =>
  first
    ? [
        {
          ...first,
          ...(others.length
            ? {
                also: others
                  .slice(0, MAX_ALSO)
                  .map(({ kind: _kind, index: _index, ...other }) => other),
              }
            : {}),
        },
      ]
    : [];

/** All waiting tasks of an episode, one entry per meaning. */
export const episodeReviews = (
  id: string,
  entry: ListenEpisodeProgress | undefined,
): ListenReview[] =>
  (entry?.reviews ?? []).flatMap(tasksOf).map((item) => ({ ...item, id }));

export function listenReviews(
  state: ListenState | undefined,
  today: string,
): ListenReview[] {
  return Object.entries(state?.episodes ?? {})
    .flatMap(([id, entry]) =>
      episodeReviews(id, entry).filter((item) => item.due <= today),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
}

/** Removing a book entry cancels its reminders, without recording a learning day or a visit. */
export function removeWordReviews(
  state: ListenState | undefined,
  rank: number,
  /** Which of the word's tasks to remove. All of them when left out. */
  only: (task: Pick<ListenReview, "label" | "plain">) => boolean = () => true,
): ListenState | undefined {
  if (!state) return state;
  let episodes = state.episodes;
  for (const [id, entry] of Object.entries(state.episodes)) {
    if (!entry.reviews) continue;
    let changed = false;
    const reviews = entry.reviews.flatMap((item) => {
      if (item.kind !== "word" || item.index !== rank) return [item];
      const tasks = tasksOf(item);
      const kept = tasks.filter((task) => !only(task));
      if (kept.length === tasks.length) return [item];
      changed = true;
      return packed(kept);
    });
    if (!changed) continue;
    if (episodes === state.episodes) episodes = { ...episodes };
    episodes[id] = { ...entry };
    if (reviews.length) episodes[id].reviews = reviews;
    else delete episodes[id].reviews;
  }
  return episodes === state.episodes ? state : { ...state, episodes };
}

export function canFinishEpisode(entry?: ListenEpisodeProgress) {
  return Boolean(
    entry?.blind &&
    entry.blind.plays > 0 &&
    entry.blind.answered === LAST_INDEX.blind + 1,
  );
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
      ...(item.self === undefined ? {} : { self: count(item.self, 30) }),
    };
    if (pattern.firstTry + (pattern.self ?? 0) > pattern.items) fail();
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
  if (raw.done !== null && !validDay(raw.done)) fail();
  if (raw.skipped !== undefined && !validDay(raw.skipped)) fail();
  if (raw.favorite !== undefined && typeof raw.favorite !== "boolean") fail();
  const reviews = raw.reviews === undefined ? [] : raw.reviews;
  if (!Array.isArray(reviews) || reviews.length > MAX_REVIEWS) fail();
  const items = reviews.map(parseReview);
  if (
    new Set(items.map((item) => item.kind + item.index)).size !== items.length
  )
    fail();
  const reviewDays =
    raw.reviewDays === undefined ? [] : parseActivityDays(raw.reviewDays);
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
    ...(raw.skipped ? { skipped: raw.skipped } : {}),
    ...(raw.favorite ? { favorite: true } : {}),
    ...(items.length ? { reviews: items } : {}),
    ...(reviewDays.length ? { reviewDays } : {}),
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
    ...(listenCatalog.some(({ id }) => id === raw.course)
      ? { course: raw.course as string }
      : {}),
  };
}

export const createListenState = (): ListenState => ({ episodes: {} });

export type ListenEvent =
  /** `course` when the learner chose to go on with this series. */
  | { type: "open"; id: string; course?: boolean }
  | { type: "skip"; id: string; day: string }
  | { type: "favorite"; id: string; value: boolean }
  | ({ type: "review"; day?: string } & ListenReview)
  | ({ type: "reviewed"; day?: string } & Pick<
      ListenReview,
      "id" | "kind" | "index"
    > &
      Partial<Pick<ListenReview, "label" | "plain">>)
  | { type: "step"; id: string; step: ListenStep }
  | {
      type: "blind";
      id: string;
      day?: string;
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
  | {
      type: "pattern";
      id: string;
      items: number;
      firstTry: number;
      self?: number;
    }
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
  let reviewDay: string | undefined;
  switch (event.type) {
    case "open":
      if (previous.skipped) {
        next = { ...previous };
        delete next.skipped;
      }
      break;
    case "skip":
      if (previous.done || !validDay(event.day)) return base;
      next = { ...previous, skipped: event.day };
      break;
    case "favorite":
      next = { ...previous };
      if (event.value) next.favorite = true;
      else delete next.favorite;
      break;
    case "review":
    case "reviewed": {
      const reviews = previous.reviews ?? [];
      const remaining = reviews.filter(
        (item) => item.kind !== event.kind || item.index !== event.index,
      );
      const waiting = reviews.find((item) => !remaining.includes(item));
      const tasks = waiting ? tasksOf(waiting) : [];
      // Only words can have several meanings. Older events name no meaning and mean the first.
      const label = event.kind === "word" ? event.label : undefined;
      const task = label
        ? tasks.find((item) => sameTask(item, { ...event, label }))
        : tasks[0];
      if (task) reviewDay = event.day;
      const others = tasks.filter((item) => item !== task);
      if (event.type === "review") {
        if (remaining.length >= MAX_REVIEWS || others.length > MAX_ALSO)
          return base;
        const { also: _also, ...added } = parseReview({
          ...event,
          also: undefined,
        });
        remaining.push(...packed([...others, added]));
      } else if (!task) return base;
      // Right again before the day it is due shows memory of today. It still comes back then,
      // a saved word like any question.
      else if (validDay(event.day) && task.due > event.day)
        remaining.push(...packed(tasks));
      else remaining.push(...packed(others));
      next = { ...previous };
      if (remaining.length) next.reviews = remaining;
      else delete next.reviews;
      break;
    }
    case "step":
      next = { ...previous, step: event.step };
      break;
    case "blind":
      // Only the first blind attempt is kept: later ones are no longer "unseen".
      if (event.plays < 1 || event.answered !== LAST_INDEX.blind + 1)
        return base;
      if (canFinishEpisode(previous)) reviewDay = event.day;
      else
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
      // The first round is a result. Practising again is recorded question by question.
      if (previous.dictation) {
        next = { ...previous };
        break;
      }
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
      if (previous.pattern) {
        next = { ...previous };
        break;
      }
      next = {
        ...previous,
        pattern: {
          items: Math.min(event.items, 30),
          firstTry: Math.min(event.firstTry, event.items, 30),
          ...(event.self
            ? {
                self: Math.min(
                  event.self,
                  Math.max(0, event.items - event.firstTry),
                  30,
                ),
              }
            : {}),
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
      if (!canFinishEpisode(previous) || !validDay(event.day)) return base;
      next = { ...previous, step: "summary", done: previous.done ?? event.day };
      delete next.skipped;
      break;
  }
  if (validDay(reviewDay)) {
    const reviewDays = addActivityDay(previous.reviewDays, reviewDay);
    next = { ...next, reviewDays };
  }
  const episodes = { ...base.episodes };
  // The order tells which one was finished last, where the day alone cannot.
  if (next.done && !previous.done) delete episodes[event.id];
  return {
    ...base,
    ...(event.type === "open" && event.course
      ? { course: storyOf(event.id) }
      : {}),
    episodes: { ...episodes, [event.id]: { ...next, lastAt: now } },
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

const storyOf = (id: string) => id.slice(0, id.lastIndexOf("-"));
const isOpen = (entry: ListenEpisodeProgress | undefined) =>
  !entry?.done && !entry?.skipped;

/**
 * The series the learner follows. Practising a sentence of another one, or hearing an episode
 * for a workplace task, does not change it. Records from before it was stored: the series with
 * the most episodes heard that is not finished yet.
 */
export function courseOf(state: ListenState | undefined): string | null {
  if (state?.course) return state.course;
  const heard = new Map<string, { count: number; at: string }>();
  for (const [id, entry] of Object.entries(state?.episodes ?? {})) {
    if (!entry.blind && !entry.done) continue;
    const { count, at } = heard.get(storyOf(id)) ?? { count: 0, at: "" };
    heard.set(storyOf(id), {
      count: count + 1,
      at: entry.openedAt > at ? entry.openedAt : at,
    });
  }
  const left = (story: string) =>
    listenCatalog
      .find((item) => item.id === story)
      ?.episodes.some((item) =>
        isOpen(state?.episodes[episodeId(story, item.n)]),
      );
  const [first] = [...heard].sort(
    ([a, x], [b, y]) =>
      Number(left(b)) - Number(left(a)) ||
      y.count - x.count ||
      y.at.localeCompare(x.at),
  );
  return first?.[0] ?? null;
}

/** The episode finished last. Of one day, the one recorded last. */
function latestDone(
  state: ListenState | undefined,
  story: string,
): string | null {
  let latest: [string, string] | null = null;
  for (const [id, { done }] of Object.entries(state?.episodes ?? {}))
    if (done && storyOf(id) === story && (!latest || done >= latest[1]))
      latest = [id, done];
  return latest?.[0] ?? null;
}
/**
 * Where a series goes on: the episode after the one finished last, wherever that was, then any
 * left out before. Every page that says "go on" takes it from here.
 */
export function followingIn(
  state: ListenState | undefined,
  story: string,
): string | null {
  const ids =
    listenCatalog
      .find(({ id }) => id === story)
      ?.episodes.map(({ n }) => episodeId(story, n)) ?? [];
  const open = ids.filter((id) => isOpen(state?.episodes[id]));
  const last = ids.indexOf(latestDone(state, story) ?? "");
  return open.find((id) => ids.indexOf(id) > last) ?? open[0] ?? null;
}

/**
 * Where the followed series goes on: an episode begun in it, the one after the last finished,
 * then any left out before. After its end the series next in the list follows.
 */
export function nextEpisodeId(
  state: ListenState | undefined,
  /** Whether a first listen is half done. Only the device knows. */
  begun: (id: string) => boolean = () => false,
): string | null {
  const episodes = state?.episodes ?? {};
  const course = courseOf(state);
  if (!course) {
    // Nothing heard yet: an episode that was opened, not one that only lent a sentence.
    const [opened] = Object.entries(episodes)
      .filter(([, e]) => isOpen(e) && !e.reviews && !e.pattern)
      .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
    if (opened) return opened[0];
  }
  const from = Math.max(
    0,
    listenCatalog.findIndex(({ id }) => id === course),
  );
  for (const story of [
    ...listenCatalog.slice(from),
    ...listenCatalog.slice(0, from),
  ]) {
    const ids = story.episodes.map(({ n }) => episodeId(story.id, n));
    const open = ids.filter((id) => isOpen(episodes[id]));
    const [half] = open
      .filter((id) => canFinishEpisode(episodes[id]) || begun(id))
      .sort((a, b) =>
        (episodes[b]?.lastAt ?? "").localeCompare(episodes[a]?.lastAt ?? ""),
      );
    if (half) return half;
    const next = followingIn(state, story.id);
    if (next) return next;
  }
  return Object.entries(episodes).find(([, entry]) => !entry.done)?.[0] ?? null;
}

/** The next episode of the same series that is still open, so a course can be followed on. */
export function nextInStory(
  state: ListenState | undefined,
  id: string,
): string | null {
  const { storyId, n } = parseEpisodeId(id);
  const story = listenCatalog.find((item) => item.id === storyId);
  const next = story?.episodes.find((episode) => {
    const entry = state?.episodes[episodeId(storyId, episode.n)];
    return episode.n > n && !entry?.done && !entry?.skipped;
  });
  return next ? episodeId(storyId, next.n) : null;
}

export const doneCount = (state: ListenState | undefined, storyId?: string) =>
  Object.entries(state?.episodes ?? {}).filter(
    ([id, entry]) =>
      entry.done && (!storyId || id.slice(0, id.lastIndexOf("-")) === storyId),
  ).length;

/**
 * A stage check tells how the story went on. Until the episode before it was heard, only its
 * place is named. It can still be taken.
 */
export const checkSpoils = (
  state: ListenState | undefined,
  storyId: string,
  after: number,
) =>
  !state?.episodes[episodeId(storyId, after)]?.blind &&
  !state?.checks?.[`${storyId}-c${after}`]?.length;
