import { expect, it } from "vitest";
import {
  createConversationState,
  applyConversationAction,
  getCurrentConversationTurn,
  getConversationWeekSummary,
} from "./engine";
import type { ConversationState, ConversationAction } from "./types";
const day = "2026-10-31";
export function at(state: ConversationState) {
  return { sessionId: state.active!.id, nodeId: state.active!.nodeId };
}
export function send(
  state: ConversationState,
  action: Omit<ConversationAction, "sessionId" | "nodeId">,
  date = day,
) {
  return applyConversationAction(
    state,
    { ...at(state), ...action } as ConversationAction,
    date,
  );
}
export function start(
  kind: "practice" | "baseline" | "followup" = "practice",
  state = createConversationState(),
  date = day,
) {
  return applyConversationAction(
    state,
    { type: "start", scenarioId: "cafe", kind },
    date,
  );
}
export function complete(state: ConversationState, date = day) {
  for (let i = 0; i < 6 && !state.active!.complete; i++) {
    const choice = getCurrentConversationTurn(state.active!)!.choices[0];
    state = send(state, { type: "modality", value: "write" } as never, date);
    state = send(
      state,
      { type: "submit", value: choice.accepted[0] } as never,
      date,
    );
    state = send(state, { type: "next" }, date);
  }
  expect(state.active!.complete).toBe(true);
  return state;
}
it("starts from authored context and never replaces an unfinished session", () => {
  const initial = createConversationState();
  const state = start();
  expect(initial.active).toBeNull();
  expect(state.active?.hints).toBe(2);
  expect(start("practice", state)).toBe(state);
});
it("carries accepted meaning forward only after next, and rejects duplicate and stale actions", () => {
  let state = send(start(), { type: "modality", value: "write" } as never);
  const before = state.active!;
  const choice = getCurrentConversationTurn(before)!.choices[0];
  state = send(state, { type: "submit", value: choice.accepted[0] } as never);
  expect(state.active?.slots).toEqual(before.slots);
  expect(state.active?.feedback?.status).toBe("accepted");
  expect(
    send(state, { type: "submit", value: choice.accepted[0] } as never),
  ).toBe(state);
  state = send(state, { type: "next" });
  expect(state.active?.slots).toEqual({ ...before.slots, ...choice.updates });
  expect(state.active?.nodeId).toBe(choice.next);
  expect(
    applyConversationAction(
      state,
      { ...at({ ...state, active: before }), type: "next" },
      day,
    ),
  ).toBe(state);
});
it("keeps unknown text unverified and explicit meaning confirmation assisted", () => {
  let state = send(start(), { type: "modality", value: "write" } as never);
  state = send(state, {
    type: "submit",
    value: "I would love something surprising",
  } as never);
  expect(state.active?.feedback?.status).toBe("unverified");
  expect(send(state, { type: "next" })).toBe(state);
  const choice = getCurrentConversationTurn(state.active!)!.choices[0];
  state = send(state, { type: "assess", choiceId: choice.id } as never);
  state = send(state, { type: "next" });
  expect(state.active?.turns[0]).toMatchObject({
    source: "self",
    modality: "write",
    hints: 2,
  });
});
it("keeps spoken self-check, typed checks and confirmed transcription distinct", () => {
  let spoken = start("baseline");
  const choice = getCurrentConversationTurn(spoken.active!)!.choices[0];
  spoken = send(spoken, {
    type: "spoken",
    choiceId: choice.id,
    assessment: "met",
  } as never);
  expect(spoken.active?.feedback).toMatchObject({
    source: "self",
    modality: "speak",
  });
  let transcript = start("baseline");
  transcript = send(transcript, {
    type: "submit",
    value: choice.accepted[0],
    input: "transcript",
  } as never);
  expect(transcript.active?.feedback).toMatchObject({
    source: "transcript",
    modality: "speak",
  });
  expect(
    send(start(), { type: "submit", value: choice.accepted[0] } as never).active
      ?.feedback,
  ).toBeNull();
});
it("retains viewed help after retries and does not progress an uncertain self-check", () => {
  let state = start("baseline");
  state = send(state, { type: "hint", level: 2 } as never);
  state = send(state, { type: "spoken", assessment: "unsure" } as never);
  expect(state.active?.feedback?.status).toBe("retry");
  expect(send(state, { type: "next" })).toBe(state);
  state = send(state, { type: "retry" });
  expect(state.active?.hints).toBe(2);
  expect(state.active?.retries).toBe(1);
});
it("gates day seven by the completed baseline, freezes snapshots and retains them beyond bounded history", () => {
  expect(start("followup").active).toBeNull();
  let state = complete(start("baseline"));
  const baseline = state.week!.baseline;
  expect(getConversationWeekSummary(state, day).daysRemaining).toBe(6);
  expect(start("baseline", state)).toBe(state);
  expect(start("followup", state, "2026-11-05")).toBe(state);
  expect(getConversationWeekSummary(state, "2026-11-06").status).toBe("ready");
  state = complete(start("followup", state, "2026-11-06"), "2026-11-06");
  expect(getConversationWeekSummary(state, "2026-11-06").status).toBe(
    "complete",
  );
  expect(start("followup", state, "2026-11-07")).toBe(state);
  for (let i = 0; i < 32; i++)
    state = complete(start("practice", state, "2026-11-07"), "2026-11-07");
  expect(state.history).toHaveLength(30);
  expect(state.week!.baseline).toEqual(baseline);
});
it("does not award progress for drafts, ignores invalid actions and attaches only explicit audio references", () => {
  let state = start();
  expect(send(state, { type: "draft", value: "x".repeat(501) } as never)).toBe(
    state,
  );
  state = send(state, { type: "draft", value: "hello" } as never);
  expect(state.practiceDays).toEqual([]);
  expect(send(state, { type: "recording", recordingId: "bad" } as never)).toBe(
    state,
  );
  state = send(state, {
    type: "recording",
    recordingId: "7ec030da-6d0e-4578-9601-e5ab22c8fa84",
  } as never);
  expect(state.active?.recordings).toHaveLength(1);
  expect(state.practiceDays).toEqual([]);
});
it("starts the week on baseline completion and handles date rollover without awarding early transfer", () => {
  let state = start("baseline");
  state = complete(state, "2026-11-02");
  expect(state.week?.startedDay).toBe("2026-11-02");
  expect(getConversationWeekSummary(state, "2026-11-07").status).toBe(
    "waiting",
  );
  expect(getConversationWeekSummary(state, "2026-11-08").status).toBe("ready");
  expect(
    applyConversationAction(
      state,
      { type: "start", scenarioId: "directions", kind: "followup" },
      "2026-11-08",
    ),
  ).toBe(state);
  expect(start("practice", state, "2026-11-01")).toBe(state);
});
it("requires a valid self-confirmed meaning, preserves feedback until retry, and does not accept empty text", () => {
  let state = start("baseline");
  const initial = state;
  expect(
    send(state, {
      type: "spoken",
      choiceId: "unknown",
      assessment: "met",
    } as never),
  ).toBe(state);
  expect(
    send(state, { type: "submit", value: "", input: "transcript" } as never),
  ).toBe(state);
  state = send(state, { type: "modality", value: "write" } as never);
  expect(send(state, { type: "spoken", assessment: "unsure" } as never)).toBe(
    state,
  );
  expect(
    send(state, {
      type: "submit",
      value: "hello",
      input: "transcript",
    } as never),
  ).toBe(state);
  state = send(state, {
    type: "draft",
    value: "a response outside the examples",
  } as never);
  state = send(state, { type: "submit" });
  expect(state.active?.feedback?.status).toBe("unverified");
  expect(send(state, { type: "assess", choiceId: "unknown" } as never)).toBe(
    state,
  );
  expect(send(state, { type: "modality", value: "speak" } as never)).toBe(
    state,
  );
  state = send(state, { type: "retry" });
  expect(state.active?.draft).toBe("a response outside the examples");
  state = send(state, { type: "modality", value: "speak" } as never);
  expect(state.active?.feedback).toBeNull();
  expect(initial.active?.modality).toBe("speak");
  expect(initial.active?.draft).toBe("");
});
