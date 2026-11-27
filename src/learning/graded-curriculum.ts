import { learningUnits, type LearningUnit } from "../path";
import {
  curriculumStages,
  type CurriculumStage,
  type CurriculumStageId,
} from "../curriculum/stages";
import { getUnitStatus } from "./learning-path";
import type { Progress } from "./types";

const foundationFocus: Record<string, string[]> = {
  introductions: ["be / am / is：介绍身份", "来自与居住：from / live in"],
  preferences: ["like / enjoy：表达喜好", "简单追问与回应"],
  routine: ["一般现在时：日常习惯", "时间与频率"],
  ordering: ["I'd like：礼貌点单", "需求与选择"],
  shopping: ["价格与数量提问", "this / that：选择商品"],
  directions: ["方位与路线", "祈使句：给出步骤"],
  clarifying: ["请求重复与解释", "确认自己听到的信息"],
  plans: ["计划时间和地点", "邀请、接受与改约"],
  experiences: ["简单过去：讲一次经历", "时间线索与追问"],
  health: ["have / feel：描述不适", "请求帮助"],
  study: ["表达困难和学习需求", "请求举例与解释"],
  work: ["任务与截止时间", "确认安排"],
  opinions: ["I think：表达观点", "because：解释理由"],
  storytelling: ["first / then / finally", "按顺序连贯叙述"],
};

export function getStageForUnit(unit: LearningUnit | string): CurriculumStage {
  const known =
    typeof unit === "string"
      ? learningUnits.find((item) => item.id === unit)
      : unit;
  return (
    curriculumStages.find(
      (stage) =>
        known && known.day >= stage.fromDay && known.day <= stage.toDay,
    ) ?? curriculumStages[0]
  );
}

export function getStageForCourse(courseId: string): CurriculumStage {
  const checkpointStage = curriculumStages.find(
    (stage) => stage.checkpointId === courseId,
  );
  if (checkpointStage) return checkpointStage;
  const unit = learningUnits.find((item) => item.course.id === courseId);
  return unit ? getStageForUnit(unit) : curriculumStages[0];
}

export function getStageStats(progress: Progress, stageId: CurriculumStageId) {
  const stage = curriculumStages.find((item) => item.id === stageId);
  if (!stage) throw new Error("找不到这个学习阶段。");
  const units = learningUnits.filter(
    (unit) => getStageForUnit(unit).id === stageId,
  );
  const statuses = units.map((unit) => getUnitStatus(progress, unit));
  const completedUnits = statuses.filter((status) => status.completed).length;
  const checkpointDone = progress.experience.completedActivities.includes(
    `course:${stage.checkpointId}`,
  );
  return {
    totalUnits: units.length,
    completedUnits,
    completedTasks: statuses.reduce(
      (sum, status) =>
        sum + Number(status.courseDone) + Number(status.scenarioDone),
      0,
    ),
    totalTasks: units.length * 2,
    checkpointDone,
    completed:
      units.length > 0 && completedUnits === units.length && checkpointDone,
  };
}

export interface RecommendedLearningTask {
  kind: "course" | "scenario";
  id: string;
  unitId?: string;
  stageId: CurriculumStageId;
  label: string;
}

export function getRecommendedTask(
  progress: Progress,
): RecommendedLearningTask | undefined {
  for (const stage of curriculumStages) {
    const units = learningUnits.filter(
      (unit) => getStageForUnit(unit).id === stage.id,
    );
    for (const unit of units) {
      const status = getUnitStatus(progress, unit);
      if (!status.courseDone)
        return {
          kind: "course",
          id: unit.course.id,
          unitId: unit.id,
          stageId: stage.id,
          label: `第 ${unit.day} 单元 · ${unit.title} · 词句与听读`,
        };
      if (!status.scenarioDone)
        return {
          kind: "scenario",
          id: unit.scenario.id,
          unitId: unit.id,
          stageId: stage.id,
          label: `第 ${unit.day} 单元 · ${unit.title} · 情景回应`,
        };
    }
    if (
      !progress.experience.completedActivities.includes(
        `course:${stage.checkpointId}`,
      )
    )
      return {
        kind: "course",
        id: stage.checkpointId,
        stageId: stage.id,
        label: `${stage.title} · 换场景自测`,
      };
  }
  return undefined;
}

export function getUnitFocus(unit: LearningUnit): string[] {
  return unit.study?.grammar.length
    ? unit.study.grammar.map((item) => item.title)
    : [...(foundationFocus[unit.id] ?? [unit.goal])];
}
