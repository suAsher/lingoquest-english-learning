import { BookOpen, ScrollText, Shield } from "lucide-react";
import { adventureEncounters } from "../adventure/content";
import { defenseStages } from "../defense/catalog";
import type { Progress } from "../learning/types";

export default function AdventureJournal({
  progress,
  onReview,
  onEncounter,
}: {
  progress: Progress;
  onReview?: () => void;
  onEncounter?: (attemptId?: string) => void;
}) {
  const attempts = Object.values(progress.adventure.attempts)
    .reverse()
    .slice(0, 4);
  const reports = progress.adventure.reports.slice(-3).reverse();
  return (
    <details className="adventure-journal">
      <summary>
        <ScrollText size={17} />
        我的表达与远征记录
        <span>{attempts.length ? "最近的真实足迹" : "一句一句，慢慢积累"}</span>
      </summary>
      <div>
        <section aria-label="最近的生活表达">
          <h3>
            <BookOpen size={16} />
            我实际用过的英语
          </h3>
          {attempts.length ? (
            attempts.map((attempt) => {
              const encounter = adventureEncounters.find(
                (item) => item.id === attempt.encounterId,
              );
              return (
                <article className="adventure-journal-entry" key={attempt.id}>
                  <header>
                    <strong>{encounter?.title ?? "生活对话"}</strong>
                    <small>{attempt.completedOn ?? attempt.startedOn}</small>
                  </header>
                  {attempt.responses.map((response, index) => (
                    <p key={index} lang="en">
                      {response}
                    </p>
                  ))}
                  <small>
                    {!attempt.completedOn
                      ? `已保存${attempt.step}轮回应，还可继续。`
                      : attempt.hintedSteps.length || attempt.selfChecked
                        ? "使用参考或自主核对后完成"
                        : "回应匹配到练习示例"}
                    {attempt.spokenOn
                      ? " · 已自行确认开口"
                      : " · 还可换成自己的信息说一次"}
                  </small>
                  {onEncounter && (
                    <button
                      className="text-button"
                      aria-label={`${attempt.completedOn ? "回看" : "继续"}这段对话：${encounter?.title ?? "生活对话"}`}
                      onClick={() => onEncounter(attempt.id)}
                    >
                      {attempt.completedOn ? "回看这段对话" : "继续这段对话"}
                    </button>
                  )}
                </article>
              );
            })
          ) : (
            <p>完成生活任务后，这里会保留你写过的句子和使用参考的记录。</p>
          )}
          {onReview && (
            <button className="text-button" onClick={onReview}>
              复习我收集的词句
            </button>
          )}
        </section>
        <section aria-label="最近的远征战报">
          <h3>
            <Shield size={16} />
            我走过的星岛
          </h3>
          {reports.length ? (
            reports.map((report) => (
              <article className="adventure-battle-report" key={report.runId}>
                <div>
                  <strong>
                    {defenseStages.find((stage) => stage.id === report.stage)
                      ?.title ?? `第${report.stage}关`}
                  </strong>
                  <small>
                    {report.day} ·{" "}
                    {report.difficulty === "story"
                      ? "故事"
                      : report.difficulty === "veteran"
                        ? "进阶"
                        : "挑战"}
                  </small>
                </div>
                <span>
                  {report.outcome === "victory" ? "守住灯塔" : "调整后再来"}
                  <small>
                    {report.waves}波 · 城门 {report.hp} / {report.maxHp}
                  </small>
                </span>
              </article>
            ))
          ) : (
            <p>结束一次远征后，会留下真实波次、城门生命和构筑战报。</p>
          )}
        </section>
      </div>
    </details>
  );
}
