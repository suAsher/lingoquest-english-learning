import { beforeEach, describe, expect, it } from "vitest";
import { completeLesson, createInitialProgress } from "./engine";
import {
  loadProgressWithStatus,
  parseProgress,
  saveProgress,
  SaveConflictError,
  STORAGE_KEY,
} from "./storage";

const legacyKey = "lingoquest.progress.v1";
const newKey = "lingoquest.progress.v12";
const date = new Date(2026, 9, 27);

function legacySave() {
  const completed = completeLesson(
    createInitialProgress(),
    "hello",
    4,
    4,
    date,
  );
  const { experience: _experience, ...rest } = completed as typeof completed & {
    experience?: unknown;
  };
  return {
    ...rest,
    version: 1,
    history: Object.fromEntries(
      Object.entries(completed.history).map(([day, stats]) => [
        day,
        { xp: stats.xp, lessons: stats.lessons, reviews: stats.reviews },
      ]),
    ),
  };
}

beforeEach(() => localStorage.clear());

describe("v8 save migration", () => {
  it("starts v8 progress under a separate storage key", () => {
    expect(createInitialProgress().version).toBe(12);
    expect(STORAGE_KEY).toBe(newKey);
  });
  it("migrates a valid v1 save in memory and leaves its bytes untouched", () => {
    const raw = JSON.stringify(legacySave());
    localStorage.setItem(legacyKey, raw);
    const loaded = loadProgressWithStatus();
    expect(loaded.error).toBeNull();
    expect(loaded.progress.version).toBe(12);
    expect(loaded.progress.xp).toBe(30);
    expect(loaded.progress.completedLessons).toEqual(["hello"]);
    expect(localStorage.getItem(legacyKey)).toBe(raw);
    expect(localStorage.getItem(newKey)).toBeNull();
    saveProgress({ ...loaded.progress, dailyGoal: 60 }, loaded.progress);
    expect(JSON.parse(localStorage.getItem(newKey)!).xp).toBe(30);
    expect(localStorage.getItem(legacyKey)).toBe(raw);
  });
  it("prefers the canonical save and never falls back silently when it is corrupted", () => {
    localStorage.setItem(legacyKey, JSON.stringify(legacySave()));
    localStorage.setItem(newKey, "{broken");
    const loaded = loadProgressWithStatus();
    expect(loaded.error).toBeTruthy();
    expect(loaded.progress.xp).toBe(0);
    expect(localStorage.getItem(newKey)).toBe("{broken");
  });
  it("accepts legacy exported backups and rejects invalid legacy rewards", () => {
    expect(parseProgress(JSON.stringify(legacySave())).version).toBe(12);
    expect(() =>
      parseProgress(JSON.stringify({ ...legacySave(), xp: 999 })),
    ).toThrow();
  });
  it("does not let an old v1 window change a saved canonical snapshot", () => {
    const raw = JSON.stringify(legacySave());
    localStorage.setItem(legacyKey, raw);
    const migrated = loadProgressWithStatus().progress;
    saveProgress({ ...migrated, name: "新版旅行者" }, migrated);
    localStorage.setItem(
      legacyKey,
      JSON.stringify({ ...legacySave(), name: "旧窗口" }),
    );
    expect(loadProgressWithStatus().progress.name).toBe("新版旅行者");
  });
  it("checks the latest legacy snapshot before the first canonical write", () => {
    localStorage.setItem(legacyKey, JSON.stringify(legacySave()));
    const migrated = loadProgressWithStatus().progress;
    localStorage.setItem(
      legacyKey,
      JSON.stringify({ ...legacySave(), name: "另一窗口" }),
    );
    expect(() =>
      saveProgress({ ...migrated, dailyGoal: 60 }, migrated),
    ).toThrow(SaveConflictError);
    expect(localStorage.getItem(newKey)).toBeNull();
    expect(loadProgressWithStatus().progress.name).toBe("另一窗口");
  });
});
