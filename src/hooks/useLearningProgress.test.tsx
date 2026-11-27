import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLearningProgress } from "./useLearningProgress";
import { createInitialProgress } from "../learning/engine";
import {
  getProfileStorageKey,
  STORAGE_KEY,
  saveProgress,
  PREVIOUS_V4_STORAGE_KEY as PREVIOUS_STORAGE_KEY,
  PREVIOUS_V3_STORAGE_KEY,
} from "../learning/storage";

const one = "11111111-1111-4111-8111-111111111111";
const two = "22222222-2222-4222-8222-222222222222";
const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (originalLocks) Object.defineProperty(navigator, "locks", originalLocks);
  else Reflect.deleteProperty(navigator, "locks");
});

function seed(id: string, name: string) {
  localStorage.setItem(
    getProfileStorageKey(id),
    JSON.stringify({ ...createInitialProgress(), name }),
  );
}
function changed(key: string) {
  window.dispatchEvent(new StorageEvent("storage", { key }));
}

describe("profile-scoped learning state", () => {
  it("keeps default learning in the existing key", async () => {
    const { result } = renderHook(() => useLearningProgress("default"));
    await act(async () => {
      await result.current.update((p) => ({ ...p, name: "原来的我" }));
    });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).name).toBe(
      "原来的我",
    );
    expect(result.current.canSwitch()).toBe(true);
  });
  it("ignores another learner events and synchronizes its own profile only", () => {
    seed(one, "小树");
    seed(two, "小海");
    const { result } = renderHook(() => useLearningProgress(one));
    seed(two, "另一位");
    act(() => changed(getProfileStorageKey(two)));
    expect(result.current.progress.name).toBe("小树");
    seed(one, "更新的小树");
    act(() => changed(getProfileStorageKey(one)));
    expect(result.current.progress.name).toBe("更新的小树");
  });
  it("preserves failed in-memory progress and blocks switching until a successful retry", async () => {
    const { result } = renderHook(() => useLearningProgress("default"));
    const fail = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    await act(async () => {
      await result.current.update((p) => ({ ...p, name: "待保存" }));
    });
    expect(result.current.progress.name).toBe("待保存");
    expect(result.current.canSwitch()).toBe(false);
    expect(result.current.saveError).toBeTruthy();
    fail.mockRestore();
    await act(async () => {
      await result.current.retrySave();
    });
    expect(result.current.canSwitch()).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).name).toBe("待保存");
  });
  it("never commits a queued callback after its learning tree is unmounted", async () => {
    seed(one, "小树");
    let run: (() => void) | undefined;
    const request = vi.fn(
      (_key: string, callback: () => boolean) =>
        new Promise<boolean>((resolve) => {
          run = () => resolve(callback());
        }),
    );
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: { request },
    });
    const { result, unmount } = renderHook(() => useLearningProgress(one));
    const pending = result.current.update((p) => ({ ...p, name: "过期回调" }));
    unmount();
    run!();
    expect(await pending).toBe(false);
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(one))!).name,
    ).toBe("小树");
    expect(request.mock.calls[0][0]).toContain(one);
  });
  it("merges queued functional edits within the selected learner", async () => {
    const runs: Array<() => void> = [];
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_key: string, callback: () => boolean) =>
          new Promise<boolean>((resolve) => {
            runs.push(() => resolve(callback()));
          }),
      },
    });
    const { result } = renderHook(() => useLearningProgress("default"));
    const first = result.current.update((p) => ({ ...p, name: "小树" }));
    const second = result.current.update((p) => ({ ...p, dailyGoal: 60 }));
    await act(async () => {
      runs[0]();
      await first;
      runs[1]();
      await second;
    });
    expect(result.current.progress.name).toBe("小树");
    expect(result.current.progress.dailyGoal).toBe(60);
  });
  it("does not discard unsaved changes when another window saves", async () => {
    const { result } = renderHook(() => useLearningProgress("default"));
    const fail = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    await act(async () => {
      await result.current.update((p) => ({ ...p, name: "内存记录" }));
    });
    fail.mockRestore();
    saveProgress({ ...createInitialProgress(), name: "另一窗口" });
    act(() => changed(STORAGE_KEY));
    await act(async () => {
      expect(await result.current.retrySave()).toBe(false);
    });
    expect(result.current.progress.name).toBe("内存记录");
    expect(result.current.canSwitch()).toBe(false);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).name).toBe(
      "另一窗口",
    );
  });
  it("refreshes a clean stale window after a conflict without overwriting newer work", async () => {
    const { result } = renderHook(() => useLearningProgress("default"));
    saveProgress({ ...createInitialProgress(), name: "另一窗口的新记录" });
    await act(async () => {
      expect(
        await result.current.update({
          ...result.current.progress,
          name: "旧窗口",
        }),
      ).toBe(false);
    });
    expect(result.current.progress.name).toBe("另一窗口的新记录");
    expect(result.current.notice).toContain("另一个窗口");
    expect(result.current.canSwitch()).toBe(true);
  });
  it("keeps valid in-memory work when an external save becomes unreadable", async () => {
    seed("default", "保留的我");
    const { result } = renderHook(() => useLearningProgress("default"));
    localStorage.setItem(STORAGE_KEY, "{broken");
    act(() => changed(STORAGE_KEY));
    expect(result.current.progress.name).toBe("保留的我");
    expect(result.current.notice).toContain("无法读取");
    await act(async () => {
      expect(
        await result.current.update({
          ...result.current.progress,
          dailyGoal: 60,
        }),
      ).toBe(false);
    });
    expect(result.current.saveError).toContain("无法读取");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("{broken");
  });
  it("does not let old v1 events replace an existing v2 learner", () => {
    seed("default", "当前的我");
    const { result } = renderHook(() => useLearningProgress("default"));
    seed("default", "稍后的我");
    act(() => changed("lingoquest.progress.v1"));
    expect(result.current.progress.name).toBe("当前的我");
    act(() => changed(STORAGE_KEY));
    expect(result.current.progress.name).toBe("稍后的我");
  });
  it("ignores older v2 writes once a canonical current save exists", () => {
    seed("default", "当前版本");
    const { result } = renderHook(() => useLearningProgress("default"));
    seed("default", "待同步的新记录");
    act(() => changed("lingoquest.progress.v2"));
    expect(result.current.progress.name).toBe("当前版本");
    act(() => changed(STORAGE_KEY));
    expect(result.current.progress.name).toBe("待同步的新记录");
  });
  it("ignores a v4 window's event while canonical v6 is active", () => {
    seed("default", "进阶学习中的我");
    const { result } = renderHook(() => useLearningProgress("default"));
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify({
        ...createInitialProgress(),
        version: 4,
        name: "旧窗口",
      }),
    );
    act(() => changed(PREVIOUS_STORAGE_KEY));
    expect(result.current.progress.name).toBe("进阶学习中的我");
    expect(result.current.progress.version).toBe(12);
  });
  it("keeps a migrated v4 source ahead of a v3 storage event", () => {
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify({
        ...createInitialProgress(),
        version: 4,
        name: "原来v4",
      }),
    );
    const { result } = renderHook(() => useLearningProgress("default"));
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify({
        ...createInitialProgress(),
        version: 4,
        name: "稍后的v4",
      }),
    );
    act(() => changed(PREVIOUS_V3_STORAGE_KEY));
    expect(result.current.progress.name).toBe("原来v4");
    act(() => changed(PREVIOUS_STORAGE_KEY));
    expect(result.current.progress.name).toBe("稍后的v4");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
