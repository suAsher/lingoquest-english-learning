import { expect, it } from "vitest";
import { parseCoachState } from "./state";
import { createCoachState, applyCoachAction } from "./engine";
import { getCoachTask } from "./content";
function saved() {
  let s = applyCoachAction(
    createCoachState(),
    { type: "start", expressionId: "request" },
    "2026-11-06",
  );
  s = applyCoachAction(
    s,
    { type: "modality", sessionId: 1, value: "write" },
    "2026-11-06",
  );
  s = applyCoachAction(
    s,
    {
      type: "submit",
      sessionId: 1,
      value: getCoachTask(s.active!.taskId)!.accepted[0],
    },
    "2026-11-06",
  );
  return applyCoachAction(s, { type: "next", sessionId: 1 }, "2026-11-06");
}
it("round trips pristine, draft, pending unknown and complete evidence without changing source", () => {
  let s = createCoachState();
  expect(parseCoachState(s)).toEqual(s);
  s = applyCoachAction(s, { type: "start" }, "2026-11-06");
  s = applyCoachAction(
    s,
    { type: "draft", sessionId: 1, value: "draft" },
    "2026-11-06",
  );
  expect(parseCoachState(s)).toEqual(s);
  expect(parseCoachState(saved())).toEqual(saved());
});
it("rejects invalid identities, unsafe scalars, duplicates and impossible task/context evidence", () => {
  const changes = [
    (s: any) => (s.minutes = 9),
    (s: any) => (s.active.taskId = "unknown"),
    (s: any) => (s.evidence[0].expressionId = "__proto__"),
    (s: any) => (s.evidence[0].context = "work"),
    (s: any) => s.evidence.push(s.evidence[0]),
    (s: any) => (s.active.completedDay = "2026-11-05"),
    (s: any) => (s.active.feedback.response = "wrong but accepted"),
    (s: any) => (s.evidence[0].source = "magic"),
    (s: any) => (s.active.id = 100),
    (s: any) => (s.practiceDays = ["2026-02-30"]),
  ];
  for (const change of changes) {
    const state = structuredClone(saved());
    change(state);
    expect(() => parseCoachState(state)).toThrow();
  }
});
it("rejects oversized arrays and forged completion without matching evidence", () => {
  const s = saved();
  expect(() => parseCoachState({ ...s, evidence: [] })).toThrow();
  expect(() =>
    parseCoachState({ ...s, history: Array(61).fill(s.active) }),
  ).toThrow();
});
it("normalizes property order and rejects inconsistent completed history", () => {
  const s = saved();
  const reordered = Object.fromEntries(Object.entries(s).reverse());
  expect(parseCoachState(reordered)).toEqual(s);
  const clone = structuredClone(s);
  clone.history[0].feedback!.source = "self";
  expect(() => parseCoachState(clone)).toThrow();
});
it("keeps review references recoverable when the bounded conversation evidence window is trimmed", async () => {
  const { ingestConversationEvidence } = await import("./engine");
  const {
    applyConversationAction,
    createConversationState,
    getCurrentConversationTurn,
  } = await import("../conversation/engine");
  let conversation = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "practice" },
    "2026-11-07",
  );
  while (!conversation.active!.complete) {
    const active = conversation.active!,
      at = { sessionId: active.id, nodeId: active.nodeId };
    conversation = applyConversationAction(
      conversation,
      {
        type: "spoken",
        ...at,
        assessment: "met",
        choiceId: getCurrentConversationTurn(active)!.choices[0].id,
      },
      "2026-11-07",
    );
    conversation = applyConversationAction(
      conversation,
      { type: "next", ...at },
      "2026-11-07",
    );
  }
  let coach = saved();
  for (let id = 1; id <= 160; id++)
    coach = ingestConversationEvidence(coach, {
      ...conversation,
      sequence: id,
      active: { ...conversation.active!, id },
      history: [],
      week: null,
    });
  expect(coach.evidence).toHaveLength(720);
  expect(coach.evidence.some((x) => x.id === "r:1")).toBe(true);
  expect(parseCoachState(coach)).toEqual(coach);
});
it("keeps an older unverified request pending even if the new matcher accepts it", () => {
  const day = "2026-11-06";
  let state = applyCoachAction(
    createCoachState(),
    { type: "start", expressionId: "request" },
    day,
  );
  state = applyCoachAction(
    state,
    { type: "modality", sessionId: 1, value: "write" },
    day,
  );
  state = applyCoachAction(
    state,
    { type: "submit", sessionId: 1, value: "A different response" },
    day,
  );
  const active = state.active!;
  const response = "Please, " + getCoachTask(active.taskId)!.accepted[0];
  active.feedback!.response = active.draft = response;
  expect(parseCoachState(state)).toEqual(state);
  expect(parseCoachState(state).active!.feedback!.status).toBe("unverified");
  expect(parseCoachState(state).evidence).toEqual([]);
  active.feedback!.message = "not the original prompt";
  expect(() => parseCoachState(state)).toThrow();
});
