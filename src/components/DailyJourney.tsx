import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CircleCheck,
  Clock3,
  Compass,
  Gamepad2,
  Leaf,
  Mic,
  MessageCircle,
  Volume2,
} from "lucide-react";
import { getDailyJourney } from "../learning/daily-journey";
import type { Progress } from "../learning/types";
import type { DailyMinutes, GameMode, StartGameOptions } from "../games/types";
import SpeakingRecorder from "./SpeakingRecorder";
import { speak } from "./ui";
import "../styles/daily-journey.css";

export interface DailyJourneyProps {
  progress: Progress;
  notify: (message: string) => void;
  suspended?: boolean;
  onStartGame: (
    mode: GameMode,
    options?: StartGameOptions,
  ) => void | Promise<unknown>;
  onCourse: (id: string) => void;
  onScenario: (id: string) => void;
  onSpeakConfirmed: () => Promise<boolean>;
  onMinutes: (minutes: DailyMinutes) => Promise<boolean>;
  onReview: () => void;
  onPath: () => void;
  onWatch: () => void;
  onDefense?: () => void;
  onEncounter?: () => void;
}

type JourneyTask = ReturnType<typeof getDailyJourney>["tasks"][number];

const choices: { minutes: DailyMinutes; label: string; description: string }[] =
  [
    { minutes: 3, label: "轻量", description: "忙的时候，守过一波就好" },
    { minutes: 10, label: "日常", description: "远征、生活回应，再说一句" },
    { minutes: 15, label: "完整", description: "再接一小节课程，连起来用" },
  ];

