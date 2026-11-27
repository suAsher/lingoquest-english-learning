import { lessons } from "./curriculum";
import { allWords } from "./catalog";
import type { DailyStats, Progress, ReviewCard, Word } from "./types";
import { createInitialGames } from "../games/defaults";
import { hasLearningOn } from "./learning-days";
import { createInitialDefense } from "../defense/defaults";
import { createInitialAdventure } from "../adventure/defaults";
import { createCoachState } from "../coach/engine";
import { createConversationState } from "../conversation/engine";
import { createPracticeState } from "../practice/engine";
import { createHarborState } from "../harbor/engine";

const REVIEW_INTERVALS = [1, 3, 7, 14, 30];
export const LESSON_XP = 30;
export const REVIEW_XP = 5;

export function createInitialProgress(): Progress {
  return {
    version: 12,
    name: "旅行者",
    dailyGoal: 30,
    xp: 0,
    completedLessons: [],
    history: {},
    reviews: {},
    completions: {},
    reviewLog: {},
    experience: {
      savedPhraseIds: [],
      completedActivities: [],
      activityLog: {},
      sessions: {},
      lastClipId: null,
      watchedClipIds: [],
    },
    games: createInitialGames(),
    defense: createInitialDefense(),
    adventure: createInitialAdventure(),
    coach: createCoachState(),
    conversation: createConversationState(),
    practice: createPracticeState(),
    harbor: createHarborState(),
  };
}

export function localDate(date = new Date()): string {
  if (!Number.isFinite(date.getTime())) throw new Error("日期无效。");
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shiftDate(day: string, offset: number): string {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return localDate(date);
}

export function normalizeAnswer(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[.,!?;:，。！？；：]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isCorrect(value: string, answer: string): boolean {
  return (
    normalizeAnswer(value).length > 0 &&
    normalizeAnswer(value) === normalizeAnswer(answer)
  );
}

export function isLessonUnlocked(
  progress: Progress,
  lessonId: string,
): boolean {
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  return (
    index === 0 ||
    (index > 0 && progress.completedLessons.includes(lessons[index - 1].id))
  );
}

export function getTodayStats(
  progress: Progress,
  date = new Date(),
): DailyStats {
  return (
    progress.history[localDate(date)] ?? {
      xp: 0,
      lessons: 0,
      reviews: 0,
      activities: 0,
    }
  );
}

export function completeLesson(
  progress: Progress,
  lessonId: string,
  correct: number,
  total: number,
  date = new Date(),
): Progress {
  const lesson = lessons.find((item) => item.id === lessonId);
  if (!lesson || !isLessonUnlocked(progress, lessonId))
    throw new Error("请先完成前面的课程。");
  if (
    !Number.isInteger(correct) ||
    !Number.isInteger(total) ||
    total !== lesson.exercises.length ||
    correct < 0 ||
    correct > total
  ) {
    throw new Error("课程结果无效，请重新完成课程。");
  }
  const day = localDate(date);
  if (progress.completions[day]?.includes(lessonId)) return progress;
  const stats = getTodayStats(progress, date);
  const additions = lesson.words
    .filter((word) => !progress.reviews[word.id])
    .map(
      (word) =>
        [
          word.id,
          { wordId: word.id, due: day, interval: 0, streak: 0 },
        ] as const,
    );
  return {
    ...progress,
    xp: progress.xp + LESSON_XP,
    completedLessons: progress.completedLessons.includes(lessonId)
      ? [...progress.completedLessons]
      : [...progress.completedLessons, lessonId],
    completions: {
      ...progress.completions,
      [day]: [...(progress.completions[day] ?? []), lessonId],
    },
    history: {
      ...progress.history,
      [day]: { ...stats, xp: stats.xp + LESSON_XP, lessons: stats.lessons + 1 },
    },
    reviews: { ...progress.reviews, ...Object.fromEntries(additions) },
  };
}

export function reviewWord(
  progress: Progress,
  wordId: string,
  remembered: boolean,
  date = new Date(),
): Progress {
  const card = progress.reviews[wordId];
  if (!card || !allWords.some((word) => word.id === wordId))
    throw new Error("请先在课程中学习这个词。");
  const day = localDate(date);
  if (progress.reviewLog[day]?.includes(wordId)) return progress;
  const streak = remembered ? card.streak + 1 : 0;
  const interval = remembered
    ? REVIEW_INTERVALS[Math.min(streak - 1, REVIEW_INTERVALS.length - 1)]
    : 1;
  const updated: ReviewCard = {
    wordId,
    due: shiftDate(day, interval),
    interval,
    streak,
  };
  const stats = getTodayStats(progress, date);
  return {
    ...progress,
    xp: progress.xp + REVIEW_XP,
    reviews: { ...progress.reviews, [wordId]: updated },
    reviewLog: {
      ...progress.reviewLog,
      [day]: [...(progress.reviewLog[day] ?? []), wordId],
    },
    history: {
      ...progress.history,
      [day]: { ...stats, xp: stats.xp + REVIEW_XP, reviews: stats.reviews + 1 },
    },
  };
}

export function getDueWords(progress: Progress, date = new Date()): Word[] {
  const day = localDate(date);
  return allWords.filter(
    (word) => progress.reviews[word.id] && progress.reviews[word.id].due <= day,
  );
}

export function getStreak(progress: Progress, date = new Date()): number {
  let day = localDate(date);
  if (!hasLearningOn(progress, day)) day = shiftDate(day, -1);
  let streak = 0;
  while (hasLearningOn(progress, day)) {
    streak += 1;
    day = shiftDate(day, -1);
  }
  return streak;
}
