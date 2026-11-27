import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyCoachToProgress } from "../coach/bridge";
import { useCoachActions } from "./useCoachActions";

afterEach(cleanup);
it("opens expression practice only after a new session has been saved", async () => {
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
    useCoachActions({ progress, update, notify }),
  );
  await act(async () => {
    await result.current.start("request");
  });
  expect(result.current.open).toBe(false);
  await act(async () => {
    await result.current.start("request");
  });
  expect(notify).toHaveBeenCalledWith("quota");
  await act(async () => {
    await result.current.start("request");
  });
  expect(result.current.open).toBe(true);
  act(() => result.current.close());
  expect(result.current.open).toBe(false);
});
it("resumes the existing expression draft without replacing it", async () => {
  const progress = applyCoachToProgress(createInitialProgress(), {
    type: "start",
    expressionId: "request",
  });
  const update = vi.fn(),
    notify = vi.fn();
  const { result } = renderHook(() =>
    useCoachActions({ progress, update, notify }),
  );
  await act(async () => {
    await result.current.start("clarify");
  });
  expect(result.current.open).toBe(true);
  expect(update).not.toHaveBeenCalled();
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("上次"));
});
it("serializes persistence and saves a daily time preference without opening a lesson", async () => {
  let release!: (ok: boolean) => void;
  const update = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        release = resolve;
      }),
  );
  const { result } = renderHook(() =>
    useCoachActions({
      progress: createInitialProgress(),
      update,
      notify: vi.fn(),
    }),
  );
  let pending!: Promise<boolean>;
  act(() => {
    pending = result.current.minutes(20);
  });
  await expect(
    result.current.action({ type: "minutes", value: 2 }),
  ).resolves.toBe(false);
  release(true);
  await expect(pending).resolves.toBe(true);
  expect(result.current.open).toBe(false);
  expect(update).toHaveBeenCalledOnce();
});
