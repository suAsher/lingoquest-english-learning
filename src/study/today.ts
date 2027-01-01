import { localDate } from "../learning/activity-dates";
import type { Progress } from "../learning/types";
import { correction } from "../learning/evidence";
import { listenCatalog, parseEpisodeId } from "../listen/catalog";
import { listenReviews, type ListenReview } from "../listen/state";
import { aloudDays, readerTasks, readerToday } from "../reader/state";
import { findPassage } from "../reader/content";
import {
  addDays,
  buildSession,
  createVocabState,
  bandStats,
  dueRanks,
  reviewPreview,
  savedReviews,
} from "../vocab/engine";
import type { DailyWords } from "../vocab/types";
import { scenes, starterLesson } from "./starter";

const kinds = {
  blind: "盲听",
  dictation: "听写",
  word: "收藏词",
  pattern: "句型",
  speak: "开口",
};
export function reviewDetails(r: ListenReview, today: string) {
  const { storyId, n } = parseEpisodeId(r.id);
  const title = listenCatalog
    .find((s) => s.id === storyId)
    ?.episodes.find((e) => e.n === n)?.titleZh;
  return {
    ...r,
    source: kinds[r.kind] + " · 《" + title + "》",
    when: whenText(r.due, today),
  };
}
const whenText = (due: string, today: string) =>
  due <= today
    ? "现在练"
    : due === addDays(today, 1)
      ? "明天"
      : `${Number(due.slice(5, 7))} 月 ${Number(due.slice(8))} 日`;

export function studyToday(
  record: Progress,
  today: string,
  minutes: DailyWords,
  /** The series a new learner chose. It only decides the very first warm-up. */
  goal?: string,
) {
  const state = record.vocab ?? createVocabState();
  const plan = buildSession(state, today, minutes);
  const log = state.log[today];
  const bands = bandStats(state);
  const vocab = {
    reviews: plan.reviews.length,
    fresh: plan.fresh.length,
    priority: plan.priority.total,
    known: bands.reduce((sum, b) => sum + b.learning + b.solid, 0),
    pending: bands.reduce((sum, b) => sum + b.pending, 0),
    forecast: reviewPreview(state, today),
    done:
      plan.reviews.length + plan.fresh.length === 0 &&
      Boolean(log && log.r + log.n + (log.k ?? 0) > 0),
  };
  const listened = Object.values(record.listen?.episodes ?? {}).some(
    (e) => e.done === today,
  );
  const reading = readerToday(record.reader, today);
  const chosen =
    !record.starter && scenes.some((scene) => scene.id === goal)
      ? goal
      : undefined;
  const starter = starterLesson(record.starter, today, chosen);
  const reviews = listenReviews(record.listen, "9999-12-31").map((r) =>
    reviewDetails(r, today),
  );
  const phrases = savedReviews(record.vocab).map((item) => ({
    ...item,
    title: findPassage(item.at.split(":")[0])?.titleZh ?? "",
  }));
  const warmup = record.starter?.days.includes(today) ?? false;
  return {
    vocab,
    listened,
    reading,
    starter,
    reviews,
    /** Saved in a text. They come back with their sentence. */
    phrases,
    warmup,
    placed: state.placements.length > 0,
    readingTasks: readerTasks(record.reader),
    pendingTitle: reading.pending
      ? findPassage(reading.pending)?.titleZh
      : null,
    finished: Number(vocab.done) + Number(listened) + Number(reading.done),
  };
}

export interface DueItem {
  key: string;
  kind: "mistake" | "review" | "phrase" | "aloud";
  name: string;
  note: string;
  /** The text to open. */
  id?: string;
  review?: ReturnType<typeof reviewDetails>;
  phrase?: { rank: number; term: string };
}
export interface DueGroup {
  id: "today" | "tomorrow" | "later" | "saved" | "optional";
  name: string;
  items: DueItem[];
}
/**
 * What waits, told apart by when and whether it has to be done. Only the first group is today's
 * work: reading aloud is a choice, and what is planned for later is no debt.
 */
