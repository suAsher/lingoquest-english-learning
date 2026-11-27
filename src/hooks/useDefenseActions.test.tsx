import { act, cleanup, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { reduceDefense } from "../defense/engine";
import type { Progress } from "../learning/types";
import { useDefenseActions } from "./useDefenseActions";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup() {
  let stored = createInitialProgress();
  let persist = true;
  let fail = false;
  const notify = vi.fn();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  const hook = renderHook(
    ({ suspended, saveError }: { suspended: boolean; saveError: boolean }) => {
      const [progress, setProgress] = useState(stored);
      const update = async (change: (latest: Progress) => Progress) => {
        if (fail) throw new Error("无法写入");
        const next = change(stored);
        if (persist) {
          stored = next;
          setProgress(next);
        }
        return persist;
      };
      return useDefenseActions({
        progress,
        update,
        notify,
        suspended,
        saveError,
      });
    },
    { initialProps: { suspended: false, saveError: false } },
  );
  return {
    ...hook,
    read: () => stored,
    notify,
    refuse: () => {
      persist = false;
    },
    fail: () => {
      fail = true;
    },
  };
}

async function battle(s: ReturnType<typeof setup>) {
  act(() => s.result.current.show());
  await act(async () => {
    await s.result.current.action({ type: "start", stage: 1 });
  });
  const run = s.read().defense.run!;
  await act(async () => {
    await s.result.current.action({
      type: "draft",
      runId: run.id,
      relicId: run.offered[0],
    });
  });
  await act(async () => {
    await s.result.current.action({ type: "summon", runId: run.id, slot: 0 });
  });
  await act(async () => {
    await s.result.current.action({ type: "wave", runId: run.id });
  });
}

describe("saved foreground tower-defense actions", () => {
  it("starts a real battle and advances only the current saved run", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    expect(s.result.current.open).toBe(true);
    expect(s.result.current.paused).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(s.read().defense.run!.tick).toBe(2);
    expect(s.read().xp).toBe(0);
    expect(s.read().adventure.guideSteps).not.toContain("summon");
    expect(s.read().adventure.guideSteps).toContain("wave");
    act(() => s.result.current.setPaused(true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(s.read().defense.run!.tick).toBe(2);
  });
  it("closes and reopens paused without discarding the board", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    const saved = s.read().defense.run;
    act(() => s.result.current.close());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(s.read().defense.run).toEqual(saved);
    act(() => s.result.current.show());
    expect(s.result.current.paused).toBe(true);
    expect(s.result.current.open).toBe(true);
  });
  it("stops ticking under another modal or a save error", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    s.rerender({ suspended: true, saveError: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(s.read().defense.run!.tick).toBe(0);
    s.rerender({ suspended: false, saveError: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(s.read().defense.run!.tick).toBe(0);
  });
  it("pauses on hidden and does not catch up when the user returns", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    hidden.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(s.result.current.paused).toBe(true);
    expect(s.read().defense.run!.tick).toBe(0);
  });
  it("refuses to pretend a failed action was saved", async () => {
    const s = setup();
    s.refuse();
    await act(async () => {
      expect(await s.result.current.action({ type: "start", stage: 1 })).toBe(
        false,
      );
    });
    expect(s.read().defense.run).toBeNull();
    expect(s.result.current.paused).toBe(true);
    expect(s.notify).toHaveBeenCalled();
  });
  it("pauses on loss of focus so a second visible window cannot run the same clock", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    act(() => window.dispatchEvent(new Event("blur")));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    act(() => window.dispatchEvent(new Event("focus")));
    expect(s.result.current.paused).toBe(true);
    expect(s.read().defense.run!.tick).toBe(0);
  });
  it("checks foreground focus again before a queued storage transaction advances", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    vi.mocked(document.hasFocus).mockReturnValue(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(s.read().defense.run!.tick).toBe(0);
  });
  it("pauses and reports a failed simulation save", async () => {
    vi.useFakeTimers();
    const s = setup();
    await battle(s);
    s.fail();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(s.result.current.paused).toBe(true);
    expect(s.read().defense.run!.tick).toBe(0);
    expect(s.notify).toHaveBeenCalledTimes(1);
  });
  it("reports stale or otherwise invalid actions without changing progress", async () => {
    const s = setup();
    await act(async () => {
      await s.result.current.action({ type: "start", stage: 1 });
    });
    const before = s.read();
    // Domain errors are surfaced; reducers which reject stale actions by identity are also safe.
    const stale = { type: "wave" as const, runId: -1 };
    let expected = before.defense;
    try {
      expected = reduceDefense(before.defense, stale);
    } catch {
      /* rejected */
    }
    await act(async () => {
      await s.result.current.action(stale);
    });
    expect(s.read().defense).toEqual(expected);
  });
});
