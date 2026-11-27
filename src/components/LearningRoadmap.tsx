import { Compass, MessagesSquare, Mountain, GraduationCap } from "lucide-react";
import { curriculumStages } from "../curriculum/stages";
import { getStageStats } from "../learning/graded-curriculum";
import type { Progress } from "../learning/types";

const icons = [Compass, MessagesSquare, Mountain];

export default function LearningRoadmap({ progress }: { progress?: Progress }) {
  const stages = [
    ...curriculumStages.map((stage, index) => {
      const stats = progress ? getStageStats(progress, stage.id) : null;
      return {
        icon: icons[index],
        title: stage.title,
        status: "已开放",
        body: `${stage.toDay - stage.fromDay + 1} 个单元：${stage.description}`,
        progress: stats
          ? `${stats.completedUnits} / ${stats.totalUnits} 单元 · 自测${stats.checkpointDone ? "已完成" : "待完成"}`
          : null,
      };
    }),
    {
      icon: GraduationCap,
      title: "考试专项",
      status: "规划中",
      body: "四六级：听力、阅读、写作、翻译；雅思：听、说、读、写，后续再区分学术类与培训类任务。",
      progress: null,
    },
  ];
  return (
    <section className="learning-roadmap" aria-labelledby="roadmap-title">
      <div className="path-section-heading">
        <div>
          <span className="small-label">YOUR LONGER JOURNEY</span>
          <h2 id="roadmap-title">先聊起来，再走得更远。</h2>
        </div>
        <span className="path-section-tag">长期能力路线</span>
      </div>
      <div className="roadmap-stages">
        {stages.map((stage, index) => (
          <article
            key={stage.title}
            className={
              index < curriculumStages.length
                ? "roadmap-stage available"
                : "roadmap-stage"
            }
          >
            <span className="roadmap-stage-icon">
              <stage.icon size={20} />
            </span>
            <div className="roadmap-stage-top">
              <h3>{stage.title}</h3>
              <span>{stage.status}</span>
            </div>
            <p>{stage.body}</p>
            {stage.progress && (
              <p className="roadmap-stage-progress">{stage.progress}</p>
            )}
          </article>
        ))}
      </div>
      <p className="path-evidence-note">
        三段主线已开放，完成记录不代表已达到某个英语等级或考试分数。四六级与雅思专项、完整模考及评分尚未开放；不同考试要求不同，不能相互换算。
      </p>
    </section>
  );
}
