import { beforeEach, describe, expect, it } from "vitest";
import { completeLesson, createInitialProgress } from "./engine";
import {
  getPreviousProfileStorageKey,
  getProfileStorageKey,
  isProfileProgressEvent,
  LEGACY_STORAGE_KEY,
  loadProgress,
  loadProgressWithStatus,
  parseProgress,
  PREVIOUS_STORAGE_KEY,
  PREVIOUS_V2_STORAGE_KEY,
  saveProgress,
  SaveConflictError,
  STORAGE_KEY,
} from "./storage";
const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => localStorage.clear());
const previous = () => ({
  ...completeLesson(createInitialProgress(), "hello", 4, 4),
  version: 2,
  name: "旧版学习者",
});

describe("legacy storage boundary after v8 migration", () => {
  it("uses separate canonical keys and migrates v2 without modifying its original bytes", () => {
    const raw = JSON.stringify(previous());
    localStorage.setItem("lingoquest.progress.v2", raw);
    const loaded = loadProgress();
    expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
    expect(PREVIOUS_V2_STORAGE_KEY).toBe("lingoquest.progress.v2");
    expect(loaded.version).toBe(12);
    expect(loaded.name).toBe("旧版学习者");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    saveProgress({ ...loaded, dailyGoal: 60 }, loaded);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).version).toBe(12);
    expect(localStorage.getItem(PREVIOUS_V2_STORAGE_KEY)).toBe(raw);
  });
  it("retains existing named-profile v2 saves while writing changes into v8", () => {
    const raw = JSON.stringify(previous());
    localStorage.setItem(`lingoquest.profile.${id}.progress.v2`, raw);
    expect(getPreviousProfileStorageKey(id)).toBe(
      `lingoquest.profile.${id}.progress.v11`,
    );
    const loaded = loadProgress(id);
    expect(loaded.version).toBe(12);
    saveProgress({ ...loaded, name: "新版学习者" }, loaded, id);
    expect(loadProgress(id).name).toBe("新版学习者");
    expect(localStorage.getItem(`lingoquest.profile.${id}.progress.v2`)).toBe(
      raw,
    );
    expect(getProfileStorageKey(id)).toBe(
      `lingoquest.profile.${id}.progress.v12`,
    );
  });
  it("always prioritizes canonical v8 and never falls back from its corruption", () => {
    localStorage.setItem("lingoquest.progress.v2", JSON.stringify(previous()));
    saveProgress({ ...createInitialProgress(), name: "新版记录" });
    localStorage.setItem(
      "lingoquest.progress.v2",
      JSON.stringify({ ...previous(), name: "仍打开的旧窗口" }),
    );
    expect(loadProgress().name).toBe("新版记录");
    localStorage.setItem(STORAGE_KEY, "{broken");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("{broken");
  });
  it("migrates v1 through the same canonical key and preserves its source", () => {
    const { experience, ...base } = createInitialProgress();
    const legacy = { ...base, version: 1, name: "最初的我" };
    const raw = JSON.stringify(legacy);
    localStorage.setItem(LEGACY_STORAGE_KEY, raw);
    const loaded = loadProgress();
    expect(loaded.version).toBe(12);
    saveProgress(loaded, loaded);
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe(raw);
    expect(localStorage.getItem(PREVIOUS_STORAGE_KEY)).toBeNull();
    expect(loadProgress().name).toBe("最初的我");
  });
  it("treats v2 as higher priority than v1 before migration", () => {
    const { experience, ...base } = createInitialProgress();
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ ...base, version: 1, name: "v1" }),
    );
    localStorage.setItem("lingoquest.progress.v2", JSON.stringify(previous()));
    expect(loadProgress().name).toBe("旧版学习者");
  });
  it("does not expose other profiles previous saves as synchronization events", () => {
    expect(isProfileProgressEvent(PREVIOUS_STORAGE_KEY, "default")).toBe(true);
    expect(isProfileProgressEvent(getPreviousProfileStorageKey(id), id)).toBe(
      true,
    );
    expect(isProfileProgressEvent(PREVIOUS_STORAGE_KEY, id)).toBe(false);
    expect(
      isProfileProgressEvent(getPreviousProfileStorageKey(id), "default"),
    ).toBe(false);
  });
  it("accepts old v2 backup files but normalizes their in-memory version", () => {
    expect(parseProgress(JSON.stringify(previous()))).toEqual({
      ...previous(),
      version: 12,
      conversation: undefined,
    });
    expect(() =>
      parseProgress(
        JSON.stringify({ ...createInitialProgress(), version: 13 }),
      ),
    ).toThrow();
  });
  it("checks changes to the v2 source before the first canonical write", () => {
    localStorage.setItem(PREVIOUS_V2_STORAGE_KEY, JSON.stringify(previous()));
    const first = loadProgress();
    localStorage.setItem(
      PREVIOUS_V2_STORAGE_KEY,
      JSON.stringify({ ...previous(), name: "另一窗口" }),
    );
    expect(() => saveProgress({ ...first, dailyGoal: 60 }, first)).toThrow(
      SaveConflictError,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("keeps a corrupt v2 source visible instead of silently falling back to v1", () => {
    const { experience, ...base } = createInitialProgress();
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ ...base, version: 1 }),
    );
    localStorage.setItem(PREVIOUS_V2_STORAGE_KEY, "{broken");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(PREVIOUS_V2_STORAGE_KEY)).toBe("{broken");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("rejects a corrupt named v2 record without writing a replacement", () => {
    const key = `lingoquest.profile.${id}.progress.v2`;
    localStorage.setItem(key, "{broken");
    expect(loadProgressWithStatus(id).error).toBeTruthy();
    expect(() =>
      saveProgress(createInitialProgress(), undefined, id),
    ).toThrow();
    expect(localStorage.getItem(key)).toBe("{broken");
    expect(localStorage.getItem(getProfileStorageKey(id))).toBeNull();
  });
});
