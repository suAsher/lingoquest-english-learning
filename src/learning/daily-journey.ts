import {
  GAME_MODES,
  type DailyLearningTask,
  type DailyMinutes,
  type DailyPlan,
  type GameMode,
} from "../games/types";
import { learningUnits, type LearningUnit } from "../path";
import { curriculumStages } from "../curriculum/stages";
import { getDueWords, localDate } from "./engine";
import { getRecommendedTask, getStageForCourse } from "./graded-curriculum";
import type { Progress } from "./types";

export interface DailyJourneyTask {
  id: string;
  title: string;
  description: string;
  estimate: string;
  done: boolean;
  action: "defense" | "encounter" | "game" | "learn" | "speak";
  mode?: GameMode;
}

function unitForTask(task: DailyLearningTask): LearningUnit {
  const linked = learningUnits.find(
    (unit) => unit.course.id === task.id || unit.scenario.id === task.id,
  );
  if (linked) return linked;
  const checkpoint = curriculumStages.find(
    (stage) => stage.checkpointId === task.id,
  );
  return checkpoint
    ? (learningUnits
        .filter(
          (unit) => getStageForCourse(unit.course.id).id === checkpoint.id,
        )
        .at(-1) ?? learningUnits[0])
    : learningUnits[0];
}

function todayLearning(
  progress: Progress,
  day: string,
): DailyLearningTask | undefined {
  const completed = progress.experience.activityLog[day] ?? [];
  for (const id of [...completed].reverse()) {
    const [kind, contentId] = id.split(":");
    if ((kind === "course" || kind === "scenario") && contentId)
      return { kind, id: contentId };
  }
}

/** Freeze the route, not the learner: subsequent completed tasks do not move its target. */
export function ensureDailyPlan(
  progress: Progress,
  date = new Date(),
): Progress {
  const day = localDate(date);
  if (progress.games.dailyPlan?.day === day) return progress;
  const already = todayLearning(progress, day);
  const recommended = getRecommendedTask(progress);
  const fallback = learningUnits.at(-1)!;
  const task: DailyLearningTask =
    already ??
    (recommended
      ? { kind: recommended.kind, id: recommended.id }
      : { kind: "scenario", id: fallback.scenario.id });
  const plan: DailyPlan = {
    day,
    unitId: unitForTask(task).id,
    task,
    learningDone: Boolean(already),
  };
  return { ...progress, games: { ...progress.games, dailyPlan: plan } };
}

export function setDailyMinutes(
  progress: Progress,
  minutes: DailyMinutes,
): Progress {
  if (![3, 10, 15].includes(minutes))
    throw new Error("请选择3、10或15分钟路线。");
  if (progress.games.minutes === minutes) return progress;
  return { ...progress, games: { ...progress.games, minutes } };
}

/** Call only after a correct response or a forward lecture step is committed. */
export function recordDailyLearning(
  progress: Progress,
  task: DailyLearningTask,
  date = new Date(),
): Progress {
  const plan = progress.games.dailyPlan;
  if (
    !plan ||
    plan.day !== localDate(date) ||
    plan.learningDone ||
    plan.task.kind !== task.kind ||
    plan.task.id !== task.id
  )
    return progress;
  const id = `${task.kind}:${task.id}` as const;
  const session = progress.experience.sessions[id];
  const hasActualProgress = Boolean(
    session &&
    (session.index > 0 || (task.kind === "course" && (session.slide ?? 0) > 0)),
  );
  if (!hasActualProgress) return progress;
  return {
    ...progress,
    games: { ...progress.games, dailyPlan: { ...plan, learningDone: true } },
  };
}

export function confirmDailySpeaking(
  progress: Progress,
  date = new Date(),
): Progress {
  const planned = ensureDailyPlan(progress, date);
  const day = localDate(date);
  if (planned.games.spokenDays.includes(day)) return planned;
  if (planned.games.spokenDays.length >= 20_000)
    throw new Error("开口记录已达到本机容量，请保留备份。");
  return {
    ...planned,
    games: { ...planned.games, spokenDays: [...planned.games.spokenDays, day] },
  };
}

export function getRecommendedGameMode(
  progress: Progress,
  date = new Date(),
): GameMode {
  const day = localDate(date);
  const hash = [...day].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const start = hash % GAME_MODES.length;
  const order = [...GAME_MODES.slice(start), ...GAME_MODES.slice(0, start)];
  return (
    order.find((mode) => !progress.games.log[day]?.includes(mode)) ?? order[0]
  );
}

function expeditionTask(done: boolean, mode: GameMode): DailyJourneyTask {
  return {
    id: "game-one",
    title: "完成一波远征，或一关轻练习",
    description: "守住一波就算今天的一小步；也可选词句练习，不要求打完整局。",
    estimate: "约2–3分钟",
    done,
    action: "defense",
    mode,
  };
}
function encounterTask(done: boolean): DailyJourneyTask {
  return {
    id: "encounter",
    title: "在生活任务中，真正回应两句",
    description:
      "到营地提出需求、确认信息；完成两轮回应才记录，看过示例不等于独立表达。",
    estimate: "约2–4分钟",
    done,
    action: "encounter",
  };
}
function learningTask(plan: DailyPlan): DailyJourneyTask {
  return {
    id: "learn",
    title: "沿主线，学一点新内容",
    description:
      plan.task.kind === "course"
        ? "向前读完一小节，或检查一道题；不必一次完成整单元。"
        : "接住一轮情景回应，再把话说完整。",
    estimate: "约4–6分钟",
    done: plan.learningDone,
    action: "learn",
  };
}
function speakingTask(done: boolean): DailyJourneyTask {
  return {
    id: "speak",
    title: "用自己的信息开口",
    description: "可以录音回听，也可以直接朗读后自行确认。",
    estimate: "约1–2分钟",
    done,
    action: "speak",
  };
}
export function getDailyJourney(progress: Progress, date = new Date()) {
  const planned = ensureDailyPlan(progress, date),
    plan = planned.games.dailyPlan!;
  const unit = learningUnits.find((item) => item.id === plan.unitId)!;
  const minutes = planned.games.minutes,
    day = localDate(date),
    plays = planned.games.log[day]?.length ?? 0;
  const mode = getRecommendedGameMode(planned, date);
  const evidence = planned.adventure.daily[day];
  const first = expeditionTask(
      plays > 0 || Boolean(evidence?.waves.length),
      mode,
    ),
    learn = learningTask(plan);
  const encounter = encounterTask(Boolean(evidence?.missions.length)),
    speak = speakingTask(planned.games.spokenDays.includes(day));
  const tasks =
    minutes === 3
      ? [first]
      : minutes === 10
        ? [first, encounter, speak]
        : [first, encounter, learn, speak];
  const completedTasks = tasks.filter((task) => task.done).length;
  return {
    plan,
    unit,
    minutes,
    tasks,
    completedTasks,
    totalTasks: tasks.length,
    complete: completedTasks === tasks.length,
    dueCount: getDueWords(planned, date).length,
  };
}
