import {
  clips,
  experiencePhrases,
  microCourses,
  scenarios,
} from "../experience/content";
import { expandedClips } from "../feed/expanded-clips";
import { pathCourses, pathPhrases, pathScenarios } from "../path";
import { stageCheckpoints } from "../curriculum/checkpoints";
import { adventurePhrases } from "../adventure/content";
import { practicePhrases } from "../practice/content";

/** Append-only content registration keeps the original discovery collections stable. */
export const allMicroCourses = [
  ...microCourses,
  ...pathCourses,
  ...stageCheckpoints,
];
export const allScenarios = [...scenarios, ...pathScenarios];
export const allExperiencePhrases = [
  ...experiencePhrases,
  ...pathPhrases,
  ...adventurePhrases,
  ...practicePhrases,
];

export const allClips = [...clips, ...expandedClips];
