import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { adventureEncounters } from "../adventure/content";
import type { Progress } from "../learning/types";
import { useAdventureActions } from "./useAdventureActions";

afterEach(cleanup);
function setup() {
  let stored = createInitialProgress();
  let saves = true;
  const notify = vi.fn();
  const update = vi.fn(async (change: (latest: Progress) => Progress) => {
    const next = change(stored);
    if (saves) stored = next;
    return saves;
  });
  const hook = renderHook(() => useAdventureActions({ update, notify }));
  return {
    ...hook,
    read: () => stored,
    update,
    notify,
    refuse: () => {
      saves = false;
    },
  };
}

it("opens and closes a camp without discarding recorded responses", async () => {
  const s = setup();
  const context = { runId: 1, campWave: 3 as const, stage: 1 };
  act(() => s.result.current.show(context));
  expect(s.result.current.context).toEqual(context);
  expect(s.result.current.open).toBe(true);
  act(() => s.result.current.close());
  expect(s.result.current.open).toBe(false);
  expect(s.read().adventure.attempts).toEqual({});
});
it("returns only persisted language receipts and retains a genuine two-turn response", async () => {
  const s = setup(),
    encounter = adventureEncounters[0],
    intent = encounter.intents[0];
  await act(async () => {
    await s.result.current.action({
      type: "start",
      encounterId: encounter.id,
      intentId: intent.id,
    });
  });
  const id = s.read().adventure.activeAttemptId!;
  for (const step of intent.steps) {
    await act(async () => {
      expect(
        (
          await s.result.current.action({
            type: "answer",
            attemptId: id,
            value: step.example,
          })
        )?.accepted,
      ).toBe(true);
    });
  }
  expect(s.read().adventure.attempts[id].responses).toEqual(
    intent.steps.map((step) => step.example),
  );
  expect(s.read().adventure.attempts[id].completedOn).toBeTruthy();
  expect(s.read().xp).toBe(0);
  expect(s.read().reviews).toEqual({});
});
it("never reports completion for a refused save", async () => {
  const s = setup(),
    encounter = adventureEncounters[0];
  s.refuse();
  await act(async () => {
    expect(
      await s.result.current.action({
        type: "start",
        encounterId: encounter.id,
        intentId: encounter.intents[0].id,
      }),
    ).toBeNull();
  });
  expect(s.read().adventure.activeAttemptId).toBeNull();
  expect(s.notify).toHaveBeenCalled();
});
it("surfaces exceptions and persists an explicit guide preference", async () => {
  const s = setup();
  await act(async () => {
    expect(await s.result.current.dismissGuide(true)).toBe(true);
  });
  expect(s.read().adventure.guideDismissed).toBe(true);
  s.update.mockRejectedValueOnce(new Error("档案只读"));
  await act(async () => {
    expect(await s.result.current.dismissGuide(false)).toBe(false);
  });
  expect(s.notify).toHaveBeenCalledWith("档案只读");
  expect(s.read().adventure.guideDismissed).toBe(true);
});
it("opens an explicitly resumed response only after that selection is saved", async () => {
  const s = setup(),
    encounter = adventureEncounters[0];
  await act(async () => {
    await s.result.current.action({
      type: "start",
      encounterId: encounter.id,
      intentId: encounter.intents[0].id,
    });
  });
  const id = s.read().adventure.activeAttemptId!;
  s.refuse();
  await act(async () => {
    expect(await s.result.current.resume(id)).toBe(false);
  });
  expect(s.result.current.open).toBe(false);
  expect(s.result.current.reviewAttemptId).toBeUndefined();
});
it("reopens the saved attempt without replacing its responses or giving a second reward", async () => {
  const s = setup(), encounter = adventureEncounters[0], intent = encounter.intents[0];
  await act(async () => { await s.result.current.action({ type: "start", encounterId: encounter.id, intentId: intent.id }); });
  const id = s.read().adventure.activeAttemptId!;
  await act(async () => { await s.result.current.action({ type: "answer", attemptId: id, value: intent.steps[0].example }); });
  const before = s.read().adventure.attempts[id];
  await act(async () => { expect(await s.result.current.resume(id)).toBe(true); });
  expect(s.result.current.open).toBe(true);
  expect(s.result.current.reviewAttemptId).toBe(id);
  expect(s.read().adventure.attempts[id]).toEqual(before);
  expect(s.read().adventure.sequence).toBe(1);
  expect(s.read().xp).toBe(0);
});
