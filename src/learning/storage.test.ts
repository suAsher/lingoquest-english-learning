import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeLesson, createInitialProgress } from "./engine";
import { lessons } from "./curriculum";
import {
  loadProgress,
  loadProgressWithStatus,
  parseProgress,
  saveProgress,
  SaveConflictError,
  STORAGE_KEY,
  MAX_PROGRESS_BYTES,
} from "./storage";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("progress persistence", () => {
  it("returns a fresh progress when no save exists", () => {
    expect(loadProgress()).toEqual(createInitialProgress());
    expect(loadProgressWithStatus().error).toBeNull();
  });
  it("round trips real progress", () => {
    const progress = completeLesson(
      createInitialProgress(),
      lessons[0].id,
      4,
      4,
      new Date(2026, 9, 27),
    );
    saveProgress(progress);
    expect(loadProgress()).toEqual(progress);
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
  });
  it("preserves malformed original save and reports a recoverable warning", () => {
    localStorage.setItem(STORAGE_KEY, "{broken");
    expect(loadProgressWithStatus().progress.xp).toBe(0);
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("{broken");
  });
  it("reports blocked storage reads and throws on writes", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(loadProgressWithStatus().error).toBeTruthy();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => saveProgress(createInitialProgress())).toThrow();
  });
  it.each([
    null,
    [],
    {},
    { ...createInitialProgress(), version: 13 },
    { ...createInitialProgress(), xp: -1 },
    { ...createInitialProgress(), xp: Infinity },
    { ...createInitialProgress(), dailyGoal: 0 },
    { ...createInitialProgress(), name: "<script>".repeat(30) },
    { ...createInitialProgress(), completedLessons: ["unknown"] },
    {
      ...createInitialProgress(),
      history: { "2026-02-31": { xp: 1, lessons: 1, reviews: 0 } },
    },
    {
      ...createInitialProgress(),
      reviews: {
        fake: { wordId: "fake", due: "2026-01-01", interval: 1, streak: 0 },
      },
    },
    { ...createInitialProgress(), completions: { "2026-10-27": ["unknown"] } },
    { ...createInitialProgress(), reviewLog: { "2026-10-27": ["unknown"] } },
  ])("rejects invalid imported data %j", (value) => {
    expect(() => parseProgress(JSON.stringify(value))).toThrow();
  });
  it("rejects malformed JSON and oversized documents", () => {
    expect(() => parseProgress("bad")).toThrow();
    expect(() => parseProgress(" ".repeat(MAX_PROGRESS_BYTES + 1))).toThrow();
  });
  it("uses one UTF-8 byte boundary even when legal JSON contains non-ASCII names", () => {
    const progress = { ...createInitialProgress(), name: "中文🙂" };
    const json = JSON.stringify(progress);
    const size = new TextEncoder().encode(json).byteLength;
    expect(MAX_PROGRESS_BYTES).toBe(8_000_000);
    const atLimit = json + " ".repeat(MAX_PROGRESS_BYTES - size);
    expect(new TextEncoder().encode(atLimit).byteLength).toBe(
      MAX_PROGRESS_BYTES,
    );
    expect(parseProgress(atLimit)).toEqual(progress);
    const tooLarge = atLimit + " ";
    expect(tooLarge.length).toBeLessThan(MAX_PROGRESS_BYTES);
    expect(() => parseProgress(tooLarge)).toThrow("过大");
  });
  it("rejects inconsistent totals, missing learned words, and orphaned daily ledgers", () => {
    const progress = completeLesson(
      createInitialProgress(),
      lessons[0].id,
      4,
      4,
      new Date(2026, 9, 27),
    );
    expect(() =>
      parseProgress(JSON.stringify({ ...progress, xp: 31 })),
    ).toThrow();
    expect(() =>
      parseProgress(JSON.stringify({ ...progress, reviews: {} })),
    ).toThrow();
    expect(() =>
      parseProgress(JSON.stringify({ ...progress, history: {}, xp: 0 })),
    ).toThrow();
    expect(() =>
      parseProgress(JSON.stringify({ ...progress, completions: {} })),
    ).toThrow();
    expect(() =>
      parseProgress(
        JSON.stringify({
          ...createInitialProgress(),
          completedLessons: [lessons[0].id],
        }),
      ),
    ).toThrow();
  });
  it("rejects a stale window save without wiping newer lesson progress", () => {
    const firstWindow = loadProgress();
    const secondWindow = loadProgress();
    const completed = completeLesson(
      firstWindow,
      lessons[0].id,
      4,
      4,
      new Date(2026, 9, 27),
    );
    saveProgress(completed, firstWindow);
    expect(() =>
      saveProgress({ ...secondWindow, dailyGoal: 60 }, secondWindow),
    ).toThrow(SaveConflictError);
    expect(loadProgress()).toEqual(completed);
  });
  it("accepts settings updates based on the latest saved snapshot", () => {
    const fresh = createInitialProgress();
    const completed = completeLesson(
      fresh,
      lessons[0].id,
      4,
      4,
      new Date(2026, 9, 27),
    );
    saveProgress(completed, fresh);
    const latest = loadProgress();
    saveProgress({ ...latest, dailyGoal: 60 }, latest);
    expect(loadProgress()).toEqual({ ...completed, dailyGoal: 60 });
  });
  it("treats a removed save as a conflict when a noninitial snapshot was expected", () => {
    const completed = completeLesson(
      createInitialProgress(),
      lessons[0].id,
      4,
      4,
      new Date(2026, 9, 27),
    );
    expect(() =>
      saveProgress({ ...completed, dailyGoal: 60 }, completed),
    ).toThrow(SaveConflictError);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("allows recovery from a corrupt stored value when starting from fresh fallback state", () => {
    localStorage.setItem(STORAGE_KEY, "{bad");
    const fresh = loadProgress();
    saveProgress({ ...fresh, name: "恢复的旅行者" }, fresh);
    expect(loadProgress().name).toBe("恢复的旅行者");
  });
  it("does not write if the current snapshot cannot be read", () => {
    const writer = vi.spyOn(Storage.prototype, "setItem");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() =>
      saveProgress(createInitialProgress(), createInitialProgress()),
    ).toThrow();
    expect(writer).not.toHaveBeenCalled();
  });
});
