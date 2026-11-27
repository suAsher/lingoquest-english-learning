import { expect, it } from "vitest";
import {
  createCoachState,
  applyCoachAction,
  getCoachLibrary,
  getDailyPlan,
  ingestConversationEvidence,
} from "./engine";
import { getCoachTask, coachExpressions, getCoachNarration } from "./content";
import { createInitialProgress } from "../learning/engine";
import {
  createConversationState,
  applyConversationAction,
  getCurrentConversationTurn,
} from "../conversation/engine";
const day = "2026-11-06";
function finish(state = createCoachState(), atDay = day, help = false) {
  state = applyCoachAction(
    state,
    { type: "start", expressionId: "request" },
    atDay,
  );
  const id = state.active!.id;
  state = applyCoachAction(
    state,
    { type: "modality", sessionId: id, value: "write" },
    atDay,
  );
  if (help)
    state = applyCoachAction(
      state,
      { type: "hint", sessionId: id, level: 2 },
      atDay,
    );
  state = applyCoachAction(
    state,
    {
      type: "submit",
      sessionId: id,
      value: getCoachTask(state.active!.taskId)!.accepted[0],
    },
    atDay,
  );
  return applyCoachAction(state, { type: "next", sessionId: id }, atDay);
}
it("has two distinct contexts and original actionable tasks for each expression", () => {
  expect(coachExpressions).toHaveLength(12);
  for (const e of coachExpressions) {
    expect(new Set(e.tasks.map((t) => t.context)).size).toBeGreaterThan(1);
    for (const t of e.tasks) {
      expect(t.accepted.length).toBeGreaterThan(1);
      expect(getCoachNarration()).toContain(t.partner);
      expect(getCoachTask(t.id)).toEqual(t);
    }
  }
  expect(getCoachTask("unknown")).toBeUndefined();
});
it("keeps unknown wording pending, does not record it as wrong, and labels explicit confirmation as self", () => {
  let s = applyCoachAction(
    createCoachState(),
    { type: "start", expressionId: "request" },
    day,
  );
  const id = s.active!.id;
  s = applyCoachAction(
    s,
    { type: "modality", sessionId: id, value: "write" },
    day,
  );
  s = applyCoachAction(
    s,
    { type: "submit", sessionId: id, value: "Would some H2O be possible?" },
    day,
  );
  expect(s.active!.feedback?.status).toBe("unverified");
  expect(s.evidence).toHaveLength(0);
  expect(applyCoachAction(s, { type: "next", sessionId: id }, day)).toBe(s);
  s = applyCoachAction(
    s,
    { type: "spoken", sessionId: id, assessment: "met" },
    day,
  );
  s = applyCoachAction(s, { type: "next", sessionId: id }, day);
  expect(s.evidence[0]).toMatchObject({
    source: "self",
    modality: "write",
    hints: 2,
  });
});
it("alternates contexts, schedules cross-day recall and cannot inflate interval through same-day repetition", () => {
  let s = finish();
  expect(getCoachLibrary(s, day)[0]).toMatchObject({
    independent: 1,
    interval: 1,
    dueDay: "2026-11-07",
  });
  const task = s.active!.taskId;
  s = finish(s);
  expect(s.active!.taskId).not.toBe(task);
  expect(getCoachLibrary(s, day)[0].interval).toBe(1);
  s = finish(s, "2026-11-07");
  expect(getCoachLibrary(s, "2026-11-07")[0].interval).toBe(3);
  s = finish(s, "2026-11-10", true);
  expect(getCoachLibrary(s, "2026-11-10")[0]).toMatchObject({
    interval: 1,
    dueDay: "2026-11-11",
  });
});
it("persists hints, draft, retry evidence, rejects stale or duplicate commands", () => {
  let s = applyCoachAction(createCoachState(), { type: "start" }, day);
  const id = s.active!.id;
  expect(
    applyCoachAction(s, { type: "draft", sessionId: id + 1, value: "x" }, day),
  ).toBe(s);
  s = applyCoachAction(
    s,
    { type: "draft", sessionId: id, value: "My draft" },
    day,
  );
  s = applyCoachAction(s, { type: "hint", sessionId: id, level: 2 }, day);
  s = applyCoachAction(
    s,
    { type: "spoken", sessionId: id, assessment: "retry" },
    day,
  );
  s = applyCoachAction(s, { type: "retry", sessionId: id }, day);
  expect(s.active).toMatchObject({ draft: "My draft", hints: 2, retries: 1 });
  s = applyCoachAction(
    s,
    { type: "spoken", sessionId: id, assessment: "met" },
    day,
  );
  s = applyCoachAction(s, { type: "next", sessionId: id }, day);
  expect(applyCoachAction(s, { type: "next", sessionId: id }, day)).toBe(s);
  expect(s.evidence).toHaveLength(1);
});
it("plans only actual completion and obeys 2/10/20 minute daily quotas", () => {
  let p = createInitialProgress();
  expect(getDailyPlan(p, day)).toMatchObject({
    reviewTarget: 1,
    conversationTarget: 1,
    complete: false,
  });
  p = { ...p, coach: finish() };
  expect(getDailyPlan(p, day)).toMatchObject({
    reviewDone: 1,
    conversationDone: 0,
    complete: false,
    review: null,
  });
  p = {
    ...p,
    coach: applyCoachAction(p.coach!, { type: "minutes", value: 2 }, day),
  };
  expect(getDailyPlan(p, day).complete).toBe(true);
  p = {
    ...p,
    coach: applyCoachAction(p.coach!, { type: "minutes", value: 20 }, day),
  };
  expect(getDailyPlan(p, day)).toMatchObject({
    reviewTarget: 2,
    conversationTarget: 2,
  });
});
it("ingests actual conversation responses once despite active/history/week copies", () => {
  let c = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "baseline" },
    day,
  );
  while (!c.active!.complete) {
    const s = c.active!,
      turn = getCurrentConversationTurn(s)!,
      at = { sessionId: s.id, nodeId: s.nodeId };
    c = applyConversationAction(
      c,
      { type: "modality", ...at, value: "write" },
      day,
    );
    c = applyConversationAction(
      c,
      { type: "submit", ...at, value: turn.choices[0].accepted[0] },
      day,
    );
    c = applyConversationAction(c, { type: "next", ...at }, day);
  }
  const s = ingestConversationEvidence(createCoachState(), c);
  expect(s.evidence.length).toBe(c.active!.turns.length);
  expect(ingestConversationEvidence(s, c)).toEqual(s);
  expect(getCoachLibrary(s, day).some((x) => x.independent > 0)).toBe(true);
});
export { finish };
it("explains due/needs-help priority, resumes unfinished work and ends both daily tasks", () => {
  let p = createInitialProgress();
  p = { ...p, coach: finish(createCoachState(), day, true) };
  expect(getDailyPlan(p, "2026-11-07").review).toMatchObject({
    expressionId: "request",
  });
  p = {
    ...p,
    coach: applyCoachAction(
      p.coach!,
      { type: "start", expressionId: "clarify" },
      day,
    ),
  };
  expect(getDailyPlan(p, day)).toMatchObject({
    resumeReview: true,
    complete: false,
    review: { expressionId: "clarify" },
  });
  let c = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "directions", kind: "practice" },
    day,
  );
  p = { ...p, conversation: c };
  expect(getDailyPlan(p, day)).toMatchObject({
    resumeConversation: true,
    conversation: { scenarioId: "directions" },
  });
  while (!c.active!.complete) {
    const s = c.active!,
      at = { sessionId: s.id, nodeId: s.nodeId };
    c = applyConversationAction(
      c,
      {
        type: "spoken",
        ...at,
        choiceId: getCurrentConversationTurn(s)!.choices[0].id,
        assessment: "met",
      },
      day,
    );
    c = applyConversationAction(c, { type: "next", ...at }, day);
  }
  p = { ...p, coach: finish(), conversation: c };
  expect(getDailyPlan(p, day)).toMatchObject({
    complete: true,
    review: null,
    conversation: null,
    conversationDone: 1,
  });
});
it("records confirmed transcription separately and refuses modality mismatches or invalid/stale values", () => {
  const empty = createCoachState();
  expect(applyCoachAction(empty, { type: "start" }, "invalid")).toBe(empty);
  expect(applyCoachAction(empty, { type: "minutes", value: 5 as 2 }, day)).toBe(
    empty,
  );
  expect(
    applyCoachAction(
      empty,
      { type: "start", expressionId: "unknown" as "request" },
      day,
    ),
  ).toBe(empty);
  expect(
    applyCoachAction({ ...empty, sequence: 1_000_000 }, { type: "start" }, day)
      .active,
  ).toBeNull();
  let s = applyCoachAction(empty, { type: "start" }, day),
    id = s.active!.id;
  expect(applyCoachAction(s, { type: "start" }, day)).toBe(s);
  expect(
    applyCoachAction(
      s,
      { type: "draft", sessionId: id, value: "x".repeat(501) },
      day,
    ),
  ).toBe(s);
  expect(
    applyCoachAction(
      s,
      { type: "draft", sessionId: id, value: "x" },
      "2026-11-05",
    ),
  ).toBe(s);
  expect(
    applyCoachAction(
      s,
      { type: "submit", sessionId: id, value: "valid but typed" },
      day,
    ),
  ).toBe(s);
  expect(applyCoachAction(s, { type: "retry", sessionId: id }, day)).toBe(s);
  s = applyCoachAction(s, { type: "hint", sessionId: id, level: 1 }, day);
  expect(
    applyCoachAction(s, { type: "hint", sessionId: id, level: 1 }, day),
  ).toBe(s);
  s = applyCoachAction(
    s,
    {
      type: "submit",
      sessionId: id,
      value: getCoachTask(s.active!.taskId)!.accepted[1],
      input: "transcript",
    },
    day,
  );
  expect(s.active?.feedback).toMatchObject({
    source: "transcript",
    modality: "speak",
    status: "accepted",
  });
  expect(
    applyCoachAction(
      s,
      { type: "submit", sessionId: id, value: "again", input: "transcript" },
      day,
    ),
  ).toBe(s);
  s = applyCoachAction(s, { type: "next", sessionId: id }, day);
  expect(getCoachLibrary(s, day)[0]).toMatchObject({
    transcribed: 1,
    helped: 1,
    speaking: 1,
  });
});
it("keeps reusable recall intervals bounded and shows source-aware statistics", () => {
  let s = createCoachState();
  for (const d of [
    "2026-01-01",
    "2026-01-02",
    "2026-01-05",
    "2026-01-12",
    "2026-01-26",
    "2026-02-23",
    "2026-03-25",
  ])
    s = finish(s, d);
  expect(getCoachLibrary(s, "2026-03-25")[0].interval).toBe(30);
  const p = {
    ...createInitialProgress(),
    coach: {
      ...s,
      history: [],
      evidence: coachExpressions.map((e, i) => ({
        ...s.evidence[0],
        id: `c:${i + 1}:need`,
        expressionId: e.id,
        day: "2026-11-06",
      })),
    },
  };
  expect(getDailyPlan(p, day).review).not.toBeNull();
  const seen = {
    ...p,
    conversation: { ...createConversationState(), history: [] },
  };
  expect(getDailyPlan(seen, day).conversation).not.toBeNull();
});
it("prioritizes recent supported need for help even after an older independent answer", () => {
  let s = finish();
  s = finish(s, "2026-11-07", true);
  const clarification = {
    ...s.evidence[0],
    id: "c:99:need",
    expressionId: "clarify" as const,
    day: "2026-11-06",
  };
  s = { ...s, evidence: [clarification, ...s.evidence] };
  expect(
    getDailyPlan({ ...createInitialProgress(), coach: s }, "2026-11-09").review
      ?.expressionId,
  ).toBe("request");
});
it("cycles finite scenes only after every scene has been attempted and supports omitted legacy coach state", async () => {
  const { conversationScenarios } = await import("../conversation/content");
  let conversation = createConversationState();
  for (const scene of conversationScenarios) {
    conversation = applyConversationAction(
      conversation,
      { type: "start", scenarioId: scene.id, kind: "practice" },
      "2026-11-05",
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
        "2026-11-05",
      );
      conversation = applyConversationAction(
        conversation,
        { type: "next", ...at },
        "2026-11-05",
      );
    }
  }
  const plan = getDailyPlan(
    { ...createInitialProgress(), coach: undefined, conversation },
    day,
  );
  expect(plan.conversation?.reason).toContain("另一种回应");
  expect(plan.review?.expressionId).toBe("request");
  expect(getCoachLibrary(createCoachState())[0].stage).toBe("unseen");
});
