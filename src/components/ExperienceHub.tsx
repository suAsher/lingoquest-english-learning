import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Compass,
  Flame,
  Gamepad2,
  GraduationCap,
  Headphones,
  Leaf,
  Play,
  Puzzle,
  Sparkles,
  Sprout,
  Target,
  Zap,
} from "lucide-react";
import {
  allMicroCourses as microCourses,
  allScenarios as scenarios,
} from "../learning/content-registry";
import { curriculumStages } from "../curriculum/stages";
import {
  getRecommendedTask,
  getStageForCourse,
} from "../learning/graded-curriculum";
import { learningUnits } from "../path";
import DiscoveryStageFilter, {
  type DiscoveryStage,
} from "./DiscoveryStageFilter";
import type { ActivityFeedback, ActivityId } from "../experience/types";
import type { Progress, Word } from "../learning/types";
import { getStreak, getTodayStats, localDate } from "../learning/engine";
import ShortFeed from "./ShortFeed";
import ArcadeHub from "./ArcadeHub";
import HarborHome, { type DiscoveryMode } from "./HarborHome";
import type { GameMode, StartGameOptions } from "../games/types";
import { Ring } from "./ui";

interface ExperienceProps {
  discoveryOnly?: boolean;
  onPractice?: (phraseId: string) => void;
  progress: Progress;
  onHarbor?: () => void;
  initialMode?: DiscoveryMode;
  notify: (message: string) => void;
  onScenario: (id: string) => void;
  onCourse: (id: string) => void;
  onCollect: (phraseId: string, clipId: string) => Promise<boolean>;
  onAnswer: (
    activityId: ActivityId,
    answer: string,
  ) => Promise<ActivityFeedback | null>;
  onSpeak: (phrase: Word) => void;
  onLegacy: () => void;
  onPath?: () => void;
  onDaily?: () => void;
  onDefense?: () => void;
  onEncounter?: (attemptId?: string) => void;
  onStartGame?: (
    mode: GameMode,
    options?: StartGameOptions,
  ) => void | Promise<unknown>;
  onReview: () => void;
  suspended?: boolean;
  onClipChange?: (clipId: string) => void;
  onWatched?: (clipId: string) => void;
}
type Mode = "home" | "feed" | "game" | "class" | "arcade";
const modes = [
  {
    id: "home" as const,
    title: "今日",
    subtitle: "继续今天，走进生活",
    icon: Compass,
  },
  {
    id: "feed" as const,
    title: "随心刷",
    subtitle: "一段日常，一句英语",
    icon: Play,
  },
  {
    id: "game" as const,
    title: "剧情闯关",
    subtitle: "用英语，让故事继续",
    icon: Gamepad2,
  },
  {
    id: "class" as const,
    title: "轻课堂",
    subtitle: "讲明白，马上用出来",
    icon: GraduationCap,
  },
  {
    id: "arcade" as const,
    title: "游戏城",
    subtitle: "组阵守城，边玩边用英语",
    icon: Puzzle,
  },
];

