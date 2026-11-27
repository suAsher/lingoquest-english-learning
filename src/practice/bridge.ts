import type { Progress } from "../learning/types";
import { collectPhrase } from "../learning/experience";
import { getActivityDefinition } from "../learning/activity-catalog";
import type { ActivityId } from "../experience/types";
import { applyPracticeAction, createPracticeState } from "./engine";
import { practiceUnits } from "./content";
import type { PracticeAction } from "./types";

export function applyPracticeToProgress(
  progress: Progress,
  action: PracticeAction,
): Progress {
  const before = progress.practice ?? createPracticeState();
  const practice = applyPracticeAction(before, action);
  if (practice === before) return progress;
  const next = { ...progress, practice };
  return practice.attempts
    .filter((attempt) => attempt.id > before.attemptSequence)
    .reduce<Progress>(
      (current, attempt) => collectPhrase(current, attempt.phraseId),
      next,
    );
}

export function exposePracticePhrase(
  progress: Progress,
  phraseId: string,
): Progress {
  return applyPracticeToProgress(progress, { type: "expose", phraseId });
}

export function exposePracticeActivity(
  progress: Progress,
  id: ActivityId,
): Progress {
  return (getActivityDefinition(id)?.phraseIds ?? []).reduce(
    (next, phraseId) => exposePracticePhrase(next, phraseId),
    progress,
  );
}

export function findPracticeForPhrase(phraseId: string): string | undefined {
  return practiceUnits.find((unit) =>
    unit.expressions.some((expression) => expression.phraseId === phraseId),
  )?.id;
}
