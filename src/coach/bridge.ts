import type { Progress } from "../learning/types";
import type { CoachAction } from "./types";
import { applyCoachAction, createCoachState } from "./engine";
export function applyCoachToProgress(
  progress: Progress,
  action: CoachAction,
): Progress {
  const before = progress.coach ?? createCoachState(),
    coach = applyCoachAction(before, action);
  return coach === before ? progress : { ...progress, coach };
}
