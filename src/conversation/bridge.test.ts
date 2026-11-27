import { expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyConversationToProgress } from "./bridge";

it("keeps conversations separate from old vocabulary mastery and XP", () => {
  const before = createInitialProgress();
  const after = applyConversationToProgress(before, {
    type: "start",
    scenarioId: "cafe",
    kind: "practice",
  });
  expect(after.conversation?.active?.scenarioId).toBe("cafe");
  expect(after.practice).toBe(before.practice);
  expect(after.reviews).toBe(before.reviews);
  expect(after.xp).toBe(before.xp);
  expect(
    applyConversationToProgress(after, {
      type: "next",
      sessionId: 999,
      nodeId: "stale",
    }),
  ).toBe(after);
});
