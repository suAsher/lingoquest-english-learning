import type { Progress } from "../learning/types";
import { localDate } from "../learning/activity-dates";
import { listenReviews } from "../listen/state";
import {
  dueGroups,
  reviewDetails,
  type DueItem,
  type DuePart,
} from "../study/today";
import { readerTasks } from "../reader/state";
import {
  addDays,
  createVocabState,
  dueRanks,
  savedReviews,
} from "../vocab/engine";
import { findPassage } from "../reader/content";
import type { ContinueTo } from "./Starter";
export default function ReviewList({
  progress,
  open,
  all = false,
}: {
  progress: Progress;
  open: (target: ContinueTo) => void;
  all?: boolean;
}) {
  const today = localDate();
  const reviews = listenReviews(progress.listen, "9999-12-31").map((r) =>
    reviewDetails(r, today),
  );
  const vocab = progress.vocab ?? createVocabState();
  const waits = dueRanks(vocab, today).length;
  const [now, ...others] = dueGroups(
    {
      reviews,
      readingTasks: readerTasks(progress.reader),
      phrases: savedReviews(progress.vocab).map((item) => ({
        ...item,
        title: findPassage(item.at.split(":")[0])?.titleZh ?? "",
      })),
      words: {
        today: waits,
        tomorrow: dueRanks(vocab, addDays(today, 1)).length - waits,
      },
    },
    today,
  );
  if (!now.total && !others.length) return null;
  const count = (parts: DuePart[]) =>
    parts.map(({ name, count, unit }) => `${name} ${count} ${unit}`).join("，");
  const row = ({ key, name, note, id, review, phrase }: DueItem) => (
    <button
      key={key}
      type="button"
      onClick={() =>
        open(
          review
            ? { review }
            : phrase
              ? { passage: findPlace(key) }
              : { passage: id! },
        )
      }
    >
      <span>
        <small>{note}</small>
        <strong>{name}</strong>
      </span>
      <span>›</span>
    </button>
  );
  /** The text a saved word was met in. */
  const findPlace = (key: string) =>
    savedReviews(progress.vocab)
      .find((item) => "phrase-" + item.key === key)!
      .at.split(":")[0];
  const most = all ? 5 : 2;
  return (
    <section className="lq-card home-review" aria-label="我的待练">
      <h2>
        我的待练
        {now.total > 0 ? ` · 今天 ${now.total} 项` : ""}
      </h2>
      <p className="lq-note">
        {now.total ? `今天要复习：${count(now.parts)}。` : "今天的都复习完了。"}
      </p>
      {waits > 0 && (
        <button type="button" onClick={() => open({ exercise: "practice" })}>
          <span>
            <small>到期的词</small>
            <strong>单词复习 {waits} 个</strong>
          </span>
          <span>›</span>
        </button>
      )}
      {now.items.slice(0, most).map(row)}
      {now.items.length > most && (
        <details>
          <summary>今天其余 {now.items.length - most} 项</summary>
          {now.items.slice(most).map(row)}
        </details>
      )}
      {others.map(({ id, name, items, total, parts }) => (
        <details key={id}>
          <summary>
            {name}，{total} 项
          </summary>
          {id === "tomorrow" && <p className="lq-note">{count(parts)}。</p>}
          {items.map(row)}
        </details>
      ))}
    </section>
  );
}
