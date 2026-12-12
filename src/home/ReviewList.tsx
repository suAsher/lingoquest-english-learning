import type { Progress } from "../learning/types";
import { localDate } from "../learning/activity-dates";
import { listenReviews } from "../listen/state";
import { reviewDetails } from "../study/today";
import { findPassage } from "../reader/content";
import { readerToday } from "../reader/state";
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
  const items = listenReviews(progress.listen, "9999-12-31").map((r) =>
    reviewDetails(r, today),
  );
  const pending = readerToday(progress.reader, today).pending;
  const due = items.filter((r) => r.due <= today);
  if (!pending && !items.length) return null;
  const rows = items.map((r) => (
    <button
      key={r.id + r.kind + r.index}
      type="button"
      onClick={() => open({ review: r })}
    >
      <span>
        <small>{r.source}</small>
        <strong>{r.label}</strong>
      </span>
      <span>{r.when} ›</span>
    </button>
  ));
  return (
    <section className="lq-card home-review" aria-label="我的待练">
      <h2>我的待练{due.length > 0 ? " · 今天 " + due.length + " 项" : ""}</h2>
      {pending && (
        <button type="button" onClick={() => open({ passage: pending })}>
          <strong>补朗读 · 《{findPassage(pending)?.titleZh}》</strong>
          <span>继续 ›</span>
        </button>
      )}
      {rows.slice(0, all ? 5 : 1)}
      {rows.length > (all ? 5 : 1) && (
        <details>
          <summary>查看其余 {rows.length - (all ? 5 : 1)} 项</summary>
          {rows.slice(all ? 5 : 1)}
        </details>
      )}
    </section>
  );
}
