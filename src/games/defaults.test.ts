import { describe, expect, it } from "vitest";
import { createInitialGames } from "./defaults";

describe("new game state", () => {
  it("starts with a short optional routine and no invented achievements", () => {
    const games = createInitialGames();
    expect(games).toEqual({
      sequence: 0,
      minutes: 15,
      sessions: {},
      log: {},
      spokenDays: [],
      dailyPlan: null,
    });
    expect(createInitialGames()).not.toBe(games);
    expect(createInitialGames().sessions).not.toBe(games.sessions);
  });
});
