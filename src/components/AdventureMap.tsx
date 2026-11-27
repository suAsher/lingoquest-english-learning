import {
  ArrowRight,
  Check,
  Flag,
  LockKeyhole,
  MapPin,
  Star,
} from "lucide-react";
import { lessons } from "../learning/curriculum";
import { isLessonUnlocked } from "../learning/engine";
import type { SharedProps } from "./Dashboard";
import { learningUnits } from "../path";
import { curriculumStages } from "../curriculum/stages";
import {
  getStageForUnit,
  getStageStats,
  getUnitFocus,
} from "../learning/graded-curriculum";
import { getUnitStatus } from "../learning/learning-path";
import "../styles/graded-curriculum.css";

export interface AdventureMapProps extends SharedProps {
  onSelectUnit?: (unitId: string) => void;
  onCourse?: (courseId: string) => void;
}

export default function AdventureMap({
  progress,
  startLesson,
  navigate,
  onSelectUnit,
  onCourse,
}: AdventureMapProps) {
  const complete = progress.completedLessons.length;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <MapPin size={15} /> YOUR WORLD TO EXPLORE
          </div>
          <h1>{learningUnits.length} 个单元，学习有下一步。</h1>
          <p>从简单回应，到有条理地讲述经历和观点。三个阶段都可以自由选学。</p>
        </div>
        <span className="gentle-label">
          <Flag size={14} /> 三段递进 · 按自己的节奏
        </span>
      </div>
      {curriculumStages.map((stage, stageIndex) => {
        const members = learningUnits.filter(
          (unit) => getStageForUnit(unit).id === stage.id,
        );
        const status = getStageStats(progress, stage.id);
        return (
          <section
            key={stage.id}
            className="curriculum-map-stage"
            aria-label={`${stage.title}学习阶段`}
          >
            <div className="curriculum-map-stage-header">
              <div>
                <span className="small-label">
                  STAGE {String(stageIndex + 1).padStart(2, "0")} · UNIT{" "}
                  {stage.fromDay}–{stage.toDay}
                </span>
                <h2>{stage.title}</h2>
                <p>{stage.description}</p>
              </div>
              <div className="curriculum-map-progress">
                <strong>
                  {status.completedUnits} / {status.totalUnits}
                </strong>
                <small>
                  {status.completed
                    ? "单元与自测均已完成"
                    : "按任务记录真实进度"}
                </small>
              </div>
            </div>
            <div className="curriculum-map-unit-grid">
              {members.map((unit) => {
                const unitStatus = getUnitStatus(progress, unit);
                return (
                  <button
                    key={unit.id}
                    className={`curriculum-map-unit${unitStatus.completed ? " complete" : ""}`}
                    aria-label={`第${unit.day}单元：${unit.title}`}
                    onClick={() =>
                      onSelectUnit ? onSelectUnit(unit.id) : navigate("path")
                    }
                  >
                    <span>{String(unit.day).padStart(2, "0")}</span>
                    <div>
                      <strong>{unit.title}</strong>
                      <small>{getUnitFocus(unit).join(" · ")}</small>
                      <small>
                        {unitStatus.completed
                          ? "两项练习已完成 · 可重温"
                          : unitStatus.started
                            ? "已开始 · 继续学习"
                            : `${unit.minutes} 分钟 · 打开本单元`}
                      </small>
                    </div>
                    {unitStatus.completed ? (
                      <Check size={16} />
                    ) : (
                      <ArrowRight size={16} />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="curriculum-stage-check">
              <div>
                <h3>
                  {status.completedUnits} / {status.totalUnits} 单元练习完成
                </h3>
                <p>
                  {status.checkpointDone
                    ? "阶段自测已完成 · 仍可换场景重练"
                    : "阶段自测待完成"}
                  。完成记录不换算成英语等级或考试分数。
                </p>
              </div>
              <button
                className="secondary-button"
                onClick={() =>
                  onCourse ? onCourse(stage.checkpointId) : navigate("path")
                }
              >
                {status.checkpointDone ? "重做" : "开始"}
                {stage.title}自测
                <ArrowRight size={14} />
              </button>
            </div>
          </section>
        );
      })}
      <details className="curriculum-legacy">
        <summary>起步热身 · 原六站练习</summary>
        <p>
          原有课程、解锁和奖励全部保留，适合先熟悉听音、拼句与复习。它们与上面的分级主线分别记录，不再是整个课程的终点。
        </p>
        <div role="group" aria-label="原有基础热身课程">
          <section className="map-banner">
            <div>
              <span className="small-label">WARM UP</span>
              <h2>你好，微风岛</h2>
              <p>六次起步练习，准备好就继续上面的分级主线。</p>
            </div>
            <div className="chapter-progress">
              <strong>
                {complete}
                <small> / {lessons.length}</small>
              </strong>
              <span>站已探索</span>
              <div className="progress-track">
                <i style={{ width: `${(complete / lessons.length) * 100}%` }} />
              </div>
            </div>
            <span className="map-deco">✦</span>
          </section>
          <div className="map-path">
            {lessons.map((lesson, index) => {
              const done = progress.completedLessons.includes(lesson.id),
                unlocked = isLessonUnlocked(progress, lesson.id);
              return (
                <section
                  key={lesson.id}
                  className={`map-stop ${!unlocked ? "locked" : ""} ${done ? "completed" : ""}`}
                >
                  <div className="stop-number">
                    {done ? (
                      <Check size={20} />
                    ) : (
                      String(index + 1).padStart(2, "0")
                    )}
                  </div>
                  <button
                    disabled={!unlocked}
                    onClick={() => startLesson(lesson)}
                  >
                    <span className="map-emoji">{lesson.emoji}</span>
                    <div>
                      <div className="small-label">
                        {lesson.location} · {lesson.minutes} 分钟
                      </div>
                      <h2>{lesson.title}</h2>
                      <p>{lesson.subtitle}</p>
                      <span className="lesson-tag">
                        {done
                          ? "已完成 · 可重温"
                          : unlocked
                            ? "准备好就出发"
                            : "完成上一站后解锁"}
                      </span>
                    </div>
                    <span className="map-action">
                      {!unlocked ? (
                        <LockKeyhole size={21} />
                      ) : done ? (
                        <Star size={22} />
                      ) : (
                        <ArrowRight size={22} />
                      )}
                    </span>
                  </button>
                </section>
              );
            })}
          </div>
          <div className="map-ending">
            <span>🏕️</span>
            <h3>每一步，都在靠近更自信的自己。</h3>
            <p>热身之后，继续分级单元、精读复述与换场景自测。</p>
          </div>
        </div>
      </details>
    </>
  );
}
