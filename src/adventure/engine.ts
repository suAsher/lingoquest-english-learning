import { reduceDefense } from "../defense/engine";
import { isCorrect, localDate } from "../learning/engine";
import { collectPhrase } from "../learning/experience";
import type { Progress } from "../learning/types";
import { adventureEncounters, getEncounterDefinition } from "./content";
import { addGuideSteps, MAX_ATTEMPTS, MAX_DAYS, replaceDay } from "./limits";
import type {
  AdventureAction,
  AdventureResult,
  EncounterAttempt,
  LearningEncounter,
} from "./types";

function result(
  progress: Progress,
  accepted: boolean,
  complete: boolean,
  message: string,
): AdventureResult {
  return { progress, accepted, complete, message };
}
function definition(attempt: EncounterAttempt) {
  const encounter = getEncounterDefinition(attempt.encounterId)!;
  return {
    attempt,
    encounter,
    intent: encounter.intents.find((intent) => intent.id === attempt.intentId)!,
  };
}
export function getActiveEncounter(progress: Progress) {
  const id = progress.adventure.activeAttemptId;
  return id && progress.adventure.attempts[id]
    ? definition(progress.adventure.attempts[id])
    : null;
}
export function getRecommendedEncounter(progress: Progress): LearningEncounter {
  const run = progress.defense.run;
  if (run?.phase === "camp")
    return adventureEncounters.find(
      (encounter) => encounter.stage === run.stage,
    )!;
  const done = Object.values(progress.adventure.attempts)
    .filter((attempt) => attempt.completedOn)
    .map((attempt) => attempt.encounterId);
  const next = adventureEncounters.find(
    (encounter) => !done.includes(encounter.id),
  );
  if (next) return next;
  const day = localDate();
  const hash = [...day].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return adventureEncounters[hash % adventureEncounters.length];
}
function saveAttempt(progress: Progress, attempt: EncounterAttempt): Progress {
  return {
    ...progress,
    adventure: {
      ...progress.adventure,
      attempts: { ...progress.adventure.attempts, [attempt.id]: attempt },
    },
  };
}
function start(
  progress: Progress,
  action: Extract<AdventureAction, { type: "start" }>,
  date: Date,
): AdventureResult {
  const encounter = getEncounterDefinition(action.encounterId);
  const intent = encounter?.intents.find((item) => item.id === action.intentId);
  if (!encounter || !intent)
    throw new Error("没有找到这项营地任务，请重新选择。");
  const contextual =
    action.runId !== undefined || action.campWave !== undefined;
  const run = progress.defense.run;
  if (
    contextual &&
    (!Number.isSafeInteger(action.runId) ||
      !action.campWave ||
      !run ||
      run.id !== action.runId ||
      run.phase !== "camp" ||
      run.wave !== action.campWave ||
      run.stage !== encounter.stage)
  )
    throw new Error("这座营地的战局已变化，请先查看当前远征。");
  const current = getActiveEncounter(progress)?.attempt;
  const existing = contextual
    ? Object.values(progress.adventure.attempts).find(
        (attempt) =>
          attempt.runId === action.runId &&
          attempt.campWave === action.campWave,
      )
    : current &&
        !current.completedOn &&
        current.runId === null &&
        current.encounterId === encounter.id &&
        current.intentId === intent.id
      ? current
      : undefined;
  if (existing) {
    const next =
      progress.adventure.activeAttemptId === existing.id
        ? progress
        : {
            ...progress,
            adventure: { ...progress.adventure, activeAttemptId: existing.id },
          };
    return result(
      next,
      true,
      Boolean(existing.completedOn),
      "已接回保存的对话。",
    );
  }
  if (
    progress.adventure.sequence >= 999999 ||
    Object.keys(progress.adventure.attempts).length >= MAX_ATTEMPTS
  )
    throw new Error("本机表达记录已达到容量，请先导出学习备份。");
  const sequence = progress.adventure.sequence + 1,
    id = `enc-${sequence}`;
  const attempt: EncounterAttempt = {
    id,
    encounterId: encounter.id,
    intentId: intent.id,
    runId: action.runId ?? null,
    campWave: action.campWave ?? null,
    step: 0,
    responses: [],
    hintedSteps: [],
    mistakes: 0,
    startedOn: localDate(date),
    completedOn: null,
    rewardClaimed: false,
    selfChecked: false,
    spokenOn: null,
  };
  return result(
    {
      ...progress,
      adventure: {
        ...progress.adventure,
        sequence,
        attempts: { ...progress.adventure.attempts, [id]: attempt },
        activeAttemptId: id,
      },
    },
    true,
    false,
    "从自己的需求开始，回应对方的一句话。",
  );
}
function finish(
  progress: Progress,
  attempt: EncounterAttempt,
  date: Date,
): Progress {
  const day = localDate(date),
    current = progress.adventure.daily[day] ?? { waves: [], missions: [] };
  let next = saveAttempt(progress, { ...attempt, completedOn: day });
  next = {
    ...next,
    adventure: replaceDay(next.adventure, day, {
      ...current,
      missions: current.missions.includes(attempt.id)
        ? current.missions
        : [...current.missions, attempt.id],
    }),
  };
  const run = next.defense.run;
  if (
    attempt.runId !== null &&
    run?.id === attempt.runId &&
    run.phase === "camp" &&
    run.wave === attempt.campWave
  ) {
    const intent = definition(attempt).intent;
    const defense = reduceDefense(next.defense, {
      type: "camp",
      runId: run.id,
      reward: intent.reward,
    });
    if (defense !== next.defense) {
      next = saveAttempt(
        { ...next, defense },
        { ...next.adventure.attempts[attempt.id], rewardClaimed: true },
      );
      next = { ...next, adventure: addGuideSteps(next.adventure, ["camp"]) };
    }
  }
  return next;
}
/** Authored examples and labelled self-checks; never a free-form AI grade. */
export function applyAdventureAction(
  progress: Progress,
  action: AdventureAction,
  date = new Date(),
): AdventureResult {
  localDate(date);
  if (action.type === "start") return start(progress, action, date);
  if (action.type === "dismiss-guide") {
    if (typeof action.value !== "boolean") throw new Error("引导选项无效。");
    return result(
      action.value === progress.adventure.guideDismissed
        ? progress
        : {
            ...progress,
            adventure: { ...progress.adventure, guideDismissed: action.value },
          },
      true,
      false,
      action.value ? "已收起引导，可随时重新查看。" : "已重新打开新手引导。",
    );
  }
  const attempt = Object.hasOwn(progress.adventure.attempts, action.attemptId)
    ? progress.adventure.attempts[action.attemptId]
    : undefined;
  if (!attempt)
    return result(
      progress,
      false,
      false,
      "这段对话已变化，请重新打开保存的任务。",
    );
  const { intent } = definition(attempt),
    complete = attempt.step === intent.steps.length;
  if (action.type === "resume") {
    const next =
      progress.adventure.activeAttemptId === attempt.id
        ? progress
        : {
            ...progress,
            adventure: { ...progress.adventure, activeAttemptId: attempt.id },
          };
    return result(
      next,
      true,
      complete,
      "已接回保存的对话，原来的回应和提示记录都在。",
    );
  }
  if (action.type === "collect") {
    if (!complete)
      return result(
        progress,
        false,
        false,
        "先完成这两轮回应，再选择要温习的表达。",
      );
    const next = intent.steps.reduce(
      (saved, step) => collectPhrase(saved, step.phraseId, date),
      progress,
    );
    return result(
      next,
      true,
      true,
      "两句表达已加入记忆背包，之后可以主动回忆自评。",
    );
  }
  if (action.type === "spoken") {
    if (!complete)
      return result(progress, false, false, "先完成回应，再用自己的信息开口。");
    const day = localDate(date);
    if (attempt.spokenOn === day)
      return result(progress, true, true, "今天的自主开口已记录。");
    if (
      !progress.games.spokenDays.includes(day) &&
      progress.games.spokenDays.length >= MAX_DAYS
    )
      throw new Error("本机开口记录已达到容量，请先导出备份。");
    const next = saveAttempt(progress, { ...attempt, spokenOn: day });
    return result(
      {
        ...next,
        games: {
          ...next.games,
          spokenDays: next.games.spokenDays.includes(day)
            ? next.games.spokenDays
            : [...next.games.spokenDays, day],
        },
      },
      true,
      true,
      "已记录你自主确认的开口，不含自动口语评分。",
    );
  }
  if (progress.adventure.activeAttemptId !== attempt.id)
    return result(
      progress,
      false,
      complete,
      "当前已切换到另一段对话，请重新打开这项任务。",
    );
  if (complete)
    return result(
      progress,
      false,
      true,
      "这段对话已经完成，补给不会重复发放。",
    );
  const step = intent.steps[attempt.step];
  if (action.type === "hint") {
    const next = attempt.hintedSteps.includes(attempt.step)
      ? progress
      : saveAttempt(progress, {
          ...attempt,
          hintedSteps: [...attempt.hintedSteps, attempt.step],
        });
    return result(next, true, false, step.example);
  }
  if (typeof action.value !== "string" || action.value.length > 500)
    throw new Error("请输入500字以内的回应。");
  const value = action.value.trim();
  if (!value) return result(progress, false, false, "先写一句回应，再继续。");
  const self = action.type === "self-check";
  if (self && !attempt.hintedSteps.includes(attempt.step))
    return result(
      progress,
      false,
      false,
      "先查看参考回应，再对照自己的表达进行自查。",
    );
  if (!self && !step.answers.some((answer) => isCorrect(value, answer))) {
    if (attempt.mistakes >= 100000)
      throw new Error("这项任务的尝试记录已达到容量，请保留备份。");
    return result(
      saveAttempt(progress, { ...attempt, mistakes: attempt.mistakes + 1 }),
      false,
      false,
      "这句话暂未匹配到练习示例，不代表英语错误。可查看参考，对照后自查继续。",
    );
  }
  const updated = {
    ...attempt,
    step: attempt.step + 1,
    responses: [...attempt.responses, value],
    selfChecked: attempt.selfChecked || self,
  };
  const done = updated.step === intent.steps.length;
  const next = done
    ? finish(progress, updated, date)
    : saveAttempt(progress, updated);
  return result(
    next,
    true,
    done,
    done
      ? next.adventure.attempts[attempt.id].rewardClaimed
        ? "对话完成，选择的补给已送到当前营地。"
        : "对话完成，回应已保存。可加入复习，再用自己的信息说一次。"
      : self
        ? "已记录自查回应。接着回应对方的追问。"
        : "回应已保存。接着回应对方的追问。",
  );
}
