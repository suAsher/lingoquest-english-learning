import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyConversationToProgress } from "../conversation/bridge";
import { useConversationActions } from "./useConversationActions";

afterEach(cleanup);
it("opens only a new persisted conversation and refuses an early followup", async () => {
  const progress = createInitialProgress(),
    notify = vi.fn();
  const update = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockRejectedValueOnce(new Error("quota"))
    .mockImplementation(async (change) => {
      change(progress);
      return true;
    });
  const { result } = renderHook(() =>
    useConversationActions({ progress, update, notify }),
  );
  await act(async () => {
    await result.current.start("cafe", "practice");
  });
  expect(result.current.open).toBe(false);
  await act(async () => {
    await result.current.start("cafe", "practice");
  });
  expect(notify).toHaveBeenCalledWith("quota");
  await act(async () => {
    await result.current.start("cafe", "followup");
  });
  expect(result.current.open).toBe(false);
  await act(async () => {
    await result.current.start("cafe", "practice");
  });
  expect(result.current.open).toBe(true);
  act(() => result.current.close());
  expect(result.current.open).toBe(false);
});
it("resumes an unfinished conversation rather than replacing the carried choices", async () => {
  const progress = applyConversationToProgress(createInitialProgress(), {
    type: "start",
    scenarioId: "cafe",
    kind: "practice",
  });
  const update = vi.fn(),
    notify = vi.fn();
  const { result } = renderHook(() =>
    useConversationActions({ progress, update, notify }),
  );
  await act(async () => {
    await result.current.start("directions", "baseline");
  });
  expect(result.current.open).toBe(true);
  expect(update).not.toHaveBeenCalled();
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("上次"));
});
it("does not send duplicate writes while persistence is pending", async () => {
  let release!: (ok: boolean) => void;
  const update = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        release = resolve;
      }),
  );
  const { result } = renderHook(() =>
    useConversationActions({
      progress: createInitialProgress(),
      update,
      notify: vi.fn(),
    }),
  );
  let pending!: Promise<boolean>;
  act(() => {
    pending = result.current.action({
      type: "start",
      scenarioId: "cafe",
      kind: "practice",
    });
  });
  await expect(
    result.current.action({
      type: "start",
      scenarioId: "cafe",
      kind: "practice",
    }),
  ).resolves.toBe(false);
  release(false);
  await expect(pending).resolves.toBe(false);
  expect(update).toHaveBeenCalledTimes(1);
});
