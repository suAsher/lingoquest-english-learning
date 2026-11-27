import { coachExpressions } from "./content";
import { addConversationDays, conversationToday } from "../conversation/engine";
import { conversationScenarios } from "../conversation/content";
import type { Progress } from "../learning/types";
import type { CoachState, CoachLibraryRow, DailyCoachPlan } from "./types";
export function getCoachLibrary(
  state: CoachState,
  day = conversationToday(),
): CoachLibraryRow[] {
  return coachExpressions.map((e) => {
    const evidence = state.evidence
      .filter((x) => x.expressionId === e.id)
      .sort((a, b) => a.day.localeCompare(b.day));
    let interval = 0,
      lastDay: string | null = null;
    for (const item of evidence) {
      const independent = item.hints === 0 && item.retries === 0;
      if (lastDay !== item.day) {
        interval = independent
          ? interval === 0
            ? 1
            : interval === 1
              ? 3
              : interval === 3
                ? 7
                : Math.min(30, interval * 2)
          : 1;
        lastDay = item.day;
      } else if (!independent) interval = 1;
    }
    const independent = evidence.filter(
        (x) => x.hints === 0 && x.retries === 0,
      ).length,
      helped = evidence.length - independent;
    return {
      ...e,
      stage: independent
        ? "independent"
        : helped
          ? "helped"
          : evidence.length
            ? "contact"
            : "unseen",
      dueDay: lastDay ? addConversationDays(lastDay, interval) : null,
      interval,
      lastDay,
      attempts: evidence.length,
      helped,
      independent,
      speaking: evidence.filter((x) => x.modality === "speak").length,
      textChecks: evidence.filter((x) => x.source === "text").length,
      selfChecks: evidence.filter((x) => x.source === "self").length,
      transcribed: evidence.filter((x) => x.source === "transcript").length,
      contexts: [...new Set(evidence.map((x) => x.context))],
    };
  });
}
export function getDailyPlan(
  progress: Progress,
  day = conversationToday(),
): DailyCoachPlan {
  const state = progress.coach ?? {
    minutes: 10,
    sequence: 0,
    active: null,
    history: [],
    evidence: [],
    practiceDays: [],
  };
  const reviewTarget = state.minutes === 20 ? 2 : 1,
    conversationTarget = state.minutes === 2 ? 0 : state.minutes === 20 ? 2 : 1;
  const reviewDone = state.history.filter((x) => x.completedDay === day).length;
  const conversationDone =
    progress.conversation?.history.filter((x) => x.completedDay === day)
      .length ?? 0;
  const resumeReview = Boolean(state.active && !state.active.complete),
    resumeConversation = Boolean(
      progress.conversation?.active && !progress.conversation.active.complete,
    );
  const rows = getCoachLibrary(state, day);
  const needsHelp = (id: string) => {
    const latest = state.evidence.filter((x) => x.expressionId === id).at(-1);
    return Boolean(latest && (latest.hints > 0 || latest.retries > 0));
  };
  const due = rows
    .filter((x) => x.dueDay && x.dueDay <= day)
    .sort(
      (a, b) =>
        Number(needsHelp(b.id)) - Number(needsHelp(a.id)) ||
        (a.dueDay ?? "").localeCompare(b.dueDay ?? ""),
    )[0];
  const pick =
    due ??
    rows.find((x) => x.stage === "unseen") ??
    rows
      .slice()
      .sort((a, b) => (a.lastDay ?? "").localeCompare(b.lastDay ?? ""))[0];
  const completed = new Set(
    progress.conversation?.history.map((x) => x.scenarioId) ?? [],
  );
  const lastContext = due
    ? state.evidence.filter((x) => x.expressionId === due.id).at(-1)?.context
    : null;
  const transfer = due?.tasks.find((x) => x.context !== lastContext)?.context;
  const scene =
    (transfer
      ? conversationScenarios.find((x) => x.id === transfer)
      : undefined) ??
    conversationScenarios.find((x) => !completed.has(x.id)) ??
    conversationScenarios[
      (progress.conversation?.sequence ?? 0) % conversationScenarios.length
    ];
  return {
    minutes: state.minutes,
    day,
    reviewTarget,
    conversationTarget,
    reviewDone,
    conversationDone,
    resumeReview,
    resumeConversation,
    complete:
      reviewDone >= reviewTarget &&
      conversationDone >= conversationTarget &&
      !resumeReview &&
      !resumeConversation,
    review: resumeReview
      ? {
          expressionId: state.active!.expressionId,
          reason: "上次的表达练习还没完成，先接着练。",
        }
      : reviewDone >= reviewTarget
        ? null
        : {
            expressionId: pick.id,
            reason: due
              ? "这个表达到了复习时间，换个场景再试一次。"
              : pick.stage === "unseen"
                ? "先尝试一个日常表达，需要时可以看提示。"
                : "再换一个情境，看看能否自己说清楚。",
          },
    conversation: resumeConversation
      ? {
          scenarioId: progress.conversation!.active!.scenarioId,
          reason: "上次对话的选择已经保存，继续把这件事聊完。",
        }
      : conversationDone >= conversationTarget
        ? null
        : {
            scenarioId: scene.id,
            reason: due
              ? `换到这个场景，再练“${due.title}”。`
              : completed.has(scene.id)
                ? "再选另一种回应，练习处理不同情况。"
                : "把表达放进一段新的生活交流。",
          },
  };
}
