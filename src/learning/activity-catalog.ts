import { allClips as clips } from "./content-registry";
import {
  allMicroCourses as microCourses,
  allScenarios as scenarios,
} from "./content-registry";
import type { ActivityId, ScenarioOption } from "../experience/types";

export const ACTIVITY_REWARDS = { clip: 10, scenario: 20, course: 15 } as const;

export interface ActivityQuestion {
  answers: string[];
  explanation: string;
  options?: ScenarioOption[];
}
export interface ActivityDefinition {
  id: ActivityId;
  kind: "clip" | "scenario" | "course";
  phraseIds: string[];
  questions: ActivityQuestion[];
  xp: number;
  slideCount: number;
}

export function getActivityIds(): ActivityId[] {
  return [
    ...clips.map((item) => `clip:${item.id}` as ActivityId),
    ...scenarios.map((item) => `scenario:${item.id}` as ActivityId),
    ...microCourses.map((item) => `course:${item.id}` as ActivityId),
  ];
}

export function getActivityDefinition(
  id: string,
): ActivityDefinition | undefined {
  const [kind, contentId, extra] = id.split(":");
  if (!contentId || extra !== undefined) return undefined;
  if (kind === "clip") {
    const clip = clips.find((item) => item.id === contentId);
    return clip
      ? {
          id: id as ActivityId,
          kind,
          phraseIds: [clip.phraseId],
          xp: ACTIVITY_REWARDS.clip,
          slideCount: 0,
          questions: [
            {
              answers: [clip.challenge.answer],
              explanation: clip.challenge.explanation,
            },
          ],
        }
      : undefined;
  }
  if (kind === "scenario") {
    const scenario = scenarios.find((item) => item.id === contentId);
    return scenario
      ? {
          id: id as ActivityId,
          kind,
          phraseIds: [...scenario.phraseIds],
          xp: ACTIVITY_REWARDS.scenario,
          slideCount: 0,
          questions: scenario.steps.map((step) => ({
            answers: [
              ...new Set([
                ...step.options
                  .filter((option) => option.correct)
                  .map((option) => option.text),
                ...(step.acceptedAnswers ?? []),
              ]),
            ],
            explanation:
              step.options.find((option) => option.correct)?.explanation ?? "",
            options: step.options,
          })),
        }
      : undefined;
  }
  if (kind === "course") {
    const course = microCourses.find((item) => item.id === contentId);
    return course
      ? {
          id: id as ActivityId,
          kind,
          phraseIds: [...course.phraseIds],
          xp: ACTIVITY_REWARDS.course,
          slideCount: course.slides.length,
          questions: course.checks.map((question) => ({
            answers: [question.answer],
            explanation: question.explanation,
          })),
        }
      : undefined;
  }
  return undefined;
}
