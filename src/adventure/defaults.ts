import type { AdventureState } from "./types";

export function createInitialAdventure(): AdventureState {
  return {
    sequence: 0,
    guideDismissed: false,
    guideSteps: [],
    attempts: {},
    activeAttemptId: null,
    daily: {},
    reports: [],
  };
}