export default function DailyJourney(props: DailyJourneyProps) {
  const journey = getDailyJourney(props.progress);
  const [busy, setBusy] = useState<string | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const speakingHeading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const { plan, unit } = journey;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    if (props.suspended) window.speechSynthesis?.cancel();
  }, [props.suspended]);
  useEffect(() => {
    setIssue(null);
    window.speechSynthesis?.cancel();
  }, [plan?.day, unit?.id]);

  const run = async (
    key: string,
    action: () => unknown | Promise<unknown>,
    failure: string,
  ) => {
    if (busy || props.suspended) return;
    setBusy(key);
    setIssue(null);
    try {
      if ((await action()) === false) throw new Error("not saved");
    } catch {
      if (mounted.current) {
        setIssue(failure);
        props.notify(failure);
      }
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  if (!plan || !unit)
    return (
      <section
        className="daily-journey-page empty-state"
        aria-label="今日学习路线"
      >
        <h1>今日路线暂时无法读取。</h1>
        <p>你的记录没有改变，可以先从分级主线继续。</p>
        <button className="primary-button" onClick={props.onPath}>
          回到分级主线 <ArrowRight size={16} />
        </button>
      </section>
    );

  const spoken = props.progress.games.spokenDays.includes(plan.day);
  const disabled = Boolean(busy || props.suspended);
  const openSpeaking = () => {
    speakingHeading.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
    speakingHeading.current?.focus({ preventScroll: true });
  };
  const taskAction = (task: JourneyTask) => {
    if (task.action === "speak") {
      openSpeaking();
      return;
    }
    void run(
      task.id,
      () => {
        if (task.action === "game")
          return props.onStartGame(task.mode ?? "match", { unitId: unit.id });
        if (task.action === "defense")
          return props.onDefense
            ? props.onDefense()
            : props.onStartGame(task.mode ?? "match", { unitId: unit.id });
        if (task.action === "encounter") {
          if (!props.onEncounter)
            throw new Error("生活对话暂时无法打开，请稍后重试。");
          return props.onEncounter();
        }
        return plan.task.kind === "course"
          ? props.onCourse(plan.task.id)
          : props.onScenario(plan.task.id);
      },
      "这一步暂时没有打开，进度仍在，可以再试一次。",
    );
  };

  return (
    <section className="daily-journey-page" aria-label="今日学习路线">
      <header className="page-heading daily-heading">
        <div>
          <div className="eyebrow">
            <Compass size={15} /> A LITTLE PLAY, A LITTLE PROGRESS
          </div>
          <h1>今天，只走一小段。</h1>
          <p>守过一波远征，回应一个生活情景，再把英语说成自己的。</p>
        </div>
        <span className="gentle-label">
          <Clock3 size={14} /> 可以分几次完成
        </span>
      </header>

      <div
        className="daily-minute-picker"
        role="group"
        aria-label="选择今日建议时长"
      >
        {choices.map((choice) => (
          <button
            key={choice.minutes}
            aria-label={`${choice.minutes} 分钟`}
            aria-pressed={journey.minutes === choice.minutes}
            disabled={disabled}
            onClick={() => {
              if (choice.minutes === journey.minutes) return;
              void run(
                "minutes",
                () => props.onMinutes(choice.minutes),
                "没有保存这次时长选择，可以再试一次。",
              );
            }}
          >
            <span className="daily-choice-top">
              <strong>
                {choice.minutes}
                <small> 分钟</small>
              </strong>
              <span>{choice.label}</span>
            </span>
            <small>{choice.description}</small>
          </button>
        ))}
      </div>
      <p className="daily-gentle-note">
        这是建议时长，不是倒计时。可以随时停下，下次接着来，也不必为了凑经验继续刷。
      </p>

      <section className="daily-route-overview" aria-label="今日任务进度">
        <div>
          <span className="small-label">ONE CLEAR NEXT STEP</span>
          <h2>
            {journey.complete
              ? "给今天留一个轻松的句号。"
              : "玩一点，学一点，再说一点。"}
          </h2>
          <p>
            今日推荐第 {unit.day} 单元「{unit.title}
            」。远征与营地回应也会留下真实进度，已完成的步骤会保留。
          </p>
        </div>
        <div className="daily-route-progress">
          <strong>
            {journey.completedTasks}
            <small> / {journey.totalTasks}</small>
          </strong>
          <span>个小目标已完成</span>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="今日路线完成任务"
            aria-valuemin={0}
            aria-valuemax={journey.totalTasks}
            aria-valuenow={journey.completedTasks}
          >
            <i
              style={{
                width: `${journey.totalTasks ? (journey.completedTasks / journey.totalTasks) * 100 : 0}%`,
              }}
            />
          </div>
        </div>
      </section>

      {issue && (
        <p className="daily-save-issue" role="alert">
          {issue}
        </p>
      )}
      <div className="daily-task-grid">
        {journey.tasks.map((task, index) => {
          const Icon =
            task.action === "game" || task.action === "defense"
              ? Gamepad2
              : task.action === "encounter"
                ? MessageCircle
                : task.action === "learn"
                  ? BookOpen
                  : Mic;
          return (
            <article
              key={task.id}
              className={`daily-task${task.done ? " complete" : ""}`}
              data-task-id={task.id}
            >
              <div className="daily-task-top">
                <span className="daily-task-step">
                  {task.done ? (
                    <Check size={17} />
                  ) : (
                    String(index + 1).padStart(2, "0")
                  )}
                </span>
                <span>
                  <Clock3 size={12} />
                  {task.estimate}
                </span>
              </div>
              <span className="daily-task-icon">
                <Icon size={25} />
              </span>
              <h3>{task.title}</h3>
              <p>{task.description}</p>
              <div className="daily-task-footer">
                <span className="daily-task-evidence">
                  {task.done ? (
                    <>
                      <CircleCheck size={13} />
                      已完成，可重温
                    </>
                  ) : (
                    "准备好就开始"
                  )}
                </span>
                <button
                  className="text-button"
                  disabled={disabled}
                  onClick={() => taskAction(task)}
                  aria-label={
                    task.action === "learn"
                      ? "学习一小节"
                      : task.action === "speak"
                        ? "去开口"
                        : `开始：${task.title}`
                  }
                >
                  {busy === task.id
                    ? "正在打开…"
                    : task.action === "learn"
                      ? "学习一小节"
                      : task.action === "speak"
                        ? "去开口"
                        : task.done
                          ? "再玩一关"
                          : "开始这一关"}
                  <ArrowRight size={15} />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <section className="daily-speaking" aria-label="今日自主表达">
        <div className="path-section-heading">
          <div>
            <span className="small-label">YOUR OWN WORDS</span>
            <h2 ref={speakingHeading} tabIndex={-1}>
              <Mic size={20} />
              把今天的一句，说成自己的。
            </h2>
          </div>
          <span className="path-section-tag">
            {journey.minutes === 3
              ? "开口可选"
              : `${unit.speaking.seconds} 秒表达`}
          </span>
        </div>
        <p className="daily-speaking-prompt">{unit.speaking.prompt}</p>
        <p className="daily-speaking-intro">
          先用自己的信息说一遍，允许停顿和重来。可以直接出声，也可以自愿录下来回听。
        </p>
        <SpeakingRecorder
          key={`${plan.day}-${unit.id}`}
          prompt={unit.speaking.prompt}
          filename={`daily-${plan.day}-${unit.id}`}
          maxSeconds={unit.speaking.seconds}
          suspended={props.suspended}
        />
        <details className="daily-speaking-model">
          <summary>需要一点提示？看表达示例</summary>
          <p lang="en">{unit.speaking.modelAnswer}</p>
          <small>{unit.speaking.translation}</small>
          <button
            className="text-button"
            disabled={disabled}
            onClick={() => speak(unit.speaking.modelAnswer, props.notify)}
          >
            <Volume2 size={15} />
            听表达示例
          </button>
        </details>
        <div className="daily-speaking-confirm">
          <div>
            <strong>我已经尝试出声，并检查了表达。</strong>
            <p>
              这是自主确认，不是自动口语评分。无需录音也能完成；听过示例不会自动打勾。
            </p>
          </div>
          <button
            className="primary-button"
            disabled={disabled || spoken}
            onClick={() =>
              void run(
                "speaking",
                props.onSpeakConfirmed,
                "开口自查暂时没有保存，准备好后可以再试一次。",
              )
            }
          >
            <Check size={15} />
            {busy === "speaking"
              ? "正在保存自查…"
              : spoken
                ? "今天已自行确认开口"
                : "我已说过并自查"}
          </button>
        </div>
      </section>

      {journey.complete && (
        <section className="daily-finish" role="status">
          <span>
            <Leaf size={25} />
          </span>
          <div>
            <h2>今天这一小步已完成。</h2>
            <p>
              可以收工了。想继续，也可以挑一段喜欢的内容；明天再来，不需要今天一次学完。
            </p>
          </div>
        </section>
      )}
      <section className="daily-free-choice" aria-label="自由安排学习">
        <div>
          <h2>还有余力，就自己选。</h2>
          <p>小游戏答对不等于已经记住。到期词句仍需独立回忆并如实自评。</p>
        </div>
        <div>
          <button
            className="secondary-button"
            disabled={disabled}
            aria-label="打开到期复习"
            onClick={props.onReview}
          >
            {journey.dueCount
              ? `复习到期 ${journey.dueCount} 个词句`
              : "打开记忆背包"}
            <ArrowRight size={15} />
          </button>
          <button
            className="text-button"
            disabled={disabled}
            onClick={props.onPath}
          >
            回到分级主线 <ArrowRight size={15} />
          </button>
          <button
            className="text-button"
            disabled={disabled}
            onClick={props.onWatch}
          >
            自由刷一会儿 <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </section>
  );
}
