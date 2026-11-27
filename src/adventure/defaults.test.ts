import { expect, it } from "vitest";
import { createInitialAdventure } from "./defaults";

it("starts with no invented learning or battle evidence and independent objects", () => {
  const a = createInitialAdventure(),
    b = createInitialAdventure();
  expect(a).toEqual({
    sequence: 0,
    guideDismissed: false,
    guideSteps: [],
    attempts: {},
    activeAttemptId: null,
    daily: {},
    reports: [],
  });
  expect(a).not.toBe(b);
  expect(a.attempts).not.toBe(b.attempts);
});
