import { ArrowRight, BookA, BookOpen, Check } from "lucide-react";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { findPassage, readerPassages } from "../reader/content";
import { currentPassageId } from "../reader/state";
import { buildSession, createVocabState } from "./engine";
import { readMinutes } from "./minutes";
import "./today-plan.css";

/** One short list for today: words first, then a passage that puts words back in context. */
export default function TodayPlan({
  progress,
  onVocab,
  onReader,
}: {
  progress: Progress;
  onVocab: () => void;
  onReader: () => void;
}) {
  const today = localDate();
  const vocab = progress.vocab ?? createVocabState();
  const plan = buildSession(vocab, today, readMinutes());
  const size = plan.reviews.length + plan.fresh.length;
  const log = vocab.log[today];
  const placed = vocab.placements.length > 0;
  const vocabDone = size === 0 && Boolean(log && log.n + log.r > 0);

  const passages = progress.reader?.passages ?? {};
  const current = currentPassageId(progress.reader);
  const readToday = Object.values(passages).some(
    (entry) => entry.lastAt.slice(0, 10) === today && entry.step === "summary",
  );
  const next =
    (current && findPassage(current)) ||
    readerPassages.find((passage) => !passages[passage.id]) ||
    readerPassages[0];

  return (
    <section className="today-plan" aria-labelledby="today-plan-title">
      <h2 id="today-plan-title">今天的两步</h2>
      <ol>
        <li className={vocabDone ? "is-done" : undefined}>
          <button type="button" onClick={onVocab}>
            {vocabDone ? (
              <Check size={22} aria-hidden="true" />
            ) : (
              <BookA size={22} aria-hidden="true" />
            )}
            <span>
              <strong>核心词汇</strong>
              <small>
                {!placed
                  ? "先做 8 分钟定级，找到合适的起点。"
                  : vocabDone
                    ? `今天的份量已完成：新词 ${log!.n} 个，练习 ${log!.r} 次。`
                    : `复习 ${plan.reviews.length} 个，新词 ${plan.fresh.length} 个。`}
              </small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
        <li className={readToday ? "is-done" : undefined}>
          <button type="button" onClick={onReader}>
            {readToday ? (
              <Check size={22} aria-hidden="true" />
            ) : (
              <BookOpen size={22} aria-hidden="true" />
            )}
            <span>
              <strong>分级朗读</strong>
              <small>
                {readToday
                  ? "今天已经读完一篇。"
                  : current
                    ? `继续读《${next.titleZh}》。`
                    : `读《${next.titleZh}》，把词放回文章里。`}
              </small>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </li>
      </ol>
    </section>
  );
}