export function dueGroups(
  {
    reviews,
    readingTasks,
    phrases = [],
  }: Pick<ReturnType<typeof studyToday>, "reviews" | "readingTasks"> &
    Partial<Pick<ReturnType<typeof studyToday>, "phrases">>,
  today: string,
): DueGroup[] {
  const rows = (list: typeof reviews): DueItem[] =>
    list.map((review) => ({
      key: [review.id, review.kind, review.index, review.label].join("-"),
      kind: "review",
      name: review.label,
      note: `${review.source} · ${review.when}`,
      review,
    }));
  const met = (list: typeof phrases): DueItem[] =>
    list.map(({ key, rank, term, title, due }) => ({
      key: "phrase-" + key,
      kind: "phrase",
      name: term,
      note: `收藏词 · 《${title}》 · ${whenText(due, today)}`,
      phrase: { rank, term },
    }));
  const waiting = reviews.filter(({ due }) => due > today);
  const words = waiting.filter(({ kind }) => kind === "word");
  const questions = waiting.filter(({ kind }) => kind !== "word");
  const tomorrow = addDays(today, 1);
  const groups: DueGroup[] = [
    {
      id: "today",
      name: "今天要复习",
      items: [
        ...readingTasks.mistakes.map(
          ({ id, title, wrong }): DueItem => ({
            key: "mistake-" + id,
            kind: "mistake",
            id,
            name: `《${title}》${wrong} 题再练一次`,
            note: "阅读题 · 现在练",
          }),
        ),
        ...rows(reviews.filter(({ due }) => due <= today)),
        ...met(phrases.filter(({ due }) => due <= today)),
      ],
    },
    {
      id: "tomorrow",
      name: "明天安排",
      items: rows(questions.filter(({ due }) => due === tomorrow)),
    },
    {
      id: "later",
      name: "以后安排",
      items: rows(questions.filter(({ due }) => due > tomorrow)),
    },
    {
      id: "saved",
      name: "收藏的词句",
      items: [...rows(words), ...met(phrases.filter(({ due }) => due > today))],
    },
    {
      id: "optional",
      name: "可选 · 朗读",
      items: readingTasks.aloud.map(({ id, title }) => ({
        key: "aloud-" + id,
        kind: "aloud",
        id,
        name: `《${title}》`,
        note: "精读已完成，朗读可选",
      })),
    },
  ];
  return groups.filter(({ id, items }) => id === "today" || items.length);
}

/** One line to end the day with: what tomorrow starts from. */
export function tomorrowNote(record: Progress, today: string): string {
  const day = addDays(today, 1);
  const words = dueRanks(record.vocab ?? createVocabState(), day).length;
  const reviews = listenReviews(record.listen, day);
  const questions = reviews.filter(({ kind }) => kind !== "word").length;
  const saved =
    reviews.length -
    questions +
    savedReviews(record.vocab).filter(({ due }) => due <= day).length;
  const parts = [
    words && `${words} 个词`,
    questions && `${questions} 道题`,
    saved && `${saved} 个收藏的原句`,
  ].filter(Boolean);
  return parts.length
    ? `明天先复习 ${parts.join("、")}。`
    : "明天没有要复习的，接着学新的就好。";
}

export interface DoneToday {
  /** New words, words answered and words the learner said they knew. */
  words: { fresh: number; answered: number; correct: number };
  episodes: { id: string; story: string; n: number; title: string }[];
  texts: { id: string; title: string }[];
  /** Questions first missed and answered right today. */
  corrected: number;
}
/** What was really finished today, so that it is never mixed up with what comes next. */
export function doneToday(record: Progress, today: string): DoneToday {
  const log = record.vocab?.log[today];
  const on = (at: string | undefined) =>
    Boolean(at) && localDate(new Date(at!)) === today;
  const episodes = Object.entries(record.listen?.episodes ?? {})
    .filter(([, entry]) => entry.done === today)
    .sort((a, b) => a[1].lastAt.localeCompare(b[1].lastAt))
    .flatMap(([id]) => {
      const { storyId, n } = parseEpisodeId(id);
      const story = listenCatalog.find((item) => item.id === storyId);
      const episode = story?.episodes.find((item) => item.n === n);
      return story && episode
        ? [{ id, story: story.titleZh, n, title: episode.titleZh }]
        : [];
    });
  const texts = Object.entries(record.reader?.passages ?? {})
    .filter(
      ([, entry]) =>
        entry.quietDays?.includes(today) || aloudDays(entry).includes(today),
    )
    .sort((a, b) => a[1].lastAt.localeCompare(b[1].lastAt))
    .map(([id]) => ({ id, title: findPassage(id)?.titleZh ?? "" }));
  const corrected = Object.values(record.evidence?.items ?? {})
    .flatMap((slots) => Object.values(slots))
    .filter((entry) => on(correction(entry)?.at)).length;
  return {
    words: {
      fresh: log?.n ?? 0,
      answered: log?.r ?? 0,
      correct: log?.c ?? 0,
    },
    episodes,
    texts,
    corrected,
  };
}
