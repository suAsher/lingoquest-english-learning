import { weekOneUnits } from "./week-one";
import { weekTwoUnits } from "./week-two";
import { stageTwoUnits } from "./stage-two";
import { stageThreeUnits } from "./stage-three";

export type { LearningUnit, UnitStudy } from "./types";
export const learningUnits = [
  ...weekOneUnits,
  ...weekTwoUnits,
  ...stageTwoUnits,
  ...stageThreeUnits,
];
export const pathCourses = learningUnits.map((unit) => unit.course);
export const pathScenarios = learningUnits.map((unit) => unit.scenario);
export const pathPhrases = learningUnits.flatMap((unit) => unit.words);
