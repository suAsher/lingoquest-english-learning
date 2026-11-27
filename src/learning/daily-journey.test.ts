import { describe, expect, it } from "vitest";
import { createInitialProgress } from "./engine";
import { setCourseSlide, submitActivityAnswer } from "./experience";
import { learningUnits } from "../path";
import { getActivityDefinition } from "./activity-catalog";
import { stageCheckpoints } from "../curriculum/checkpoints";
import {
  ensureDailyPlan,
  setDailyMinutes,
  recordDailyLearning,
  confirmDailySpeaking,
  getDailyJourney,
  getRecommendedGameMode,
} from "./daily-journey";
const today = new Date(2026, 9, 28, 12),
  tomorrow = new Date(2026, 9, 29, 12);
describe("an honest daily learning route", () => {
  it("freezes today's unit and learning task until a different date", () => {
    const start = ensureDailyPlan(createInitialProgress(), today);
    expect(start.games.dailyPlan?.unitId).toBe(learningUnits[0].id);
    const task = start.games.dailyPlan!.task;
    const advanced = setCourseSlide(start, task.id, 1);
    const same = ensureDailyPlan(advanced, today);
    expect(same.games.dailyPlan).toEqual(start.games.dailyPlan);
    const next = ensureDailyPlan(same, tomorrow);
    expect(next.games.dailyPlan?.day).toBe("2026-10-29");
    expect(start.games.dailyPlan?.day).toBe("2026-10-28");
  });
  it("offers 3/10/15 minute task sets, not invented elapsed time or XP", () => {
    const start = ensureDailyPlan(createInitialProgress(), today);
    expect(getDailyJourney(start, today).tasks).toHaveLength(4);
    expect(
      getDailyJourney(setDailyMinutes(start, 10), today).tasks,
    ).toHaveLength(3);
    const quick = getDailyJourney(setDailyMinutes(start, 3), today);
    expect(quick.tasks).toHaveLength(1);
    expect(quick.tasks[0].action).toBe("defense");
    expect(start.xp).toBe(0);
    expect(start.history).toEqual({});
    expect(() => setDailyMinutes(start, 12 as 3)).toThrow();
  });
  it("only marks the frozen task after actual matching lesson progress", () => {
    const start = ensureDailyPlan(createInitialProgress(), today);
    const task = start.games.dailyPlan!.task;
    expect(
      recordDailyLearning(start, task, today).games.dailyPlan?.learningDone,
    ).toBe(false);
    const advanced = setCourseSlide(start, task.id, 1);
    expect(
      recordDailyLearning(
        advanced,
        { kind: "course", id: learningUnits[1].course.id },
        today,
      ).games.dailyPlan?.learningDone,
    ).toBe(false);
    const marked = recordDailyLearning(advanced, task, today);
    expect(marked.games.dailyPlan?.learningDone).toBe(true);
    expect(marked.xp).toBe(0);
    expect(
      recordDailyLearning(advanced, task, tomorrow).games.dailyPlan
        ?.learningDone,
    ).toBe(false);
  });
  it("records speaking only as a user's repeat-safe self-check", () => {
    const start = ensureDailyPlan(createInitialProgress(), today);
    const spoken = confirmDailySpeaking(start, today);
    expect(spoken.games.spokenDays).toEqual(["2026-10-28"]);
    expect(confirmDailySpeaking(spoken, today)).toEqual(spoken);
    expect(spoken.xp).toBe(0);
    expect(spoken.history).toEqual({});
    expect(
      getDailyJourney(spoken, today).tasks.find((t) => t.action === "speak")
        ?.done,
    ).toBe(true);
    expect(
      getDailyJourney(spoken, tomorrow).tasks.find((t) => t.action === "speak")
        ?.done,
    ).toBe(false);
  });
  it("recognizes today's real learning and does not count yesterday's completion", () => {
    const unit = learningUnits[0];
    let learned = createInitialProgress();
    for (const check of unit.course.checks)
      learned = submitActivityAnswer(
        learned,
        `course:${unit.course.id}`,
        check.answer,
        today,
      ).progress;
    expect(ensureDailyPlan(learned, today).games.dailyPlan?.learningDone).toBe(
      true,
    );
    expect(ensureDailyPlan(learned, today).games.dailyPlan?.task).toEqual({
      kind: "course",
      id: unit.course.id,
    });
    expect(
      ensureDailyPlan(learned, tomorrow).games.dailyPlan?.learningDone,
    ).toBe(false);
  });
  it("rotates light practice without pretending it is a life conversation", () => {
    const start = ensureDailyPlan(createInitialProgress(), today);
    const first = getRecommendedGameMode(start, today);
    const played = {
      ...start,
      games: { ...start.games, log: { "2026-10-28": [first] } },
    };
    expect(getRecommendedGameMode(played, today)).not.toBe(first);
    expect(
      getDailyJourney(played, today)
        .tasks.filter((t) => t.action === "defense" || t.action === "encounter")
        .map((t) => t.done),
    ).toEqual([true, false]);
  });
  it("uses actual expedition waves and completed dialogue evidence in the daily route", () => {
    const start = ensureDailyPlan(createInitialProgress(), today);
    const progressed = {
      ...start,
      adventure: {
        ...start.adventure,
        daily: { "2026-10-28": { waves: ["1:1"], missions: ["enc-1"] } },
      },
    };
    const route = getDailyJourney(progressed, today);
    expect(route.tasks.map((task) => task.id)).toEqual([
      "game-one",
      "encounter",
      "learn",
      "speak",
    ]);
    expect(route.tasks.map((task) => task.done)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(
      getDailyJourney(setDailyMinutes(progressed, 10), today).tasks.map(
        (task) => task.id,
      ),
    ).toEqual(["game-one", "encounter", "speak"]);
    expect(
      getDailyJourney(progressed, tomorrow).tasks.every((task) => !task.done),
    ).toBe(true);
    expect(progressed.xp).toBe(0);
    expect(progressed.history).toEqual({});
  });
  it("points a completed stage to its checkpoint without moving it into the next unit", () => {
    let progress = createInitialProgress();
    for (const unit of learningUnits.filter((unit) => unit.day <= 14)) {
      progress = completeActivity(progress, `course:${unit.course.id}`, today);
      progress = completeActivity(
        progress,
        `scenario:${unit.scenario.id}`,
        today,
      );
    }
    const next = ensureDailyPlan(progress, tomorrow);
    expect(next.games.dailyPlan?.task).toEqual({
      kind: "course",
      id: "checkpoint-foundation",
    });
    expect(next.games.dailyPlan?.unitId).toBe(learningUnits[13].id);
    expect(next.games.dailyPlan?.learningDone).toBe(false);
  });
  it("can recommend revisiting content after the full curriculum is completed", () => {
    let progress = createInitialProgress();
    for (const unit of learningUnits) {
      progress = completeActivity(progress, `course:${unit.course.id}`, today);
      progress = completeActivity(
        progress,
        `scenario:${unit.scenario.id}`,
        today,
      );
    }
    for (const course of stageCheckpoints)
      progress = completeActivity(progress, `course:${course.id}`, today);
    const next = ensureDailyPlan(progress, tomorrow);
    expect(next.games.dailyPlan?.unitId).toBe(learningUnits.at(-1)!.id);
    expect(next.games.dailyPlan?.task).toEqual({
      kind: "scenario",
      id: learningUnits.at(-1)!.scenario.id,
    });
    expect(next.games.dailyPlan?.learningDone).toBe(false);
  });
  it("keeps the latest completed discovery task and marks a real scenario step", () => {
    const prior = completeActivity(
      createInitialProgress(),
      "course:polite",
      today,
    );
    const existing = ensureDailyPlan(prior, today);
    expect(existing.games.dailyPlan?.learningDone).toBe(true);
    expect(existing.games.dailyPlan?.unitId).toBe(learningUnits[0].id);
    const unit = learningUnits[0];
    let progressed = completeActivity(
      createInitialProgress(),
      `course:${unit.course.id}`,
      today,
    );
    progressed = ensureDailyPlan(progressed, tomorrow);
    const task = progressed.games.dailyPlan!.task;
    const answered = submitActivityAnswer(
      progressed,
      `scenario:${task.id}`,
      getActivityDefinition(`scenario:${task.id}`)!.questions[0].answers[0],
      tomorrow,
    ).progress;
    const marked = recordDailyLearning(answered, task, tomorrow);
    expect(marked.games.dailyPlan?.learningDone).toBe(true);
    expect(recordDailyLearning(marked, task, tomorrow)).toBe(marked);
  });
  it("does not mutate previews, retain fake minutes or grant XP for route choices", () => {
    const initial = createInitialProgress();
    Object.freeze(initial.games);
    Object.freeze(initial);
    const preview = getDailyJourney(initial, today);
    expect(initial.games.dailyPlan).toBeNull();
    expect(preview.plan.day).toBe("2026-10-28");
    expect(setDailyMinutes(initial, 15)).toBe(initial);
    expect(preview.complete).toBe(false);
    const full = {
      ...initial,
      games: {
        ...initial.games,
        log: {
          "2026-10-28": ["match", "build", "listen"] as (
            | "match"
            | "build"
            | "listen"
          )[],
        },
      },
    };
    expect(["match", "build", "listen"]).toContain(
      getRecommendedGameMode(full, today),
    );
    expect(() => ensureDailyPlan(initial, new Date("invalid"))).toThrow();
  });
});

function completeActivity(
  progress: ReturnType<typeof createInitialProgress>,
  id: string,
  date: Date,
) {
  let next = progress;
  for (const question of getActivityDefinition(id)!.questions)
    next = submitActivityAnswer(next, id, question.answers[0], date).progress;
  return next;
}
