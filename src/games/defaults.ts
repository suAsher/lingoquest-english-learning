import type { GameState } from "./types";

export function createInitialGames(): GameState {
  return {
    sequence: 0,
    minutes: 15,
    sessions: {},
    log: {},
    spokenDays: [],
    dailyPlan: null,
  };
}
