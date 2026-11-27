import { expect, it } from "vitest";
import { createInitialProgress, getStreak } from "./engine";
import { getLearningDays, hasLearningOn } from "./learning-days";

it("counts actual non-XP expedition and response days without altering the XP ledger", () => {
  const progress = createInitialProgress();
  const active = {
    ...progress,
    adventure: {
      ...progress.adventure,
      daily: {
        "2026-10-27": { waves: ["1:1"], missions: [] },
        "2026-10-28": { waves: [], missions: ["enc-1"] },
        "2026-10-29": { waves: [], missions: [] },
      },
    },
  };
  expect(getLearningDays(active)).toEqual(["2026-10-27", "2026-10-28"]);
  expect(hasLearningOn(active, "2026-10-29")).toBe(false);
  expect(getStreak(active, new Date(2026, 9, 29, 12))).toBe(2);
  expect(active.xp).toBe(0);
  expect(active.history).toEqual({});
});
it("unifies legacy XP and genuine new records without counting one date twice", () => {
  const progress = createInitialProgress();
  const active = {
    ...progress,
    history: { "2026-10-28": { xp: 5, lessons: 0, reviews: 1, activities: 0 } },
    adventure: {
      ...progress.adventure,
      daily: { "2026-10-28": { waves: ["1:1"], missions: [] } },
    },
  };
  expect(getLearningDays(active)).toEqual(["2026-10-28"]);
  expect(getStreak(active, new Date(2026, 9, 28, 12))).toBe(1);
  expect(getStreak(active, new Date(2026, 9, 30, 12))).toBe(0);
});
it("retains an explicitly self-confirmed speaking day without treating a visit as study", () => {
  const progress = createInitialProgress();
  expect(getLearningDays(progress)).toEqual([]);
  const spoken = {
    ...progress,
    games: { ...progress.games, spokenDays: ["2026-10-28"] },
  };
  expect(getLearningDays(spoken)).toEqual(["2026-10-28"]);
  expect(spoken.history).toEqual({});
});
