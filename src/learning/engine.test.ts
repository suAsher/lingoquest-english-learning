import { describe, it, expect } from "vitest";
import { lessons, words } from "./curriculum";
import {
  completeLesson,
  createInitialProgress,
  getDueWords,
  getStreak,
  getTodayStats,
  isCorrect,
  isLessonUnlocked,
  localDate,
  normalizeAnswer,
  reviewWord,
} from "./engine";

const today = new Date(2026, 9, 27, 23, 59);
const tomorrow = new Date(2026, 9, 28, 0, 1);
const first = lessons[0];
const finish = (date = today) =>
  completeLesson(createInitialProgress(), first.id, 4, 4, date);

describe("curriculum", () => {
  it("offers six ordered beginner lessons with valid distinct vocabulary and varied tasks", () => {
    expect(lessons).toHaveLength(6);
    expect(words.length).toBeGreaterThanOrEqual(18);
    expect(new Set(words.map((word) => word.id)).size).toBe(words.length);
    for (const lesson of lessons) {
      expect(lesson.exercises).toHaveLength(4);
      expect(lesson.exercises.some((item) => item.type === "listen")).toBe(
        true,
      );
      expect(lesson.exercises.some((item) => item.type === "build")).toBe(true);
      for (const item of lesson.exercises) {
        expect(
          item.type === "build"
            ? isCorrect(item.options.join(" "), item.answer)
            : item.options.includes(item.answer),
        ).toBe(true);
      }
    }
  });
});

describe("learning engine", () => {
  it("starts with real zero statistics and independent state", () => {
    expect(createInitialProgress()).toMatchObject({
      version: 12,
      name: "旅行者",
      dailyGoal: 30,
      xp: 0,
      completedLessons: [],
      reviews: {},
    });
    expect(createInitialProgress()).not.toBe(createInitialProgress());
    expect(getTodayStats(createInitialProgress(), today)).toEqual({
      xp: 0,
      lessons: 0,
      reviews: 0,
      activities: 0,
    });
    expect(getStreak(createInitialProgress(), today)).toBe(0);
  });
  it("normalizes case, punctuation, curly apostrophes and whitespace without merging words", () => {
    expect(normalizeAnswer("  Hello,   WORLD! ")).toBe("hello world");
    expect(isCorrect("I’m fine.", "I'm fine")).toBe(true);
    expect(isCorrect("Thanks!", "thanks")).toBe(true);
    expect(isCorrect("Goodbye", "Good bye")).toBe(false);
    expect(isCorrect("", "hello")).toBe(false);
  });
  it("uses device local dates and rejects invalid dates", () => {
    expect(localDate(today)).toBe("2026-10-27");
    expect(localDate(tomorrow)).toBe("2026-10-28");
    expect(localDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(() => localDate(new Date("bad"))).toThrow();
  });
  it("unlocks lessons in order and rejects unknown or locked completions", () => {
    const fresh = createInitialProgress();
    expect(isLessonUnlocked(fresh, first.id)).toBe(true);
    expect(isLessonUnlocked(fresh, lessons[1].id)).toBe(false);
    expect(isLessonUnlocked(fresh, "missing")).toBe(false);
    expect(() => completeLesson(fresh, "missing", 4, 4, today)).toThrow();
    expect(() => completeLesson(fresh, lessons[1].id, 4, 4, today)).toThrow();
    expect(isLessonUnlocked(finish(), lessons[1].id)).toBe(true);
  });
  it("awards completed lessons once per local day without mutating inputs", () => {
    const fresh = createInitialProgress();
    const before = structuredClone(fresh);
    const completed = completeLesson(fresh, first.id, 2, 4, today);
    expect(fresh).toEqual(before);
    expect(completed.xp).toBe(30);
    expect(completed.completedLessons).toEqual([first.id]);
    expect(getTodayStats(completed, today)).toEqual({
      xp: 30,
      lessons: 1,
      reviews: 0,
      activities: 0,
    });
    expect(completeLesson(completed, first.id, 4, 4, today)).toEqual(completed);
    const nextDay = completeLesson(completed, first.id, 4, 4, tomorrow);
    expect(nextDay.xp).toBe(60);
    expect(nextDay.completedLessons).toEqual([first.id]);
    expect(getTodayStats(nextDay, tomorrow).lessons).toBe(1);
  });
  it.each([
    [5, 4],
    [-1, 4],
    [2.5, 4],
    [4, 3],
    [NaN, 4],
    [4, Infinity],
  ])("rejects invalid scores %s/%s", (correct, total) => {
    expect(() =>
      completeLesson(createInitialProgress(), first.id, correct, total, today),
    ).toThrow();
  });
  it("adds words due immediately and replay never resets review schedules", () => {
    const completed = finish();
    expect(getDueWords(completed, today).map((word) => word.id)).toEqual(
      first.words.map((word) => word.id),
    );
    const reviewed = reviewWord(completed, first.words[0].id, true, today);
    const replayed = completeLesson(reviewed, first.id, 4, 4, tomorrow);
    expect(replayed.reviews[first.words[0].id]).toEqual(
      reviewed.reviews[first.words[0].id],
    );
  });
  it("spaced repetition grows 1/3/7/14/30 days and caps interval", () => {
    let state = finish();
    let date = new Date(2026, 9, 27);
    for (const interval of [1, 3, 7, 14, 30, 30]) {
      state = reviewWord(state, first.words[0].id, true, date);
      expect(state.reviews[first.words[0].id].interval).toBe(interval);
      date = new Date(`${state.reviews[first.words[0].id].due}T12:00:00`);
    }
  });
  it("does not double reward or reschedule a word on one day", () => {
    const completed = finish();
    const reviewed = reviewWord(completed, first.words[0].id, true, today);
    expect(reviewed.xp).toBe(35);
    expect(getTodayStats(reviewed, today).reviews).toBe(1);
    expect(reviewWord(reviewed, first.words[0].id, false, today)).toEqual(
      reviewed,
    );
    expect(completed.reviews[first.words[0].id].streak).toBe(0);
    expect(getDueWords(reviewed, today)).toHaveLength(first.words.length - 1);
    expect(getDueWords(reviewed, tomorrow)).toHaveLength(first.words.length);
  });
  it("forgotten word resets memory and schedules tomorrow", () => {
    const state = reviewWord(finish(), first.words[0].id, true, today);
    const forgotten = reviewWord(state, first.words[0].id, false, tomorrow);
    expect(forgotten.reviews[first.words[0].id]).toMatchObject({
      interval: 1,
      streak: 0,
      due: "2026-10-29",
    });
  });
  it("rejects unlearned and unknown words", () => {
    expect(() =>
      reviewWord(createInitialProgress(), first.words[0].id, true, today),
    ).toThrow();
    expect(() => reviewWord(finish(), "missing", true, today)).toThrow();
  });
  it("counts consecutive active days and allows yesterday as the current streak", () => {
    const state = completeLesson(finish(), first.id, 4, 4, tomorrow);
    expect(getStreak(state, tomorrow)).toBe(2);
    expect(getStreak(state, new Date(2026, 9, 29))).toBe(2);
    expect(getStreak(state, new Date(2026, 9, 30))).toBe(0);
    expect(getStreak(finish(), today)).toBe(1);
  });
});