export default function ExperienceHub(props: ExperienceProps) {
  const [mode, setMode] = useState<Mode>(
    () =>
      props.initialMode ??
      (new URLSearchParams(window.location.search).get("view") === "feed"
        ? "feed"
        : "home"),
  );
  useEffect(() => {
    if (props.initialMode) setMode(props.initialMode);
  }, [props.initialMode]);
  const [stage, setStage] = useState<DiscoveryStage>("all");
  const recommended = getRecommendedTask(props.progress);
  const totalUnits = learningUnits.length;
  const checkpointIds = new Set(
    curriculumStages.map((item) => item.checkpointId),
  );
  const courses = microCourses.filter(
    (course) => !checkpointIds.has(course.id),
  );
  const visibleCourses = courses.filter(
    (course) => stage === "all" || getStageForCourse(course.id).id === stage,
  );
  const scenarioStage = (id: string) => {
    const unit = learningUnits.find((item) => item.scenario.id === id);
    return getStageForCourse(unit?.course.id ?? "");
  };
  const visibleScenarios = scenarios.filter(
    (scenario) => stage === "all" || scenarioStage(scenario.id).id === stage,
  );
  const stats = getTodayStats(props.progress);
  const completed = props.progress.experience.completedActivities;
  const todayActivities =
    props.progress.experience.activityLog[localDate()] ?? [];
  const unfinished = Object.entries(props.progress.experience.sessions)
    .reverse()
    .find(([id, session]) => {
      const [kind, contentId] = id.split(":");
      const length =
        kind === "scenario"
          ? scenarios.find((s) => s.id === contentId)?.steps.length
          : kind === "course"
            ? microCourses.find((c) => c.id === contentId)?.checks.length
            : 0;
      return (
        length &&
        (session.index > 0 || (session.slide ?? 0) > 0) &&
        session.index < length
      );
    });
  const resume = () => {
    if (!unfinished) return;
    const [kind, id] = unfinished[0].split(":");
    if (kind === "scenario") props.onScenario(id);
    else props.onCourse(id);
  };
  if (props.discoveryOnly)
    return (
      <div className="discovery-page">
        <h1>发现一句想用的英语</h1>
        <p>听一段日常，遇到喜欢的表达就试着用一次。</p>
        <ShortFeed {...props} compact />
      </div>
    );
  if (mode === "home") return <HarborHome {...props} onMode={setMode} />;
  return (
    <div className="experience-home">
      <header className="experience-heading">
        <div>
          <div className="eyebrow">
            <Sparkles size={14} /> ENGLISH, IN YOUR EVERYDAY
          </div>
          <h1>把喜欢的日常，过成英语现场。</h1>
          <p>
            {props.progress.name}，不用等有空。从这一分钟开始，让英语走进生活。
          </p>
        </div>
        <span className="conversation-goal">
          <Target size={15} />
          先把日常聊起来
        </span>
      </header>
      <div className="experience-summary">
        <span>
          <Flame size={16} />
          <strong>{getStreak(props.progress)}</strong> 天探索
        </span>
        <span>
          <Zap size={16} />
          <strong>{stats.xp}</strong> / {props.progress.dailyGoal} 今日 XP
        </span>
        <span>
          <Sprout size={16} />
          <strong>{Object.keys(props.progress.reviews).length}</strong>{" "}
          个词句已相遇
        </span>
        <span className="summary-message">
          <Leaf size={13} />
          每一小步，都算数。
        </span>
      </div>
      {(props.onPath || props.onDaily) && (
        <section className="hub-curriculum-banner" aria-label="分级学习推荐">
          <div>
            <strong>三阶段 · {totalUnits} 单元，从易到难。</strong>
            <small>
              {recommended
                ? recommended.label
                : "全部主线任务已完成，可以换个场景再练一次。"}
            </small>
          </div>
          <div className="hub-curriculum-actions">
            {props.onDaily && (
              <button
                className="text-button hub-daily-entry"
                aria-label="打开今日学习路线"
                onClick={props.onDaily}
              >
                今日路线 <ArrowRight size={14} />
              </button>
            )}
            {props.onPath && (
              <button
                className="text-button"
                aria-label="打开分级学习主线"
                onClick={props.onPath}
              >
                分级学习 <ArrowRight size={14} />
              </button>
            )}
          </div>
        </section>
      )}
      <div className="experience-modes" role="tablist" aria-label="学习方式">
        {modes.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-label={item.title}
            aria-selected={mode === item.id}
            aria-controls="experience-panel"
            onClick={() => setMode(item.id)}
          >
            <span className="mode-symbol">
              <item.icon
                size={21}
                fill={
                  item.id === "feed" && mode === item.id
                    ? "currentColor"
                    : "none"
                }
              />
            </span>
            <span>
              <strong>{item.title}</strong>
              <small>{item.subtitle}</small>
            </span>
            {mode === item.id && <span className="mode-active-dot" />}
          </button>
        ))}
      </div>
      <div className="experience-content-grid">
        <div
          className="experience-primary"
          id="experience-panel"
          role="tabpanel"
          aria-label={modes.find((m) => m.id === mode)?.title}
        >
          {mode === "feed" && <ShortFeed {...props} />}
          {mode === "arcade" &&
            (props.onStartGame && props.onDaily ? (
              <ArcadeHub
                progress={props.progress}
                onStart={props.onStartGame}
                onDaily={props.onDaily}
                onDefense={props.onDefense}
              />
            ) : (
              <section
                className="arcade-entry-unavailable"
                aria-label="小游戏入口说明"
              >
                <Puzzle size={30} />
                <h2>换种玩法，也能学一点。</h2>
                <p>小游戏暂时无法打开，可以先继续分级学习。</p>
                {props.onPath && (
                  <button className="text-button" onClick={props.onPath}>
                    继续分级学习 <ArrowRight size={14} />
                  </button>
                )}
              </section>
            ))}
          {mode === "game" && (
            <section className="scenario-selection">
              <div className="mode-intro">
                <span className="content-label">
                  PLAY YOUR NEXT CONVERSATION
                </span>
                <h2>故事的下一句，由你来说。</h2>
                <p>
                  点一杯咖啡，问一次路，认识一个新朋友。选错也没关系，再试一句就好。
                </p>
              </div>
              <DiscoveryStageFilter
                label="剧情学习阶段"
                selected={stage}
                onChange={setStage}
              />
              <p className="discovery-catalog-count">
                当前 {visibleScenarios.length} 个情景 · 全部 {scenarios.length}{" "}
                个 · 从简单回应到连贯表达
              </p>
              <div className="scenario-grid">
                {visibleScenarios.map((scenario, index) => {
                  const session =
                    props.progress.experience.sessions[
                      `scenario:${scenario.id}`
                    ];
                  const done = completed.includes(`scenario:${scenario.id}`);
                  return (
                    <article
                      className={`scenario-cover scenario-cover-${index % 3}`}
                      key={scenario.id}
                    >
                      <div className="scenario-cover-top">
                        <span>
                          EPISODE {String(index + 1).padStart(2, "0")}
                        </span>
                        <span>
                          {done ? (
                            <>
                              <Check size={12} />
                              已探索
                            </>
                          ) : (
                            `${scenarioStage(scenario.id).title} · 引导式对话`
                          )}
                        </span>
                      </div>
                      <div className="scenario-illustration">
                        <span>{scenario.emoji}</span>
                        <i>“Hello!”</i>
                      </div>
                      <div className="scenario-cover-copy">
                        <span className="content-label">
                          {scenario.location}
                        </span>
                        <h3>{scenario.title}</h3>
                        <p>{scenario.subtitle}</p>
                        <div className="cover-meta">
                          <span>
                            <Clock3 size={13} />约 {scenario.minutes} 分钟
                          </span>
                          <span>{scenario.steps.length} 次交流</span>
                        </div>
                        <button
                          className="primary-button"
                          aria-label={`进入情景：${scenario.title}`}
                          onClick={() => props.onScenario(scenario.id)}
                        >
                          {session &&
                          session.index > 0 &&
                          session.index < scenario.steps.length
                            ? "接着上次聊"
                            : done
                              ? "再玩一次"
                              : "进入情景"}
                          <ArrowRight size={16} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="experience-note">
                <Gamepad2 size={18} />
                <p>
                  这些是为初学者设计的预设剧情练习。每一步都有中文帮助，慢慢来，直到你能自然接话。
                </p>
              </div>
            </section>
          )}
          {mode === "class" && (
            <section className="course-selection">
              <div className="mode-intro">
                <span className="content-label">
                  ONE IDEA. ONE LITTLE CLASS.
                </span>
                <h2>读懂一段，再学会用一句。</h2>
                <p>从课文理解、语法对比走到复述和换场景练习。</p>
              </div>
              <DiscoveryStageFilter
                label="课程学习阶段"
                selected={stage}
                onChange={setStage}
              />
              <p className="discovery-catalog-count">
                当前 {visibleCourses.length} 节课程 · 全部 {courses.length} 节 ·
                另有 {curriculumStages.length} 组阶段自测
              </p>
              <div className="microcourse-grid">
                {visibleCourses.map((course, index) => {
                  const done = completed.includes(`course:${course.id}`),
                    session =
                      props.progress.experience.sessions[`course:${course.id}`];
                  return (
                    <article
                      className={`microcourse-card microcourse-${index % 4}`}
                      key={course.id}
                    >
                      <div className="microcourse-icon">{course.emoji}</div>
                      <span className="course-number">
                        LESSON {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="content-label">
                        {getStageForCourse(course.id).title} · 听读与句型
                      </span>
                      <h3>{course.title}</h3>
                      <p>{course.subtitle}</p>
                      <div className="cover-meta">
                        <span>
                          <Clock3 size={13} />约 {course.minutes} 分钟
                        </span>
                        <span>
                          {course.slides.length} 段讲解 · {course.checks.length}{" "}
                          次练习
                        </span>
                      </div>
                      <button
                        className="text-button"
                        aria-label={`开始微课：${course.title}`}
                        onClick={() => props.onCourse(course.id)}
                      >
                        {done
                          ? "已完成，重温一下"
                          : session &&
                              ((session.slide ?? 0) > 0 || session.index > 0)
                            ? "接着上次学"
                            : "开始微课"}
                        <ArrowRight size={15} />
                      </button>
                    </article>
                  );
                })}
              </div>
              <section
                className="discovery-checkpoints"
                aria-label="阶段换场景自测"
              >
                <h3>换一个场景，检查能不能用。</h3>
                <p>
                  每阶段有独立的新情景检查，可以提前尝试或重做。完成记录不代表英语等级或考试分数。
                </p>
                <div>
                  {curriculumStages
                    .filter((item) => stage === "all" || item.id === stage)
                    .map((item) => (
                      <button
                        key={item.id}
                        className="text-button"
                        aria-label={`阶段自测：${item.title}`}
                        onClick={() => props.onCourse(item.checkpointId)}
                      >
                        {completed.includes(`course:${item.checkpointId}`) && (
                          <Check size={14} />
                        )}
                        {item.title}自测 <ArrowRight size={14} />
                      </button>
                    ))}
                </div>
              </section>
              <button className="legacy-course-card" onClick={props.onLegacy}>
                <BookOpen size={24} />
                <span>
                  <strong>六站起步热身，也可以再练一次。</strong>
                  <small>原基础练习 · 问候到简单旅行 · 保留旧进度</small>
                </span>
                <ChevronRight size={19} />
              </button>
              <div className="experience-note">
                <GraduationCap size={19} />
                <p>
                  先建立交流基础，再衔接四六级的听读写译与雅思的听说读写；考试专项训练仍在规划中。
                </p>
              </div>
            </section>
          )}
        </div>
        <aside className="experience-side">
          {props.onPath && (
            <button
              className="foundation-entry path-entry"
              onClick={props.onPath}
            >
              <span className="foundation-symbol">
                <Target size={22} />
              </span>
              <span>
                <strong>{totalUnits} 单元，沿着主线往前学</strong>
                <small>课文 · 语法 · 复述 · 换场景自测</small>
              </span>
              <ArrowRight size={17} />
            </button>
          )}
          {recommended && (
            <section className="resume-card curriculum-next-task">
              <span className="content-label">YOUR NEXT LEARNING STEP</span>
              <h3>下一步，练一项新能力。</h3>
              <p>{recommended.label}</p>
              <button
                className="text-button"
                onClick={() =>
                  recommended.kind === "course"
                    ? props.onCourse(recommended.id)
                    : props.onScenario(recommended.id)
                }
              >
                开始推荐任务 <ArrowRight size={15} />
              </button>
            </section>
          )}
          <section className="daily-rhythm">
            <div className="content-label">A LITTLE PRACTICE, EVERY DAY</div>
            <h2>今天，给自己一点成就感。</h2>
            <div className="daily-rhythm-goal">
              <Ring value={stats.xp} max={props.progress.dailyGoal} size={86}>
                <strong>{stats.xp}</strong>
                <small>/ {props.progress.dailyGoal} XP</small>
              </Ring>
              <div>
                <strong>
                  {stats.xp >= props.progress.dailyGoal
                    ? "今天的目标，达成！"
                    : "一小段时间，也能前进一步"}
                </strong>
                <p>
                  完成练习收集经验，
                  <br />
                  按自己的节奏来。
                </p>
              </div>
            </div>
            <div className="daily-path">
              {[
                {
                  label: "听懂一句日常表达",
                  detail: "看短片，试着理解",
                  kind: "clip:",
                },
                {
                  label: "让一段对话继续",
                  detail: "进情景，自己接话",
                  kind: "scenario:",
                },
                {
                  label: "把一个句型弄明白",
                  detail: "看微课，马上练习",
                  kind: "course:",
                },
              ].map((task, i) => (
                <button
                  key={task.kind}
                  onClick={() =>
                    setMode(i === 0 ? "feed" : i === 1 ? "game" : "class")
                  }
                >
                  <span
                    className={`daily-path-step ${todayActivities.some((id) => id.startsWith(task.kind)) ? "done" : ""}`}
                  >
                    {todayActivities.some((id) => id.startsWith(task.kind)) ? (
                      <Check size={13} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span>
                    <strong>{task.label}</strong>
                    <small>{task.detail}</small>
                  </span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          </section>
          {unfinished && (
            <section className="resume-card">
              <span className="content-label">PICK UP WHERE YOU LEFT OFF</span>
              <h3>上次的故事，还在等你。</h3>
              <p>已保存进度，不用重新开始。</p>
              <button className="text-button" onClick={resume}>
                继续学习
                <ArrowRight size={15} />
              </button>
            </section>
          )}
          <section className="learning-promise">
            <span className="promise-symbol">✦</span>
            <h3>
              会英语，是为了
              <br />
              更自在地生活。
            </h3>
            <p>
              看懂，是第一步。
              <br />
              敢接一句，是下一步。
              <br />
              我们一起，慢慢走到聊起来。
            </p>
            <span>ENJOY THE LITTLE CONVERSATIONS</span>
          </section>
          <button className="foundation-entry" onClick={props.onLegacy}>
            <span className="foundation-symbol">
              <Compass size={22} />
            </span>
            <span>
              <strong>六站起步热身</strong>
              <small>开始今日冒险</small>
            </span>
            <ArrowRight size={17} />
          </button>
          <button className="backpack-entry" onClick={props.onReview}>
            <Headphones size={17} />
            <span>今天学的，记得再见一面。</span>
            <ChevronRight size={15} />
          </button>
        </aside>
      </div>
      <footer className="experience-footer">
        <Leaf size={13} />
        <span>兴趣带你开始，练习带你走远。</span>
        <span>EVERYDAY ENGLISH, YOUR WAY.</span>
      </footer>
    </div>
  );
}
