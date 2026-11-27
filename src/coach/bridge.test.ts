import { expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyCoachToProgress } from "./bridge";
import { applyConversationToProgress } from "../conversation/bridge";
it("keeps no-op identity and only records actual coach work without XP", () => {
  const p = createInitialProgress();
  expect(applyCoachToProgress(p, { type: "minutes", value: 10 })).toBe(p);
  const next = applyCoachToProgress(p, {
    type: "start",
    expressionId: "request",
  });
  expect(next.coach?.active?.expressionId).toBe("request");
  expect(next.xp).toBe(p.xp);
  expect(
    applyCoachToProgress(
      { ...p, coach: undefined },
      { type: "minutes", value: 2 },
    ).coach?.minutes,
  ).toBe(2);
});
it("ingests completed conversation turns through the persisted bridge, without playback or open credit", () => {
  let p = applyConversationToProgress(createInitialProgress(), {
    type: "start",
    scenarioId: "cafe",
    kind: "practice",
  });
  expect(p.coach?.evidence).toHaveLength(0);
  const s = p.conversation!.active!,
    at = { sessionId: s.id, nodeId: s.nodeId };
  p = applyConversationToProgress(p, {
    type: "spoken",
    ...at,
    assessment: "met",
    choiceId: "first-drink",
  });
  p = applyConversationToProgress(p, { type: "next", ...at });
  expect(p.coach?.evidence).toHaveLength(1);
  expect(p.xp).toBe(0);
  expect(applyConversationToProgress(p, { type: "next", ...at })).toBe(p);
});
