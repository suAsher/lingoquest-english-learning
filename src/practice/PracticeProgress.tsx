import type { Progress } from "../learning/types";
import { getPracticeUnit } from "./content";
import { practiceModalityLabel } from "./PracticeReview";
import "./practice.css";

export default function PracticeProgress({ progress }: { progress: Progress }) {
  const attempts = progress.practice?.attempts ?? [];
  const recent = attempts.slice(-8).reverse();
  const successfulSpeech = attempts.filter(
    (item) => item.modality === "speak" && item.success === true,
  );
  const retention = attempts.filter(
    (item) => item.retained && item.success === true,
  );
  const legacy =
    progress.completedLessons.length +
    progress.experience.completedActivities.length;
  return (
    <section className="practice-evidence" aria-label="生活口语练习记录">
      <header>
        <span className="practice-eyebrow">看见自己具体练过什么</span>
        <h2>我的表达记录</h2>
        <p>
          以下统计来自最近保留的练习，最多 500
          次。每次都标明使用的帮助与核对来源。
        </p>
      </header>
      <div className="practice-evidence-stats">
        <div>
          <strong>{new Set(attempts.map((item) => item.unitId)).size}</strong>
          <span>个目标已练习</span>
        </div>
        <div>
          <strong>{successfulSpeech.length}</strong>
          <span>次开口完成 · 自评</span>
        </div>
        <div>
          <strong>{retention.length}</strong>
          <span>次跨日新情境完成</span>
        </div>
      </div>
      {recent.length ? (
        <ul className="practice-evidence-list">
          {recent.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{getPracticeUnit(item.unitId)?.title}</strong>
                <span>
                  {practiceModalityLabel[item.modality]} ·{" "}
                  {item.source === "answer"
                    ? "本题核对"
                    : item.source === "self"
                      ? "用户自评"
                      : "未核实"}
                </span>
              </div>
              <div>
                <span>
                  {item.success === true
                    ? item.hints
                      ? "用过提示"
                      : "未用提示"
                    : "待巩固"}
                </span>
                <small>
                  {item.day}
                  {item.retained ? " · 跨日新情境" : ""}
                </small>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="practice-note">
          新的练习会留下具体记录。旧课程和游戏进度不会自动变成“已经会说”。
        </p>
      )}
      {legacy > 0 && (
        <p className="practice-note">
          另有 {legacy} 项历史学习记录。它们继续保留，独立表达能力待新练习验证。
        </p>
      )}
      <p className="practice-note">
        开口记录来自你的自查；文本核对只覆盖本题表达。跨日记录也会保留相同来源，不是自动口语评测。
      </p>
    </section>
  );
}
