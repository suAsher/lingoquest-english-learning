import { describe, expect, it } from "vitest";
import {
  clips,
  experiencePhrases,
  microCourses,
  scenarios,
} from "../experience/content";
import {
  createInitialProgress,
  getDueWords,
  getTodayStats,
  reviewWord,
} from "./engine";
import {
  collectPhrase,
  restartActivity,
  setCourseSlide,
  setLastClip,
  submitActivityAnswer,
} from "./experience";
import { parseProgress } from "./storage";
import { completeLesson } from "./engine";
import { lessons } from "./curriculum";
import { allWords } from "./catalog";
import { getActivityDefinition, getActivityIds } from "./activity-catalog";
import { allClips, allMicroCourses, allScenarios } from "./content-registry";

const today = new Date(2026, 9, 27);
const tomorrow = new Date(2026, 9, 28);

describe("everyday learning activities", () => {
  it("collects a phrase for spaced review without awarding viewing XP", () => {
    const fresh = createInitialProgress();
    const phrase = experiencePhrases[0];
    const collected = collectPhrase(fresh, phrase.id, today);
    expect(fresh.experience.savedPhraseIds).toEqual([]);
    expect(collected.xp).toBe(0);
    expect(getDueWords(collected, today).map((word) => word.id)).toContain(
      phrase.id,
    );
    expect(collectPhrase(collected, phrase.id, today)).toEqual(collected);
    const reviewed = reviewWord(collected, phrase.id, true, today);
    expect(reviewed.xp).toBe(5);
  });
  it("remembers a feed cursor and reading slide without awarding XP", () => {
    const state = setCourseSlide(
      setLastClip(createInitialProgress(), clips[0].id),
      microCourses[0].id,
      1,
    );
    expect(state.experience.lastClipId).toBe(clips[0].id);
    expect(
      state.experience.sessions[`course:${microCourses[0].id}`].slide,
    ).toBe(1);
    expect(state.xp).toBe(0);
    expect(() => setLastClip(state, "unknown")).toThrow();
    expect(() => setCourseSlide(state, microCourses[0].id, 99)).toThrow();
  });
  it("requires the right clip answer and credits it once per local day", () => {
    const clip = clips[0],
      id = `clip:${clip.id}`;
    const fresh = createInitialProgress();
    const wrong = submitActivityAnswer(
      fresh,
      id,
      clip.challenge.options.find(
        (answer) => answer !== clip.challenge.answer,
      )!,
      today,
    );
    expect(wrong.correct).toBe(false);
    expect(wrong.complete).toBe(false);
    expect(wrong.progress.xp).toBe(0);
    expect(wrong.progress.experience.sessions[id].index).toBe(0);
    const right = submitActivityAnswer(
      wrong.progress,
      id,
      clip.challenge.answer,
      today,
    );
    expect(right).toMatchObject({
      correct: true,
      complete: true,
      awardedXP: 10,
    });
    expect(getTodayStats(right.progress, today).activities).toBe(1);
    expect(right.progress.reviews[clip.phraseId]).toBeTruthy();
    const duplicate = submitActivityAnswer(
      right.progress,
      id,
      clip.challenge.answer,
      today,
    );
    expect(duplicate.awardedXP).toBe(0);
    const replay = submitActivityAnswer(
      restartActivity(right.progress, id),
      id,
      clip.challenge.answer,
      today,
    );
    expect(replay.progress.xp).toBe(10);
    const nextDay = submitActivityAnswer(
      restartActivity(replay.progress, id),
      id,
      clip.challenge.answer,
      tomorrow,
    );
    expect(nextDay.progress.xp).toBe(20);
    expect(parseProgress(JSON.stringify(nextDay.progress))).toEqual(
      nextDay.progress,
    );
  });
  it("persists each scenario turn and only rewards its completed ending", () => {
    const scenario = scenarios[0],
      id = `scenario:${scenario.id}`;
    let state = createInitialProgress();
    for (const [index, step] of scenario.steps.entries()) {
      const accepted =
        step.acceptedAnswers?.[0] ??
        step.options.find((option) => option.correct)!.text;
      const result = submitActivityAnswer(state, id, accepted, today);
      state = parseProgress(JSON.stringify(result.progress));
      expect(state.experience.sessions[id].index).toBe(index + 1);
      expect(result.complete).toBe(index === scenario.steps.length - 1);
      expect(state.xp).toBe(result.complete ? 20 : 0);
    }
    expect(state.experience.completedActivities).toContain(id);
    scenario.phraseIds.forEach((phraseId) =>
      expect(state.reviews[phraseId]).toBeTruthy(),
    );
    expect(() =>
      submitActivityAnswer(state, "scenario:unknown", "anything", today),
    ).toThrow();
  });
  it("completes course checks and includes new rewards in its validated history", () => {
    const course = microCourses[0],
      id = `course:${course.id}`;
    let state = setCourseSlide(
      createInitialProgress(),
      course.id,
      course.slides.length,
    );
    for (const question of course.checks)
      state = submitActivityAnswer(state, id, question.answer, today).progress;
    expect(state.xp).toBe(15);
    expect(getTodayStats(state, today)).toEqual({
      xp: 15,
      lessons: 0,
      reviews: 0,
      activities: 1,
    });
    expect(parseProgress(JSON.stringify(state))).toEqual(state);
    expect(() => collectPhrase(state, "bad", today)).toThrow();
  });

  it("shows the selected character response and resumes after a wrong scenario answer", () => {
    const scenario = scenarios[0],
      step = scenario.steps[0],
      id = `scenario:${scenario.id}`;
    const option = step.options.find((item) => !item.correct)!;
    const result = submitActivityAnswer(
      createInitialProgress(),
      id,
      option.text,
      today,
    );
    expect(result.feedback).toContain(option.reply);
    expect(result.feedback).toContain(option.explanation);
    expect(result.progress.experience.sessions[id]).toMatchObject({
      index: 0,
      mistakes: 1,
      answers: [],
    });
    expect(parseProgress(JSON.stringify(result.progress))).toEqual(
      result.progress,
    );
  });

  it("does not reset an existing spaced review schedule when a clip collects the phrase again", () => {
    const clip = clips[0],
      id = `clip:${clip.id}`;
    const completed = submitActivityAnswer(
      createInitialProgress(),
      id,
      clip.challenge.answer,
      today,
    ).progress;
    const reviewed = reviewWord(completed, clip.phraseId, true, today);
    const nextDay = submitActivityAnswer(
      restartActivity(reviewed, id),
      id,
      clip.challenge.answer,
      tomorrow,
    ).progress;
    expect(nextDay.reviews[clip.phraseId]).toEqual(
      reviewed.reviews[clip.phraseId],
    );
    expect(parseProgress(JSON.stringify(nextDay))).toEqual(nextDay);
  });

  it("rejects unknown activities, empty or oversized answers and invalid reading positions", () => {
    const state = createInitialProgress(),
      id = `clip:${clips[0].id}`;
    for (const answer of ["", " ", "x".repeat(501)])
      expect(() => submitActivityAnswer(state, id, answer, today)).toThrow();
    for (const invalid of [
      "unknown:coffee",
      "clip:coffee:extra",
      "course:",
      "scenario:unknown",
    ]) {
      expect(() => restartActivity(state, invalid)).toThrow();
      expect(() =>
        submitActivityAnswer(state, invalid, "Hello", today),
      ).toThrow();
    }
    for (const index of [-1, 0.5, Infinity, NaN])
      expect(() => setCourseSlide(state, microCourses[0].id, index)).toThrow();
    expect(() => setCourseSlide(state, "unknown", 0)).toThrow();
    const remembered = setLastClip(state, clips[0].id);
    expect(setLastClip(remembered, clips[0].id)).toBe(remembered);
  });

  it("does not mutate the original state while advancing, collecting or restarting", () => {
    const fresh = createInitialProgress(),
      before = structuredClone(fresh),
      clip = clips[0];
    const result = submitActivityAnswer(
      fresh,
      `clip:${clip.id}`,
      clip.challenge.answer,
      today,
    );
    restartActivity(result.progress, `clip:${clip.id}`);
    expect(fresh).toEqual(before);
    expect(result.progress.experience.sessions[`clip:${clip.id}`].index).toBe(
      1,
    );
  });

  it("rejects forged activity history, review cards and resumable answers", () => {
    const clip = clips[0],
      id = `clip:${clip.id}`;
    const completed = submitActivityAnswer(
      createInitialProgress(),
      id,
      clip.challenge.answer,
      today,
    ).progress;
    const variants = [
      { ...completed, xp: 11 },
      { ...completed, reviews: {} },
      {
        ...completed,
        experience: { ...completed.experience, savedPhraseIds: [] },
      },
      {
        ...completed,
        experience: { ...completed.experience, completedActivities: [] },
      },
      {
        ...completed,
        experience: { ...completed.experience, activityLog: {} },
      },
      {
        ...completed,
        experience: { ...completed.experience, lastClipId: "missing" },
      },
      {
        ...completed,
        experience: {
          ...completed.experience,
          sessions: { [id]: { index: 1, answers: ["wrong"], mistakes: 0 } },
        },
      },
      {
        ...completed,
        experience: {
          ...completed.experience,
          sessions: { [id]: { index: 9, answers: [], mistakes: 0 } },
        },
      },
      {
        ...completed,
        experience: {
          ...completed.experience,
          sessions: {
            [id]: { index: 1, answers: [clip.challenge.answer], mistakes: -1 },
          },
        },
      },
      {
        ...completed,
        experience: {
          ...completed.experience,
          sessions: {
            [id]: {
              index: 1,
              answers: [clip.challenge.answer],
              mistakes: 0,
              slide: 1,
            },
          },
        },
      },
      {
        ...completed,
        experience: { ...completed.experience, activityLog: { bad: [id] } },
      },
      {
        ...completed,
        experience: {
          ...completed.experience,
          activityLog: { "2026-10-27": [id, id] },
        },
      },
      {
        ...completed,
        history: {
          "2026-10-27": { xp: 10, lessons: 0, reviews: 0, activities: 2 },
        },
      },
      {
        ...createInitialProgress(),
        experience: {
          ...createInitialProgress().experience,
          sessions: {
            "course:polite": { index: 0, answers: [], mistakes: 0, slide: 999 },
          },
        },
      },
    ];
    for (const variant of variants)
      expect(() => parseProgress(JSON.stringify(variant))).toThrow();
  });

  it("validates the full daily reward ceiling across all learning modes and vocabulary", () => {
    let state = createInitialProgress();
    for (const lesson of lessons)
      state = completeLesson(state, lesson.id, 4, 4, today);
    for (const id of getActivityIds()) {
      const definition = getActivityDefinition(id)!;
      for (const question of definition.questions)
        state = submitActivityAnswer(
          state,
          id,
          question.answers[0],
          today,
        ).progress;
    }
    // Camp expressions join memory only after the learner explicitly collects them.
    for (const word of allWords)
      if (!state.reviews[word.id]) state = collectPhrase(state, word.id, today);
    expect(getDueWords(state, today)).toHaveLength(allWords.length);
    for (const word of allWords)
      state = reviewWord(state, word.id, true, today);
    expect(state.xp).toBe(
      lessons.length * 30 +
        allClips.length * 10 +
        allScenarios.length * 20 +
        allMicroCourses.length * 15 +
        allWords.length * 5,
    );
    expect(parseProgress(JSON.stringify(state))).toEqual(state);
  });
});
