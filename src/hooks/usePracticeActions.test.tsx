import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyPracticeToProgress } from "../practice/bridge";
import { usePracticeActions } from "./usePracticeActions";

afterEach(cleanup);
it("opens only a successfully persisted new session and keeps failed starts closed", async () => {
  const progress = createInitialProgress();
  const notify = vi.fn();
  const update = vi.fn().mockRejectedValueOnce(new Error("quota")).mockResolvedValueOnce(false)
    .mockImplementation(async change => { change(progress); return true; });
  const { result } = renderHook(() => usePracticeActions({ progress, notify, update }));
  await act(async () => { await result.current.start(); });
  expect(result.current.open).toBe(false);
  expect(notify).toHaveBeenCalledWith("quota");
  await act(async () => { await result.current.start(); });
  expect(result.current.open).toBe(false);
  await act(async () => { await result.current.start("introductions", "full"); });
  expect(result.current.open).toBe(true);
  act(() => result.current.close());
  expect(result.current.open).toBe(false);
});

it("resumes the unfinished session instead of silently overwriting another unit", async () => {
  const progress = applyPracticeToProgress(createInitialProgress(), { type: "start", unitId: "introductions" });
  const update = vi.fn(), notify = vi.fn();
  const { result } = renderHook(() => usePracticeActions({ progress, update, notify }));
  await act(async () => { await result.current.start("drinks"); });
  expect(result.current.open).toBe(true);
  expect(update).not.toHaveBeenCalled();
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("上次"));
});

it("does not open an old result when a start produces no session", async () => {
  const progress = createInitialProgress();
  const update = vi.fn(async change => { change(progress); return true; });
  const { result } = renderHook(() => usePracticeActions({ progress, update, notify: vi.fn() }));
  await act(async () => { await result.current.start("unknown-unit"); });
  expect(result.current.open).toBe(false);
});

it("blocks duplicate persistence calls while one action is in flight", async () => {
  let finish!: (value: boolean) => void;
  const update = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; }));
  const { result } = renderHook(() => usePracticeActions({ progress: createInitialProgress(), update, notify: vi.fn() }));
  let first!: Promise<boolean>;
  act(() => { first = result.current.action({ type: "expose", phraseId: "expr-coffee" }); });
  await expect(result.current.action({ type: "expose", phraseId: "expr-coffee" })).resolves.toBe(false);
  finish(true);
  await expect(first).resolves.toBe(true);
  expect(update).toHaveBeenCalledTimes(1);
});
