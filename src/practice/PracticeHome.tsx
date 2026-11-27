import type { ReactNode } from "react";
import { ArrowRight, Clock3, MessageCircle, RotateCcw } from "lucide-react";
import type { Progress } from "../learning/types";
import { practiceUnits } from "./content";
import {
  createPracticeState,
  getDuePractice,
  getRecommendedUnit,
} from "./engine";
import type { PracticeMode } from "./types";
import "./practice.css";

export default function PracticeHome({
  progress,
  onStart,
  onResume,
  onReview,
  leading,
}: {
  leading?: ReactNode;
  progress: Progress;
  onStart: (unitId?: string, mode?: PracticeMode) => void;
  onResume: () => void;
  onReview: () => void;
}) {
  const state = progress.practice ?? createPracticeState();
  const active = state.active && !state.active.complete ? state.active : null;
  const unit = active
    ? practiceUnits.find((item) => item.id === active.unitId)!
    : getRecommendedUnit(state);
  const due = getDuePractice(state);
  const latest = state.attempts.at(-1);
  const allCompleted = practiceUnits.every((item) =>
    Boolean(state.completed[item.id]),
  );
  const exercises = (
    <>
      <section className="practice-today-card" aria-label="今天的沟通目标">
        <div className="practice-goal-icon">
          <MessageCircle size={30} />
        </div>
        <span className="practice-eyebrow">
          {active
            ? "已经为你保存到这里"
            : allCompleted
              ? "继续巩固，换个情境再用一次"
              : `生活口语 · ${String(practiceUnits.indexOf(unit) + 1).padStart(2, "0")}`}
        </span>
        <h2>{allCompleted && !active ? "首批 12 个单元已练过" : unit.title}</h2>
        <p>
          {allCompleted && !active
            ? "新内容已经练完，可以继续复习，或从下方选择已学目标重练。"
            : unit.goal}
        </p>
        <div className="practice-session-meta">
          <Clock3 size={16} />
          <span>
            {active
              ? `已完成 ${active.index} / ${active.steps.length} 轮，随时续练`
              : "约 12 分钟 · 可以随时暂停"}
          </span>
        </div>
        {!active && !allCompleted && due.length > 0 && (
          <p className="practice-note">先温习一项，再练今天的目标。</p>
        )}
        <button
          className="primary-button practice-wide"
          onClick={() =>
            active
              ? onResume()
              : allCompleted
                ? onReview()
                : due.length
                  ? onStart(undefined, "review")
                  : onStart(unit.id, "full")
          }
        >
          {active
            ? "继续今天的练习"
            : allCompleted
              ? "继续复习与重练"
              : "开始今天的练习"}
          <ArrowRight size={19} />
        </button>
        {!active && (
          <button
            className="practice-text-button practice-quick"
            onClick={() => onStart(undefined, "quick")}
          >
            先练 2 分钟
          </button>
        )}
        <p className="practice-note">
          先听懂，再试着自己回应。不方便开口时可以打字。
        </p>
      </section>
      <button className="practice-review-preview" onClick={onReview}>
        <RotateCcw size={21} />
        <span>
          <strong>
            {due.length
              ? `${due.length} 项表达，到了再用一次的时候`
              : "把学过的，再用一次"}
          </strong>
          <small>
            {due.length
              ? "先试着回应，再看参考。"
              : "练习后，会在这里安排复习。"}
          </small>
        </span>
        <ArrowRight size={18} />
      </button>
      {latest && (
        <section className="practice-last-step">
          <span className="practice-eyebrow">最近留下的一步</span>
          <p>
            {practiceUnits.find((item) => item.id === latest.unitId)?.title}
          </p>
          <small>
            {latest.modality === "speak"
              ? "开口 · 用户自评"
              : latest.modality === "write"
                ? `文字表达 · ${latest.source === "answer" ? "本题核对" : "自查记录"}`
                : "听读理解"}{" "}
            ·{" "}
            {latest.success
              ? latest.hints
                ? "借助提示完成"
                : "未用提示完成"
              : "还要再练"}
          </small>
        </section>
      )}
      <details className="practice-unit-list">
        <summary>全部 {practiceUnits.length} 个训练单元</summary>
        <p className="practice-note">
          从简单的交流开始，逐渐练习追问、澄清和连贯表达。可以按自己的需要选择。
        </p>
        {practiceUnits.map((item, index) => (
          <button
            key={item.id}
            disabled={Boolean(active && active.unitId !== item.id)}
            onClick={() => (active ? onResume() : onStart(item.id, "full"))}
            aria-label={`练习：${item.title}`}
          >
            <span>{String(index + 1).padStart(2, "0")}</span>
            <div>
              <strong>{item.title}</strong>
              <small>
                {state.completed[item.id]
                  ? "已练过 · 仍可换情境复习"
                  : item.goal}
              </small>
            </div>
            <ArrowRight size={17} />
          </button>
        ))}
        {active && (
          <p className="practice-note">
            先继续完成当前练习，再选择其他单元，已写的回应不会丢失。
          </p>
        )}
      </details>
    </>
  );
  return (
    <div className="practice-home">
      <header className="practice-page-heading">
        <span className="practice-eyebrow">一天，一件说得清的小事</span>
        <h1>今天，练点用得上的。</h1>
        <p>
          {progress.name}，
          {active || state.attempts.length
            ? "从你上次停下的地方继续。"
            : "从第一句开始，慢慢把想法说清楚。"}
        </p>
      </header>
      {leading}
      {leading ? (
        <details
          className="practice-foundation"
          open={active ? true : undefined}
        >
          <summary>单句练习与12个基础单元</summary>
          {exercises}
        </details>
      ) : (
        exercises
      )}
    </div>
  );
}
