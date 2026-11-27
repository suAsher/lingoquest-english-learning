import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useConversationSessionUi } from "./useConversationSessionUi";
import type { ConversationAction } from "./types";

vi.mock("./audio", () => ({ stopConversationAudio: vi.fn() }));
afterEach(cleanup);
const draft = (value: string): ConversationAction => ({
  type: "draft",
  sessionId: 1,
  nodeId: "test",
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
    useConversationSessionUi({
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
    useConversationSessionUi({
      onAction,
      onExit: vi.fn(),
      notify: vi.fn(),
      suspended: false,
    }),
  );
  const submission: ConversationAction = {
    type: "submit",
    sessionId: 1,
    nodeId: "test",
    value: "Tea, please.",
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
    useConversationSessionUi({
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

it("waits for external audio storage and its reference before exit or update", async () => {
  let release: () => void = () => {};
  const exit = vi.fn();
  const { result } = renderHook(() =>
    useConversationSessionUi({
      onAction: vi.fn(),
      onExit: exit,
      notify: vi.fn(),
      suspended: false,
    }),
  );
  const waits: Promise<boolean>[] = [];
  act(() => {
    void result.current.run(
      () =>
        new Promise<boolean>((done) => {
          release = () => done(true);
        }),
    );
    window.dispatchEvent(
      new CustomEvent("lingoquest:prepare-update", {
        detail: {
          waitUntil: (pending: Promise<boolean>) => waits.push(pending),
        },
      }),
    );
  });
  let exited = false;
  void result.current.exit().then(() => {
    exited = true;
  });
  await act(async () => {});
  expect(exited).toBe(false);
  expect(exit).not.toHaveBeenCalled();
  await act(async () => release());
  expect(await waits[0]).toBe(true);
  expect(exit).toHaveBeenCalledOnce();
});
it("reports thrown writes and safely retries the original operation", async () => {
  const notify = vi.fn();
  const operation = vi
    .fn()
    .mockRejectedValueOnce(new Error("storage unavailable"))
    .mockResolvedValue(true);
  const { result } = renderHook(() =>
    useConversationSessionUi({
      onAction: vi.fn(),
      onExit: vi.fn(),
      notify,
      suspended: false,
    }),
  );
  await act(async () => {
    expect(await result.current.retry()).toBe(true);
    expect(await result.current.run(operation)).toBe(false);
  });
  expect(notify).toHaveBeenCalled();
  await act(async () => expect(await result.current.retry()).toBe(true));
  expect(operation).toHaveBeenCalledTimes(2);
});

it("ignores a pending rejected operation after unmount and pauses on document hide", async () => {
  let reject: (reason: Error) => void = () => {};
  const notify = vi.fn();
  const { result, unmount } = renderHook(() =>
    useConversationSessionUi({
      onAction: () =>
        new Promise<boolean>((_, fail) => {
          reject = fail;
        }),
      onExit: vi.fn(),
      notify,
      suspended: false,
    }),
  );
  let pending: Promise<boolean> = Promise.resolve(true);
  act(() => {
    pending = result.current.send(draft("final"));
  });
  await act(async () => {});
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current.paused).toBe(true);
  unmount();
  reject(new Error("late failure"));
  expect(await pending).toBe(false);
  expect(notify).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});
it("honors a plain prepare event and blocks retry under suspension", async () => {
  const { result, rerender } = renderHook(
    ({ suspended }) =>
      useConversationSessionUi({
        onAction: vi.fn().mockResolvedValue(false),
        onExit: vi.fn(),
        notify: vi.fn(),
        suspended,
      }),
    { initialProps: { suspended: false } },
  );
  act(() => window.dispatchEvent(new Event("lingoquest:prepare-update")));
  expect(result.current.paused).toBe(true);
  act(() => result.current.resume());
  rerender({ suspended: true });
  fireEventKey();
  await act(async () => expect(await result.current.retry()).toBe(false));
});
function fireEventKey() {
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
}
