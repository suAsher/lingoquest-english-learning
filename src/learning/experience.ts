import { allClips as clips } from "./content-registry";
import { allExperiencePhrases as experiencePhrases } from "./content-registry";
import type {
  ActivityFeedback,
  ActivityId,
  ActivitySession,
} from "../experience/types";
import { getActivityDefinition } from "./activity-catalog";
import { getTodayStats, isCorrect, localDate } from "./engine";
import type { Progress } from "./types";

export interface ActivityAnswerResult extends ActivityFeedback {
  progress: Progress;
}

function initialSession(course = false): ActivitySession {
  return {
    index: 0,
    answers: [],
    mistakes: 0,
    ...(course ? { slide: 0 } : {}),
  };
}

export function collectPhrase(
  progress: Progress,
  phraseId: string,
  date = new Date(),
): Progress {
  if (!experiencePhrases.some((phrase) => phrase.id === phraseId))
    throw new Error("这个表达暂时无法收藏。");
  if (progress.experience.savedPhraseIds.includes(phraseId)) return progress;
  return {
    ...progress,
    experience: {
      ...progress.experience,
      savedPhraseIds: [...progress.experience.savedPhraseIds, phraseId],
    },
    reviews: {
      ...progress.reviews,
      [phraseId]: {
        wordId: phraseId,
        due: localDate(date),
        interval: 0,
        streak: 0,
      },
    },
  };
}

export function setLastClip(progress: Progress, clipId: string): Progress {
  if (!clips.some((clip) => clip.id === clipId))
    throw new Error("没有找到这段情景。");
  if (progress.experience.lastClipId === clipId) return progress;
  return {
    ...progress,
    experience: { ...progress.experience, lastClipId: clipId },
  };
}

/** Watched is browsing history only: no XP, mastery or completion is awarded. */
export function markClipWatched(progress: Progress, clipId: string): Progress {
  if (!clips.some((clip) => clip.id === clipId))
    throw new Error("没有找到这段情景。");
  if (progress.experience.watchedClipIds.includes(clipId)) return progress;
  return {
    ...progress,
    experience: {
      ...progress.experience,
      watchedClipIds: [...progress.experience.watchedClipIds, clipId],
    },
  };
}

export function setCourseSlide(
  progress: Progress,
  courseId: string,
  index: number,
): Progress {
  const id = `course:${courseId}`;
  const definition = getActivityDefinition(id);
  if (
    !definition ||
    !Number.isInteger(index) ||
    index < 0 ||
    index > definition.slideCount
  )
    throw new Error("课程位置无效，请重新打开这节小课。");
  const session = progress.experience.sessions[id] ?? initialSession(true);
  return {
    ...progress,
    experience: {
      ...progress.experience,
      sessions: {
        ...progress.experience.sessions,
        [id]: { ...session, slide: index },
      },
    },
  };
}

export function restartActivity(
  progress: Progress,
  activityId: string,
): Progress {
  const definition = getActivityDefinition(activityId);
  if (!definition) throw new Error("没有找到这个练习。");
  return {
    ...progress,
    experience: {
      ...progress.experience,
      sessions: {
        ...progress.experience.sessions,
        [activityId]: initialSession(definition.kind === "course"),
      },
    },
  };
}

function rewardCompletion(
  progress: Progress,
  id: ActivityId,
  date: Date,
): { progress: Progress; awardedXP: number } {
  const definition = getActivityDefinition(id)!;
  let collected = definition.phraseIds.reduce(
    (state, phraseId) => collectPhrase(state, phraseId, date),
    progress,
  );
  const experience = collected.experience;
  const completedActivities = experience.completedActivities.includes(id)
    ? [...experience.completedActivities]
    : [...experience.completedActivities, id];
  const day = localDate(date);
  const rewarded = experience.activityLog[day]?.includes(id) ?? false;
  const awardedXP = rewarded ? 0 : definition.xp;
  const stats = getTodayStats(collected, date);
  collected = {
    ...collected,
    xp: collected.xp + awardedXP,
    experience: {
      ...experience,
      completedActivities,
      activityLog: rewarded
        ? experience.activityLog
        : {
            ...experience.activityLog,
            [day]: [...(experience.activityLog[day] ?? []), id],
          },
    },
    history: awardedXP
      ? {
          ...collected.history,
          [day]: {
            ...stats,
            xp: stats.xp + awardedXP,
            activities: stats.activities + 1,
          },
        }
      : collected.history,
  };
  return { progress: collected, awardedXP };
}

export function submitActivityAnswer(
  progress: Progress,
  activityId: string,
  answer: string,
  date = new Date(),
): ActivityAnswerResult {
  const definition = getActivityDefinition(activityId);
  if (!definition) throw new Error("没有找到这个练习。");
  if (typeof answer !== "string" || !answer.trim() || answer.length > 500)
    throw new Error("先试着回应一句，再检查答案吧。");
  const session =
    progress.experience.sessions[activityId] ??
    initialSession(definition.kind === "course");
  if (session.index >= definition.questions.length)
    return {
      progress,
      correct: true,
      complete: true,
      awardedXP: 0,
      feedback: "这个练习已经完成，可以重新练习。",
    };
  const question = definition.questions[session.index];
  const correct = question.answers.some((expected) =>
    isCorrect(answer, expected),
  );
  const selected = question.options?.find((option) =>
    isCorrect(answer, option.text),
  );
  const feedback = selected
    ? `${selected.reply}\n${selected.explanation}`
    : correct
      ? question.explanation
      : `再试一次，慢慢表达就好。${question.explanation}`;
  const nextSession: ActivitySession = correct
    ? {
        ...session,
        index: session.index + 1,
        answers: [...session.answers, answer.trim()],
      }
    : { ...session, mistakes: Math.min(100_000, session.mistakes + 1) };
  const advanced = {
    ...progress,
    experience: {
      ...progress.experience,
      sessions: { ...progress.experience.sessions, [activityId]: nextSession },
    },
  };
  const complete = correct && nextSession.index === definition.questions.length;
  if (!complete)
    return {
      progress: advanced,
      correct,
      complete: false,
      awardedXP: 0,
      feedback,
    };
  return {
    ...rewardCompletion(advanced, definition.id, date),
    correct: true,
    complete: true,
    feedback,
  };
}
