import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock3,
  Compass,
  Headphones,
  MessagesSquare,
  Mic,
  Volume2,
} from "lucide-react";
import { learningUnits } from "../path";
import type { LearningUnit } from "../path/types";
import type { Progress } from "../learning/types";
import {
  getNextUnit,
  getPathStats,
  getUnitStatus,
} from "../learning/learning-path";
import { speak } from "./ui";
import SpeakingRecorder from "./SpeakingRecorder";
import LearningRoadmap from "./LearningRoadmap";
import ReadingLab from "./ReadingLab";
import { curriculumStages } from "../curriculum/stages";
import {
  getRecommendedTask,
  getStageForUnit,
  getStageStats,
  getUnitFocus,
} from "../learning/graded-curriculum";
import "../styles/graded-curriculum.css";

export interface LearningPathProps {
  progress: Progress;
  onCourse: (id: string) => void;
  onScenario: (id: string) => void;
  onReview: () => void;
  notify: (message: string) => void;
  suspended?: boolean;
  initialUnitId?: string;
}

function UnitPractice({
  unit,
  notify,
  suspended,
}: {
  unit: LearningUnit;
  notify: (message: string) => void;
  suspended?: boolean;
}) {
  const [showModel, setShowModel] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  return (
    <section className="path-speaking" aria-labelledby="path-speaking-title">
      <div className="path-section-heading">
        <div>
          <span className="small-label">YOUR OWN WORDS</span>
          <h2 id="path-speaking-title">最后，把话说给自己听。</h2>
        </div>
        <span className="path-section-tag">
          <Mic size={14} />
          {unit.speaking.seconds} 秒表达
        </span>
      </div>
      <p className="path-speaking-intro">
        试着用自己的信息说一遍。可以停顿，可以重来；录音和自查不自动计分。
      </p>
      <p className="path-speaking-prompt">{unit.speaking.prompt}</p>
      <SpeakingRecorder
        prompt={unit.speaking.prompt}
        filename={`unit-${unit.day}-${unit.id}`}
        maxSeconds={unit.speaking.seconds}
        suspended={suspended}
      />
      <div className="path-model-area">
        <button
          className="text-button"
          aria-expanded={showModel}
          aria-controls={`model-${unit.id}`}
          onClick={() => setShowModel(!showModel)}
        >
          {showModel ? "收起表达示例" : "查看表达示例"}
          <BookOpen size={15} />
        </button>
        {showModel && (
          <div className="path-model" id={`model-${unit.id}`}>
            <span>可替换的示例，不是唯一答案</span>
            <p lang="en">{unit.speaking.modelAnswer}</p>
            <small>{unit.speaking.translation}</small>
            <button
              className="secondary-button"
              onClick={() => speak(unit.speaking.modelAnswer, notify)}
            >
              <Volume2 size={15} />
              听一遍示例
            </button>
          </div>
        )}
      </div>
      <fieldset className="path-self-check">
        <legend>说完后，自己检查一下</legend>
        {unit.speaking.checklist.map((item, index) => (
          <label key={item}>
            <input
              type="checkbox"
              checked={checked.includes(item)}
              onChange={(event) =>
                setChecked(
                  event.target.checked
                    ? [...checked, item]
                    : checked.filter((value) => value !== item),
                )
              }
            />
            <span className="path-check-number" aria-hidden="true">
              {checked.includes(item) ? <Check size={12} /> : index + 1}
            </span>
            <span>{item}</span>
          </label>
        ))}
      </fieldset>
      <p className="path-evidence-note">
        这是本次练习的自查，不是发音评分或能力认证；离开本单元后自查会重置。
      </p>
    </section>
  );
}

