import type { Progress } from "../learning/types";
import type { ExpressionId } from "./types";
import {
  createCoachState,
  getCoachLibrary,
  MAX_COACH_EVIDENCE,
} from "./engine";
import { conversationToday } from "../conversation/engine";
import "../practice/practice.css";
import "./coach.css";
const labels = {
  unseen: "还没留下练习记录",
  contact: "接触过",
  helped: "借助提示回应过",
  independent: "未查看提示回应过",
};
export default function ExpressionLibrary({
  progress,
  onStart,
  onResume,
}: {
  progress: Progress;
  onStart: (id: ExpressionId) => void;
  onResume: () => void;
}) {
  const state = progress.coach ?? createCoachState();
  const day = conversationToday();
  const priority = (row: ReturnType<typeof getCoachLibrary>[number]) =>
    row.dueDay && row.dueDay <= day ? 0 : row.stage === "unseen" ? 1 : 2;
  const rows = getCoachLibrary(state)
    .slice()
    .sort(
      (a, b) =>
        priority(a) - priority(b) ||
        (a.dueDay ?? "").localeCompare(b.dueDay ?? ""),
    );
  const active = state.active && !state.active.complete;
  return (
    <section className="expression-library" aria-label="我的表达库">
      <span className="practice-eyebrow">把同一个意思，带到不同场景</span>
      <h1>我的表达库</h1>
      <p>
        先练到期的表达，再换一种情境说清楚。这里记录实际练习，不换算词汇量或口语等级。
      </p>
      <p className="practice-note">
        以下统计来自本档案最近保留的 {MAX_COACH_EVIDENCE}{" "}
        条回应，用于安排复习，不代表终身总数。
      </p>
      {active && (
        <button className="primary-button" onClick={onResume}>
          继续未完成的表达
        </button>
      )}
      <div className="expression-library-grid">
        {rows.map((row) => (
          <article key={row.id} className="expression-card">
            <span className={`expression-stage stage-${row.stage}`}>
              {labels[row.stage]}
            </span>
            <h2>{row.title}</h2>
            <p lang="en" className="expression-pattern">
              {row.pattern}
            </p>
            <p>{row.meaning}</p>
            {row.dueDay && (
              <p className="expression-date">复习安排：{row.dueDay}</p>
            )}
            {row.attempts > 0 && (
              <>
                <p className="practice-note">
                  共 {row.attempts} 次回应 · {row.independent} 次未查看提示 ·{" "}
                  {row.contexts.length} 种情境
                </p>
                <p className="practice-note">
                  自查 {row.selfChecks} 次 · 文字 {row.textChecks} 次 · 转写{" "}
                  {row.transcribed} 次
                </p>
                <p className="practice-note">
                  其中 {row.speaking} 次选择开口，结果按当次来源记录。
                </p>
              </>
            )}
            <button
              className="practice-soft-button"
              disabled={Boolean(active)}
              aria-label={`练习表达：${row.title}`}
              onClick={() => onStart(row.id)}
            >
              换个情境练习
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
