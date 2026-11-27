import { beforeEach, describe, expect, it } from "vitest";
import { createInitialProgress } from "./engine";
import {
  getLegacyProfileStorageKeys,
  getPreviousProfileStorageKey,
  getProfileStorageKey,
  loadProgress,
  parseProgress,
  saveProgress,
  STORAGE_KEY,
} from "./storage";
import { createPracticeState } from "../practice/engine";
describe("v10 migration isolates old windows", () => {
  beforeEach(() => localStorage.clear());
  it("keeps v9 source bytes and adds no invented practice evidence", () => {
    const current = createInitialProgress();
    const { practice, ...rest } = current;
    const raw = JSON.stringify({ ...rest, version: 9 });
    localStorage.setItem("lingoquest.progress.v9", raw);
    const migrated = loadProgress();
    expect(migrated.version).toBe(12);
    expect(migrated.practice).toBeUndefined();
    saveProgress({ ...migrated, practice: createPracticeState() }, migrated);
    expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
    expect(localStorage.getItem("lingoquest.progress.v9")).toBe(raw);
    localStorage.setItem(
      "lingoquest.progress.v9",
      JSON.stringify({ ...rest, version: 9, name: "Old window" }),
    );
    expect(loadProgress().name).toBe(current.name);
  });
  it("prioritizes v10 and preserves v9 for default and named profiles", () => {
    const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    expect(getProfileStorageKey(id)).toBe(
      `lingoquest.profile.${id}.progress.v12`,
    );
    expect(getPreviousProfileStorageKey(id)).toBe(
      `lingoquest.profile.${id}.progress.v11`,
    );
    expect(getLegacyProfileStorageKeys().slice(0, 3)).toEqual([
      "lingoquest.progress.v11",
      "lingoquest.progress.v10",
      "lingoquest.progress.v9",
    ]);
  });
  it("round trips new empty state and rejects malformed practice", () => {
    const progress = createInitialProgress();
    expect(progress.practice).toEqual(createPracticeState());
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    expect(() =>
      parseProgress(JSON.stringify({ ...progress, practice: {} })),
    ).toThrow();
  });
});
