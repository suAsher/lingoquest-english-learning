import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { usePracticeSessionUi } from "./usePracticeSessionUi";
import type { PracticeAction } from "./types";

vi.mock("./audio", () => ({ stopPracticeAudio: vi.fn() }));
afterEach(cleanup);
const draft = (value: string): PracticeAction => ({
  type: "draft",
  sessionId: 1,
  stepId: "test",
  value,
});

it("registers the entire pending save queue with the app update barrier", async () => {
  let release: (value: boolean) => void = () => {};
  const onAction = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<boolean>((done) => {
          release = done;
        }),
    )
    .mockResolvedValue(true);
  const { result } = renderHook(() =>
    usePracticeSessionUi({
      onAction,
      onExit: vi.fn(),
      notify: vi.fn(),
      suspended: false,
    }),
  );
  const waits: Promise<boolean>[] = [];
  act(() => {
    void result.current.send(draft("First"));
    void result.current.send(draft("Final full response"));
    window.dispatchEvent(
      new CustomEvent("lingoquest:prepare-update", {
        detail: {
          waitUntil: (promise: Promise<boolean>) => waits.push(promise),
        },
      }),
    );
  });
  expect(waits).toHaveLength(1);
  let settled = false;
  void waits[0].then(() => {
    settled = true;
  });
  await act(async () => {});
  expect(settled).toBe(false);
  expect(onAction).toHaveBeenCalledTimes(1);
  await act(async () => release(true));
  expect(await waits[0]).toBe(true);
  expect(onAction).toHaveBeenLastCalledWith(draft("Final full response"));
  expect(result.current.paused).toBe(true);
  expect(await result.current.send(draft("cannot enter during update"))).toBe(
    false,
  );
});

it("reports a failed queued save to the update barrier and retries the exact failed step", async () => {
  const onAction = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const { result } = renderHook(() =>
    usePracticeSessionUi({
      onAction,
      onExit: vi.fn(),
      notify: vi.fn(),
      suspended: false,
    }),
  );
  const submission: PracticeAction = {
    type: "submit",
    sessionId: 1,
    stepId: "test",
    assessment: "met",
  };
  const waits: Promise<boolean>[] = [];
  act(() => {
    void result.current.send(submission);
    window.dispatchEvent(
      new CustomEvent("lingoquest:prepare-update", {
        detail: {
          waitUntil: (promise: Promise<boolean>) => waits.push(promise),
        },
      }),
    );
  });
  await act(async () => {
    expect(await waits[0]).toBe(false);
  });
  expect(result.current.error).toBe(true);
  await act(async () => {
    expect(await result.current.retry()).toBe(true);
  });
  expect(onAction).toHaveBeenLastCalledWith(submission);
  expect(result.current.error).toBe(false);
  expect(result.current.paused).toBe(false);
});

it("prevents actions and exit while another modal suspends the session", async () => {
  const onAction = vi.fn(),
    onExit = vi.fn();
  const { result } = renderHook(() =>
    usePracticeSessionUi({
      onAction,
      onExit,
      notify: vi.fn(),
      suspended: true,
    }),
  );
  await act(async () => {
    expect(await result.current.send(draft("blocked"))).toBe(false);
    await result.current.exit();
  });
  expect(onAction).not.toHaveBeenCalled();
  expect(onExit).not.toHaveBeenCalled();
});
