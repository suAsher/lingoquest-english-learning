import { expect, it } from "vitest";
import { parseConversationState } from "./state";
import {
  applyConversationAction,
  createConversationState,
  getCurrentConversationTurn,
} from "./engine";
import type { ConversationState, ConversationAction } from "./types";
function run(
  state: ConversationState,
  action: ConversationAction,
  day = "2026-10-31",
) {
  const next = applyConversationAction(state, action, day);
  expect(parseConversationState(JSON.parse(JSON.stringify(next)))).toEqual(
    next,
  );
  return next;
}
function full(
  kind: "practice" | "baseline" | "followup",
  state = createConversationState(),
  day = "2026-10-31",
) {
  state = run(state, { type: "start", scenarioId: "cafe", kind }, day);
  for (let i = 0; i < 6 && !state.active!.complete; i++) {
    const at = { sessionId: state.active!.id, nodeId: state.active!.nodeId };
    state = run(state, { ...at, type: "modality", value: "write" }, day);
    state = run(
      state,
      {
        ...at,
        type: "submit",
        value: getCurrentConversationTurn(state.active!)!.choices[0]
          .accepted[0],
      },
      day,
    );
    state = run(state, { ...at, type: "next" }, day);
  }
  return state;
}
it("round trips each legal transition and a retained week after history trimming", () => {
  let state = full("baseline");
  state = full("followup", state, "2026-11-06");
  for (let i = 0; i < 31; i++) state = full("practice", state, "2026-11-07");
  expect(state.history).toHaveLength(30);
  expect(state.week?.baseline.kind).toBe("baseline");
});
it("rejects forged branches, text evidence, dates and completion", () => {
  const state = full("practice");
  for (const mutate of [
    (s: ConversationState) => {
      s.active!.slots.fake = "injected";
    },
    (s: ConversationState) => {
      s.active!.turns[0].choiceId = "unknown";
    },
    (s: ConversationState) => {
      s.active!.turns[0].response = "not the response";
    },
    (s: ConversationState) => {
      s.active!.turns[0].hints = 0;
    },
    (s: ConversationState) => {
      s.active!.completedDay = "2026-10-30";
    },
    (s: ConversationState) => {
      s.history = [];
    },
    (s: ConversationState) => {
      s.active = null;
    },
  ]) {
    const copy = structuredClone(state);
    mutate(copy);
    expect(() => parseConversationState(copy)).toThrow();
  }
});
it("rejects an early or substituted followup and mismatched frozen snapshots", () => {
  const state = full("followup", full("baseline"), "2026-11-06");
  for (const mutate of [
    (s: ConversationState) => {
      s.week!.startedDay = "2026-11-05";
    },
    (s: ConversationState) => {
      s.week!.followup!.day = "2026-10-31";
    },
    (s: ConversationState) => {
      s.week!.baseline.scenarioId = "directions";
    },
    (s: ConversationState) => {
      s.week = null;
    },
  ]) {
    const copy = structuredClone(state);
    mutate(copy);
    expect(() => parseConversationState(copy)).toThrow();
  }
});
it("round trips unknown/self/recording/retry state and rejects malformed input", () => {
  let state = run(createConversationState(), {
    type: "start",
    scenarioId: "directions",
    kind: "baseline",
  });
  const at = { sessionId: state.active!.id, nodeId: state.active!.nodeId };
  state = run(state, { ...at, type: "spoken", assessment: "unsure" });
  state = run(state, { ...at, type: "retry" });
  state = run(state, {
    ...at,
    type: "submit",
    value: "My own response",
    input: "transcript",
  });
  state = run(state, {
    ...at,
    type: "assess",
    choiceId: getCurrentConversationTurn(state.active!)!.choices[0].id,
  });
  state = run(state, {
    ...at,
    type: "recording",
    recordingId: "7ec030da-6d0e-4578-9601-e5ab22c8fa84",
  });
  state = run(state, { ...at, type: "next" });
  for (const value of [
    null,
    [],
    {},
    { ...state, sequence: -1 },
    JSON.parse('{"__proto__":{"polluted":true}}'),
  ])
    expect(() => parseConversationState(value)).toThrow();
});
it("replays every scenario variant and actual branch path, accepting reordered JSON object keys", async () => {
  const { conversationScenarios } = await import("./content");
  for (const scene of conversationScenarios) {
    for (const choiceIndex of [0, 1]) {
      let state = run(createConversationState(), {
        type: "start",
        scenarioId: scene.id,
        kind: "baseline",
      });
      for (let step = 0; step < 6 && !state.active!.complete; step++) {
        const at = {
          sessionId: state.active!.id,
          nodeId: state.active!.nodeId,
        };
        const choices = getCurrentConversationTurn(state.active!)!.choices,
          choice = choices[choiceIndex % choices.length];
        state = run(state, {
          ...at,
          type: "spoken",
          choiceId: choice.id,
          assessment: "met",
        });
        state = run(state, { ...at, type: "next" });
      }
      expect(state.active?.complete).toBe(true);
      const reordered = JSON.parse(JSON.stringify(state), (_key, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(Object.entries(v).reverse())
          : v,
      );
      expect(parseConversationState(reordered)).toEqual(state);
    }
  }
});
it("rejects altered active feedback and impossible recording references without needing audio blobs", () => {
  let state = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "baseline" },
    "2026-10-31",
  );
  const at = { sessionId: state.active!.id, nodeId: state.active!.nodeId };
  state = applyConversationAction(
    state,
    {
      ...at,
      type: "spoken",
      choiceId: getCurrentConversationTurn(state.active!)!.choices[0].id,
      assessment: "met",
    },
    "2026-10-31",
  );
  for (const mutate of [
    (s: ConversationState) => {
      s.active!.feedback!.source = "text";
    },
    (s: ConversationState) => {
      s.active!.feedback!.message = "invented feedback";
    },
    (s: ConversationState) => {
      s.active!.recordings = [
        {
          nodeId: "unvisited",
          recordingId: "7ec030da-6d0e-4578-9601-e5ab22c8fa84",
        },
      ];
    },
    (s: ConversationState) => {
      s.practiceDays = [];
    },
  ]) {
    const copy = structuredClone(state);
    mutate(copy);
    expect(() => parseConversationState(copy)).toThrow();
  }
});
it("keeps an old self-check when the same branch later becomes recognizable", () => {
  let state = run(createConversationState(), {
    type: "start",
    scenarioId: "cafe",
    kind: "practice",
  });
  const at = { sessionId: state.active!.id, nodeId: state.active!.nodeId };
  const choices = getCurrentConversationTurn(state.active!)!.choices;
  state = run(state, { ...at, type: "modality", value: "write" });
  state = run(state, { ...at, type: "submit", value: "My own response" });
  state = run(state, { ...at, type: "assess", choiceId: choices[0].id });
  state.active!.feedback!.response = choices[0].accepted[0];
  expect(parseConversationState(structuredClone(state))).toEqual(state);
  const wrong = structuredClone(state);
  wrong.active!.feedback!.response = choices[1].accepted[0];
  expect(() => parseConversationState(wrong)).toThrow();
  state = run(state, { ...at, type: "next" });
  expect(state.active!.turns[0].source).toBe("self");
  const copied = structuredClone(state);
  copied.active!.turns[0].response = choices[1].accepted[0];
  expect(() => parseConversationState(copied)).toThrow();
});
