import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import type { Progress } from "../learning/types";
import { createPracticeState, getDuePractice } from "./engine";
import { getPracticeUnit } from "./content";
import type { PracticeModality, PracticeMode } from "./types";
import "./practice.css";

export const practiceModalityLabel: Record<PracticeModality, string> = {
  listen: "听音理解",
  read: "阅读理解",
  write: "文字表达",
  speak: "开口自评",
};
export default function PracticeReview({
  progress,
  onStart,
}: {
  progress: Progress;
  onStart: (unitId?: string, mode?: PracticeMode, reviewKey?: string) => void;
}) {
  const state = progress.practice ?? createPracticeState();
  const [filter, setFilter] = useState<"all" | "understand" | "express">("all");
  const due = getDuePractice(state);
  const visible = due.filter(
    (item) =>
      filter === "all" ||
      (filter === "understand"
        ? ["read", "listen"].includes(item.modality)
        : ["write", "speak"].includes(item.modality)),
  );
  const next = Object.values(state.reviews)
    .filter((item) => !due.some((ready) => ready.key === item.key))
    .sort((a, b) => a.due.localeCompare(b.due))[0];
  const active = state.active && !state.active.complete;
  return (
    <div className="practice-review-page">
      <header className="practice-page-heading">
        <span className="practice-eyebrow">先回忆，再看答案</span>
        <h1>让学过的，真正用起来。</h1>
        <p>听得懂和说得出，各自练习、各自记录。</p>
      </header>
      <div className="practice-review-filters" aria-label="复习方向">
        {(
          [
            { id: "all", title: "全部" },
            { id: "understand", title: "听懂与读懂" },
            { id: "express", title: "主动表达" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.title}
          </button>
        ))}
      </div>
      {active && (
        <div className="practice-notice">
          <p>还有一段练习正在进行，继续完成后再开始复习。</p>
          <button className="primary-button" onClick={() => onStart()}>
            继续未完成的练习
          </button>
        </div>
      )}
      {visible.length ? (
        <div className="practice-review-list">
          {visible.map((item) => {
            const unit = getPracticeUnit(item.unitId);
            const expression = unit?.expressions.find(
              (phrase) => phrase.phraseId === item.phraseId,
            );
            return (
              <article key={item.key}>
                <span className="practice-eyebrow">
                  {item.attempts === 0
                    ? "待开口 · 之前用文字练过"
                    : practiceModalityLabel[item.modality]}
                </span>
                <h2>{unit?.title ?? "生活表达"}</h2>
                <p>{expression?.meaning ?? unit?.goal}</p>
                <small>
                  {item.attempts === 0
                    ? "还没有开口记录"
                    : `上次练习 ${item.lastDay}`}{" "}
                  · 这次先试着自己回应
                </small>
                <button
                  className="primary-button"
                  disabled={Boolean(active)}
                  aria-label={`复习：${unit?.title} · ${practiceModalityLabel[item.modality]}`}
                  onClick={() => onStart(item.unitId, "review", item.key)}
                >
                  再用一次
                  <ArrowRight size={17} />
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="practice-empty">
          <RotateCcw size={30} />
          <h2>
            {due.length ? "这个方向暂时没有到期任务" : "现在没有到期的复习"}
          </h2>
          <p>
            {next
              ? `下一批从 ${next.due} 开始。今天仍然可以练一点新内容。`
              : "完成一个生活目标后，学过的表达会按需要再出现。"}
          </p>
          <button
            className="primary-button"
            onClick={() => onStart(undefined, "quick")}
          >
            {active ? "继续未完成的练习" : "先练 2 分钟"}
          </button>
        </section>
      )}
      <p className="practice-note">
        复习的间隔会随练习调整。不开口完成的任务不会计为口语练习。
      </p>
    </div>
  );
}
