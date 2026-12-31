import type { Progress } from "../learning/types";
import { localDate } from "../learning/activity-dates";
import { listenReviews } from "../listen/state";
import { dueGroups, reviewDetails, type DueItem } from "../study/today";
import { readerTasks } from "../reader/state";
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
  const [now, ...others] = dueGroups(
    { reviews, readingTasks: readerTasks(progress.reader) },
    today,
  );
  if (!now.items.length && !others.length) return null;
  const row = ({ key, name, note, id, review }: DueItem) => (
    <button
      key={key}
      type="button"
      onClick={() => open(review ? { review } : { passage: id! })}
    >
      <span>
        <small>{note}</small>
        <strong>{name}</strong>
      </span>
      <span>›</span>
    </button>
  );
  const most = all ? 5 : 2;
  return (
    <section className="lq-card home-review" aria-label="我的待练">
      <h2>
        我的待练
        {now.items.length > 0 ? ` · 今天 ${now.items.length} 项` : ""}
      </h2>
      {!now.items.length && <p className="lq-note">今天没有要复习的。</p>}
      {now.items.slice(0, most).map(row)}
      {now.items.length > most && (
        <details>
          <summary>今天其余 {now.items.length - most} 项</summary>
          {now.items.slice(most).map(row)}
        </details>
      )}
      {others.map(({ id, name, items }) => (
        <details key={id}>
          <summary>
            {name}，{items.length} 项
          </summary>
          {items.map(row)}
        </details>
      ))}
    </section>
  );
}