export default function LearningPath(props: LearningPathProps) {
  const next = getNextUnit(props.progress);
  const recommended = getRecommendedTask(props.progress);
  const recommendedUnit =
    learningUnits.find((item) => item.id === recommended?.unitId) ??
    learningUnits.find(
      (item) => getStageForUnit(item).id === recommended?.stageId,
    );
  const [selected, setSelected] = useState(
    () =>
      learningUnits.find((item) => item.id === props.initialUnitId)?.id ??
      recommendedUnit?.id ??
      next?.id ??
      learningUnits[0]?.id,
  );
  const unit =
    learningUnits.find((item) => item.id === selected) ??
    next ??
    learningUnits[0];
  const stats = getPathStats(props.progress);
  useEffect(() => {
    if (
      props.initialUnitId &&
      learningUnits.some((item) => item.id === props.initialUnitId)
    )
      setSelected(props.initialUnitId);
  }, [props.initialUnitId]);
  useEffect(() => {
    if (props.suspended) window.speechSynthesis?.cancel();
    return () => window.speechSynthesis?.cancel();
  }, [props.suspended, selected]);
  if (!unit)
    return (
      <div className="empty-state">
        <h1>开口计划暂时无法读取。</h1>
        <p>你的学习记录没有改变，请重新打开应用。</p>
      </div>
    );
  const state = getUnitStatus(props.progress, unit);
  const stage = getStageForUnit(unit);
  const stageStats = getStageStats(props.progress, stage.id);
  const stageUnits = learningUnits.filter(
    (item) => getStageForUnit(item).id === stage.id,
  );
  return (
    <div className="learning-path-page">
      <header className="page-heading path-heading">
        <div>
          <div className="eyebrow">
            <Compass size={15} /> ONE LITTLE CONVERSATION AT A TIME
          </div>
          <h1>{stats.totalUnits} 单元，从一句话到连贯沟通。</h1>
          <p>
            从简单回应，到组织完整表达。按推荐顺序学，也可以自由跳读；每个单元都有清楚的学习重点。
          </p>
        </div>
        <span className="gentle-label">
          {stage.title} · 每单元约 {unit.minutes} 分钟
        </span>
      </header>
      <section className="path-overview" aria-label="开口计划进度">
        <div>
          <span className="small-label">A CLEAR NEXT STEP</span>
          <h2>
            {next
              ? "下一步，有一段生活等你开口。"
              : "全部单元已走过，可以挑一个情景再练一次。"}
          </h2>
          <p>
            先学词句与听读，再做情景回应。两项练习都完成，才会记为一个完成单元。
          </p>
          {recommended && (
            <div className="path-start-actions">
              <button
                className="text-button path-recommended"
                onClick={() => {
                  if (recommendedUnit) setSelected(recommendedUnit.id);
                }}
              >
                推荐继续：{recommended.label}
                <ArrowRight size={14} />
              </button>
              <button
                className="primary-button"
                onClick={() => {
                  if (recommendedUnit) setSelected(recommendedUnit.id);
                  if (recommended.kind === "scenario")
                    props.onScenario(recommended.id);
                  else props.onCourse(recommended.id);
                }}
              >
                开始推荐练习 <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
        <div className="path-overview-stats">
          <strong>
            {stats.completedUnits} / {stats.totalUnits} 单元
          </strong>
          <span>
            {stats.completedTasks} / {stats.totalTasks} 项练习已检查
          </span>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="开口计划完成单元"
            aria-valuemin={0}
            aria-valuemax={stats.totalUnits}
            aria-valuenow={stats.completedUnits}
          >
            <i
              style={{
                width: `${stats.totalUnits ? (stats.completedUnits / stats.totalUnits) * 100 : 0}%`,
              }}
            />
          </div>
        </div>
      </section>
      <div
        className="curriculum-stage-tabs"
        role="group"
        aria-label="分级学习阶段"
      >
        {curriculumStages.map((item, index) => {
          const status = getStageStats(props.progress, item.id);
          const members = learningUnits.filter(
            (member) => getStageForUnit(member).id === item.id,
          );
          return (
            <button
              key={item.id}
              className="curriculum-stage-tab"
              aria-label={`学习阶段：${item.title}`}
              aria-pressed={stage.id === item.id}
              onClick={() => {
                const first =
                  members.find(
                    (member) =>
                      !getUnitStatus(props.progress, member).completed,
                  ) ?? members[0];
                if (first) setSelected(first.id);
              }}
            >
              <span className="small-label">
                STAGE {String(index + 1).padStart(2, "0")}
              </span>
              <strong>{item.title}</strong>
              <p>{item.description}</p>
              <small>
                {status.completedUnits} / {status.totalUnits} 单元练习完成
              </small>
              <div className="progress-track">
                <i
                  style={{
                    width: `${status.totalUnits ? (status.completedUnits / status.totalUnits) * 100 : 0}%`,
                  }}
                />
              </div>
              <small>
                {status.checkpointDone
                  ? "阶段自测已完成 · 可重做"
                  : "阶段自测待练习 · 可提前尝试"}
              </small>
            </button>
          );
        })}
      </div>
      <section
        className="curriculum-stage-check"
        aria-label={`${stage.title}阶段自测`}
      >
        <div>
          <h3>{stage.title} · 换个场景，检验能否用出来。</h3>
          <p>
            单元练习与阶段自测分别记录。自测包含新的听读、句型和情景题，允许重试；完成记录不是英语等级认证。
          </p>
        </div>
        <button
          className="secondary-button"
          onClick={() => props.onCourse(stage.checkpointId)}
        >
          {stageStats.checkpointDone ? "重做" : "开始"}
          {stage.title}自测
          <ArrowRight size={15} />
        </button>
      </section>
      <section className="path-unit-selector" aria-label="选择学习单元">
        {stageUnits.map((item) => {
          const status = getUnitStatus(props.progress, item);
          return (
            <button
              key={item.id}
              aria-label={`第${item.day}单元：${item.title}`}
              aria-pressed={unit.id === item.id}
              className={`${unit.id === item.id ? "selected " : ""}${status.completed ? "complete" : ""}`}
              onClick={() => setSelected(item.id)}
            >
              <span className="path-unit-day">
                UNIT {String(item.day).padStart(2, "0")}
                {status.completed ? (
                  <CheckCircle2 size={14} />
                ) : status.started ? (
                  <span className="path-started-dot" />
                ) : null}
              </span>
              <strong>{item.title}</strong>
              <small>
                {status.completed
                  ? "两项练习已完成"
                  : status.started
                    ? "已经开始，可以继续"
                    : item.theme}
              </small>
            </button>
          );
        })}
      </section>
      <section
        className="path-selected-unit"
        aria-labelledby="selected-unit-title"
      >
        <div className="path-unit-identity">
          <div>
            <span className="small-label">
              UNIT {String(unit.day).padStart(2, "0")} · {unit.theme}
            </span>
            <h2 id="selected-unit-title">{unit.title}</h2>
            <p>{unit.goal}</p>
          </div>
          <span className="path-unit-badge">
            {state.completed ? (
              <>
                <CheckCircle2 size={15} />
                本单元已完成
              </>
            ) : (
              <>
                <Clock3 size={15} />
                {unit.minutes} 分钟，慢慢练
              </>
            )}
          </span>
        </div>
        <div className="curriculum-unit-focus" aria-label="本单元学习重点">
          {getUnitFocus(unit).map((focus) => (
            <span key={focus}>{focus}</span>
          ))}
        </div>
        <ReadingLab
          key={unit.id}
          unit={unit}
          notify={props.notify}
          suspended={props.suspended}
        />
        <div className="path-task-grid">
          <article className={`path-task ${state.courseDone ? "done" : ""}`}>
            <span className="path-task-icon">
              <Headphones size={24} />
            </span>
            <div>
              <span className="small-label">01 · UNDERSTAND</span>
              <h3>先听懂，再把词句用起来。</h3>
              <p>
                短讲解、阅读、听力理解与拼句检查。遇到新词，在完整例句里认识它。
              </p>
              <span className="path-task-status">
                {state.courseDone ? (
                  <>
                    <Check size={13} />
                    词句与听读已完成
                  </>
                ) : (
                  "约一半时间 · 可中途退出续学"
                )}
              </span>
              <button
                className="primary-button"
                onClick={() => props.onCourse(unit.course.id)}
              >
                学习词句与听读
                <ArrowRight size={16} />
              </button>
            </div>
          </article>
          <article className={`path-task ${state.scenarioDone ? "done" : ""}`}>
            <span className="path-task-icon">
              <MessagesSquare size={24} />
            </span>
            <div>
              <span className="small-label">02 · RESPOND</span>
              <h3>接住对方的下一句话。</h3>
              <p>
                先选择合适回应，再输入自己的句子。提示会帮你逐步把意思说完整。
              </p>
              <span className="path-task-status">
                {state.scenarioDone ? (
                  <>
                    <Check size={13} />
                    情景回应已完成
                  </>
                ) : (
                  "引导式对话 · 允许重试"
                )}
              </span>
              <button
                className="primary-button"
                onClick={() => props.onScenario(unit.scenario.id)}
              >
                练习本单元对话
                <ArrowRight size={16} />
              </button>
            </div>
          </article>
        </div>
        <div className="path-section-heading path-vocabulary-heading">
          <div>
            <span className="small-label">WORDS YOU CAN USE</span>
            <h3>这一单元，带走这些词句。</h3>
          </div>
          <span className="path-section-tag">完成微课后收进记忆背包</span>
        </div>
        <div className="path-vocabulary">
          {unit.words.map((word, index) => (
            <article key={word.id}>
              <div className="path-word-top">
                <span>{index < 4 ? "单词" : "表达"}</span>
                <button
                  className="icon-button"
                  aria-label={`朗读 ${word.english}`}
                  onClick={() => speak(word.english, props.notify)}
                >
                  <Volume2 size={17} />
                </button>
              </div>
              <h4 lang="en">{word.english}</h4>
              <span className="path-word-phonetic">{word.phonetic}</span>
              <p>{word.meaning}</p>
              <blockquote lang="en">{word.example}</blockquote>
              <small>{word.translation}</small>
            </article>
          ))}
        </div>
        <p className="path-evidence-note">
          朗读依赖设备的英语语音资源；暂时无法播放时，可以继续阅读和文字练习。
        </p>
      </section>
      <UnitPractice
        key={unit.id}
        unit={unit}
        notify={props.notify}
        suspended={props.suspended}
      />
      <button
        className="path-review-entry"
        aria-label="去记忆背包复习"
        onClick={props.onReview}
      >
        <span>
          <Headphones size={21} />
          <span>
            <strong>今天学的，再见一面。</strong>
            <small>词句完成学习后进入间隔复习，收集不等于已经掌握。</small>
          </span>
        </span>
        <span>
          去记忆背包复习
          <ArrowRight size={17} />
        </span>
      </button>
      <LearningRoadmap progress={props.progress} />
    </div>
  );
}
