import { practicePhrases } from "../practice/content";
import { describe, expect, it } from "vitest";
import { learningUnits } from "../path";
import { curriculumStages } from "../curriculum/stages";
import { stageCheckpoints } from "../curriculum/checkpoints";
import { allMicroCourses } from "./content-registry";
import { allWords } from "./catalog";
import { createInitialProgress } from "./engine";
import { getActivityDefinition } from "./activity-catalog";
import { restartActivity, submitActivityAnswer } from "./experience";
import { parseProgress } from "./storage";
import {
  getRecommendedTask,
  getStageForCourse,
  getStageForUnit,
  getStageStats,
  getUnitFocus,
} from "./graded-curriculum";

const date = new Date(2026, 9, 28);
function finish(
  progress: ReturnType<typeof createInitialProgress>,
  id: string,
) {
  const definition = getActivityDefinition(id)!;
  for (const question of definition.questions)
    progress = submitActivityAnswer(
      progress,
      id,
      question.answers[0],
      date,
    ).progress;
  return progress;
}
function finishUnits(
  progress: ReturnType<typeof createInitialProgress>,
  stageId: "foundation" | "sentences" | "connected",
) {
  for (const unit of learningUnits.filter(
    (unit) => getStageForUnit(unit).id === stageId,
  )) {
    progress = finish(progress, `course:${unit.course.id}`);
    progress = finish(progress, `scenario:${unit.scenario.id}`);
  }
  return progress;
}

describe("graded curriculum and new-context stage checks", () => {
  it("registers 26 real units,240 cards including camp expressions and three independent stage checks", () => {
    expect(learningUnits).toHaveLength(26);
    expect(learningUnits.map((unit) => unit.day)).toEqual(
      Array.from({ length: 26 }, (_, i) => i + 1),
    );
    expect(new Set(learningUnits.map((unit) => unit.id)).size).toBe(26);
    expect(allWords).toHaveLength(240 + practicePhrases.length);
    expect(curriculumStages.map((stage) => stage.id)).toEqual([
      "foundation",
      "sentences",
      "connected",
    ]);
    expect(stageCheckpoints).toHaveLength(3);
    const ids = stageCheckpoints.flatMap((course) =>
      course.checks.map((check) => check.id),
    );
    expect(new Set(ids).size).toBe(18);
    for (const stage of curriculumStages) {
      const checkpoint = stageCheckpoints.find(
        (course) => course.id === stage.checkpointId,
      )!;
      expect(checkpoint.checks).toHaveLength(6);
      expect(allMicroCourses).toContain(checkpoint);
      expect(
        getActivityDefinition(`course:${checkpoint.id}`)?.questions,
      ).toHaveLength(6);
      expect(checkpoint.phraseIds).toEqual([]);
    }
  });
  it("maps units and linked clips/courses to genuine ordered content stages", () => {
    expect(getStageForUnit(learningUnits[0]).id).toBe("foundation");
    expect(getStageForUnit("present-actions").id).toBe("sentences");
    expect(getStageForUnit("connected-opinions").id).toBe("connected");
    expect(getStageForUnit("legacy-warmup").id).toBe("foundation");
    expect(getStageForCourse("path-life-experiences").id).toBe("connected");
    expect(getStageForCourse("checkpoint-sentences").id).toBe("sentences");
    expect(getStageForCourse("polite-requests").id).toBe("foundation");
    expect(getUnitFocus(learningUnits[0]).join(" ")).toMatch(/be|am|介绍/);
    for (const unit of learningUnits)
      expect(getUnitFocus(unit).length).toBeGreaterThan(0);
    expect(
      getUnitFocus({
        ...learningUnits[0],
        id: "custom-unit",
        goal: "一个明确的交流目标",
      }),
    ).toEqual(["一个明确的交流目标"]);
    expect(() =>
      getStageStats(createInitialProgress(), "unknown" as never),
    ).toThrow("找不到这个学习阶段");
  });
  it("recommends course then scenario from actual receipts without inventing completion", () => {
    const initial = createInitialProgress(),
      first = learningUnits[0];
    expect(getRecommendedTask(initial)).toEqual({
      kind: "course",
      id: first.course.id,
      unitId: first.id,
      stageId: "foundation",
      label: expect.any(String),
    });
    const studied = finish(initial, `course:${first.course.id}`);
    expect(getRecommendedTask(studied)).toEqual({
      kind: "scenario",
      id: first.scenario.id,
      unitId: first.id,
      stageId: "foundation",
      label: expect.any(String),
    });
    expect(getStageStats(initial, "foundation")).toEqual({
      totalUnits: 14,
      completedUnits: 0,
      completedTasks: 0,
      totalTasks: 28,
      checkpointDone: false,
      completed: false,
    });
    expect(getStageStats(studied, "foundation").completedTasks).toBe(1);
  });
  it("recommends an unseen-context self-check before moving into the next stage", () => {
    let progress = finishUnits(createInitialProgress(), "foundation");
    const checkpoint = curriculumStages[0].checkpointId;
    expect(getRecommendedTask(progress)).toEqual({
      kind: "course",
      id: checkpoint,
      stageId: "foundation",
      label: expect.any(String),
    });
    expect(getStageStats(progress, "foundation")).toEqual({
      totalUnits: 14,
      completedUnits: 14,
      completedTasks: 28,
      totalTasks: 28,
      checkpointDone: false,
      completed: false,
    });
    progress = finish(progress, `course:${checkpoint}`);
    expect(getStageStats(progress, "foundation").completed).toBe(true);
    expect(getRecommendedTask(progress)?.unitId).toBe("present-actions");
    progress = finishUnits(progress, "sentences");
    expect(getRecommendedTask(progress)?.id).toBe("checkpoint-sentences");
  });
  it("allows checkpoint practice at any point but does not pretend other units were learned", () => {
    const initial = createInitialProgress();
    const attempted = submitActivityAnswer(
      initial,
      "course:checkpoint-sentences",
      "incorrect",
      date,
    );
    expect(attempted.correct).toBe(false);
    expect(attempted.progress.xp).toBe(0);
    let checked = finish(initial, "course:checkpoint-sentences");
    expect(checked.xp).toBe(15);
    expect(getStageStats(checked, "sentences")).toEqual({
      totalUnits: 6,
      completedUnits: 0,
      completedTasks: 0,
      totalTasks: 12,
      checkpointDone: true,
      completed: false,
    });
    checked = finish(
      restartActivity(checked, "course:checkpoint-sentences"),
      "course:checkpoint-sentences",
    );
    expect(checked.xp).toBe(15);
    expect(checked.reviews).toEqual({});
    expect(parseProgress(JSON.stringify(checked))).toEqual(checked);
  });
  it("finishes the recommendation sequence only after every unit and all three checks", () => {
    let progress = createInitialProgress();
    for (const stage of curriculumStages) {
      progress = finishUnits(progress, stage.id);
      progress = finish(progress, `course:${stage.checkpointId}`);
      expect(getStageStats(progress, stage.id).completed).toBe(true);
    }
    expect(getRecommendedTask(progress)).toBeUndefined();
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
  });
});
