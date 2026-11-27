import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CloudSync } from "./cloud-sync";
import { useLearningProgress } from "../hooks/useLearningProgress";
import { createInitialProgress } from "../learning/engine";
import { getProfileStorageKey } from "../learning/storage";
import type { Progress } from "../learning/types";
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("continues learning after cloud retry recovers a failed local save", async () => {
  const id = crypto.randomUUID();
  const profileId = `account-${id}`;
  let remote = {
    revision: 1,
    progress: { ...createInitialProgress(), name: "Original" },
    updatedAt: null,
  };
  const api = vi.fn(
    async (_path: string, options?: { method?: string; body?: unknown }) => {
      if (options?.method === "PUT") {
        const body = options.body as {
          expectedRevision: number;
          progress: Progress;
        };
        remote = {
          ...remote,
          revision: remote.revision + 1,
          progress: body.progress,
        };
      }
      return remote;
    },
  );
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const saved = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    if (detail.profileId === profileId) void sync.change(detail.progress);
  };
  const unsaved = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    if (detail.profileId === profileId) sync.unsaved(detail.progress);
  };
  window.addEventListener("lingoquest:progress-saved", saved);
  window.addEventListener("lingoquest:progress-unsaved", unsaved);
  try {
    const { result } = renderHook(() => useLearningProgress(profileId));
    const quota = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    await act(async () => {
      await result.current.update((current) => ({
        ...current,
        name: "Recovered learning",
      }));
    });
    expect(result.current.canSwitch()).toBe(false);
    quota.mockRestore();
    await act(async () => {
      await sync.retry();
    });
    expect(remote.progress.name).toBe("Recovered learning");
    expect(result.current.saveError).toBeNull();
    expect(result.current.canSwitch()).toBe(true);
    await act(async () => {
      expect(
        await result.current.update((current) => ({
          ...current,
          name: "Next lesson",
        })),
      ).toBe(true);
    });
    expect(result.current.progress.name).toBe("Next lesson");
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(profileId))!).name,
    ).toBe("Next lesson");
  } finally {
    window.removeEventListener("lingoquest:progress-saved", saved);
    window.removeEventListener("lingoquest:progress-unsaved", unsaved);
    sync.dispose();
  }
});
it("preserves a newer unsaved edit when an earlier draft is recovered and ignores other accounts", async () => {
  const profileId = `account-${crypto.randomUUID()}`;
  const original = { ...createInitialProgress(), name: "Original" };
  localStorage.setItem(
    getProfileStorageKey(profileId),
    JSON.stringify(original),
  );
  const { result } = renderHook(() => useLearningProgress(profileId));
  const quota = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new Error("quota");
    });
  await act(async () => {
    await result.current.update((current) => ({
      ...current,
      name: "Newest in memory",
    }));
  });
  quota.mockRestore();
  const recovered = { ...original, name: "Earlier recovery" };
  act(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:progress-recovered", {
        detail: { profileId: "default", progress: recovered },
      }),
    ),
  );
  expect(result.current.progress.name).toBe("Newest in memory");
  localStorage.setItem(
    getProfileStorageKey(profileId),
    JSON.stringify(recovered),
  );
  act(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:progress-recovered", {
        detail: { profileId, progress: recovered },
      }),
    ),
  );
  expect(result.current.progress.name).toBe("Newest in memory");
  expect(result.current.canSwitch()).toBe(false);
  await act(async () => {
    expect(await result.current.retrySave()).toBe(true);
  });
  expect(
    JSON.parse(localStorage.getItem(getProfileStorageKey(profileId))!).name,
  ).toBe("Newest in memory");
  expect(result.current.canSwitch()).toBe(true);
});
