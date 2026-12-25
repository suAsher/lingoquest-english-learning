import type { Progress } from "../learning/types";
import { listenCatalog, parseEpisodeId } from "../listen/catalog";
import { listenReviews, type ListenReview } from "../listen/state";
import { readerTasks, readerToday } from "../reader/state";
import { findPassage } from "../reader/content";
import {
  addDays,
  buildSession,
  createVocabState,
  bandStats,
  reviewPreview,
} from "../vocab/engine";
import type { MinutesChoice } from "../vocab/types";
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
    when:
      r.due <= today
        ? "现在练"
        : r.due === addDays(today, 1)
          ? "明天"
          : r.due.slice(5),
  };
}

export function studyToday(
  record: Progress,
  today: string,
  minutes: MinutesChoice,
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
  const warmup = record.starter?.days.includes(today) ?? false;
  return {
    vocab,
    listened,
    reading,
    starter,
    reviews,
    warmup,
    placed: state.placements.length > 0,
    readingTasks: readerTasks(record.reader),
    pendingTitle: reading.pending
      ? findPassage(reading.pending)?.titleZh
      : null,
    finished: Number(vocab.done) + Number(listened) + Number(reading.done),
  };
}
