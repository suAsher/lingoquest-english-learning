import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeLesson, createInitialProgress } from "./engine";
import { markClipWatched, submitActivityAnswer } from "./experience";
import { getActivityDefinition } from "./activity-catalog";
import { createProfile } from "./profiles";
import {
  STORAGE_KEY,
  PREVIOUS_V7_STORAGE_KEY,
  PREVIOUS_V6_STORAGE_KEY,
  PREVIOUS_STORAGE_KEY as IMMEDIATE_PREVIOUS_STORAGE_KEY,
  PREVIOUS_V4_STORAGE_KEY as PREVIOUS_STORAGE_KEY,
  PREVIOUS_V3_STORAGE_KEY,
  PREVIOUS_V2_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  getProfileStorageKey,
  getPreviousProfileStorageKey,
  getLegacyProfileStorageKeys,
  isProfileProgressEvent,
  loadProgress,
  loadProgressWithStatus,
  parseProgress,
  saveProgress,
  SaveConflictError,
} from "./storage";

const profile = "11111111-1111-4111-8111-111111111111";
const nextProfile = "22222222-2222-4222-8222-222222222222";
function prior(version: 2 | 3 | 4, name = `原v${version}`) {
  const current = createInitialProgress();
  const { watchedClipIds, ...experience } = current.experience;
  return {
    ...current,
    version,
    name,
    experience:
      version === 4
        ? { ...experience, watchedClipIds: ["coffee"] }
        : experience,
  };
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("retained graded curriculum saves after v9 migration", () => {
  it("isolates canonical v9 from all retained older profile sources", () => {
    expect(createInitialProgress().version).toBe(12);
    expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
    expect(PREVIOUS_STORAGE_KEY).toBe("lingoquest.progress.v4");
    expect(PREVIOUS_V3_STORAGE_KEY).toBe("lingoquest.progress.v3");
    expect(getProfileStorageKey(profile)).toBe(
      `lingoquest.profile.${profile}.progress.v12`,
    );
    expect(getPreviousProfileStorageKey(profile)).toBe(
      `lingoquest.profile.${profile}.progress.v11`,
    );
    expect(getLegacyProfileStorageKeys()).toEqual([
      "lingoquest.progress.v11",
      "lingoquest.progress.v10",
      "lingoquest.progress.v9",
      "lingoquest.progress.v8",
      PREVIOUS_V7_STORAGE_KEY,
      PREVIOUS_V6_STORAGE_KEY,
      IMMEDIATE_PREVIOUS_STORAGE_KEY,
      PREVIOUS_STORAGE_KEY,
      PREVIOUS_V3_STORAGE_KEY,
      PREVIOUS_V2_STORAGE_KEY,
      LEGACY_STORAGE_KEY,
    ]);
    expect(getLegacyProfileStorageKeys(profile)).toEqual(
      [11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map(
        (v) => `lingoquest.profile.${profile}.progress.v${v}`,
      ),
    );
  });
  for (const version of [2, 3, 4] as const) {
    it(`migrates v${version} default and named saves without changing any older bytes`, () => {
      for (const id of ["default", profile]) {
        const key =
          id === "default"
            ? `lingoquest.progress.v${version}`
            : `lingoquest.profile.${id}.progress.v${version}`;
        const raw = JSON.stringify(prior(version));
        localStorage.setItem(key, raw);
        const loaded = loadProgress(id);
        expect(loaded.version).toBe(12);
        expect(loaded.experience.watchedClipIds).toEqual(
          version === 4 ? ["coffee"] : [],
        );
        saveProgress({ ...loaded, name: "继续学" }, loaded, id);
        expect(localStorage.getItem(key)).toBe(raw);
        expect(
          JSON.parse(localStorage.getItem(getProfileStorageKey(id))!).version,
        ).toBe(12);
      }
    });
  }
  it("requires valid watched receipts in v4 and v5 but not v3", () => {
    for (const version of [4, 5]) {
      const { watchedClipIds, ...experience } =
        createInitialProgress().experience;
      expect(() =>
        parseProgress(
          JSON.stringify({ ...createInitialProgress(), version, experience }),
        ),
      ).toThrow();
      expect(() =>
        parseProgress(
          JSON.stringify({
            ...createInitialProgress(),
            version,
            experience: { ...experience, watchedClipIds: ["missing"] },
          }),
        ),
      ).toThrow();
    }
    expect(parseProgress(JSON.stringify(prior(3))).version).toBe(12);
  });
  it("prefers v4 to v3 and never silently falls back from a corrupt higher source", () => {
    localStorage.setItem(PREVIOUS_V3_STORAGE_KEY, JSON.stringify(prior(3)));
    localStorage.setItem(PREVIOUS_STORAGE_KEY, JSON.stringify(prior(4)));
    expect(loadProgress().name).toBe("原v4");
    localStorage.setItem(PREVIOUS_STORAGE_KEY, "{broken-v4");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(PREVIOUS_STORAGE_KEY)).toBe("{broken-v4");
  });
  it("prevents a v4 window from replacing current watched or graded work", () => {
    const raw = JSON.stringify(prior(4));
    localStorage.setItem(PREVIOUS_STORAGE_KEY, raw);
    const loaded = loadProgress();
    saveProgress(markClipWatched(loaded, "plans"), loaded);
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify(prior(4, "旧窗口改名")),
    );
    expect(loadProgress().experience.watchedClipIds).toEqual([
      "coffee",
      "plans",
    ]);
    expect(loadProgress().name).toBe("原v4");
  });
  it("preserves a populated v4 lesson, path session, vocabulary, XP and watched history", () => {
    const date = new Date(2026, 9, 28);
    let progress = completeLesson(createInitialProgress(), "hello", 4, 4, date);
    const course = getActivityDefinition("course:path-introductions")!;
    progress = submitActivityAnswer(
      progress,
      course.id,
      course.questions[0].answers[0],
      date,
    ).progress;
    progress = markClipWatched(progress, "daily-introductions-1");
    const raw = JSON.stringify({ ...progress, version: 4 });
    localStorage.setItem(PREVIOUS_STORAGE_KEY, raw);
    const loaded = loadProgress();
    expect(loaded).toEqual({ ...progress, conversation: undefined });
    const checkpoint = getActivityDefinition("course:checkpoint-foundation")!;
    const continued = submitActivityAnswer(
      loaded,
      checkpoint.id,
      checkpoint.questions[0].answers[0],
      date,
    ).progress;
    saveProgress(continued, loaded);
    expect(loadProgress()).toEqual(continued);
    expect(localStorage.getItem(PREVIOUS_STORAGE_KEY)).toBe(raw);
  });
  it("rejects first-write CAS when a higher legacy source appeared", () => {
    localStorage.setItem(PREVIOUS_V3_STORAGE_KEY, JSON.stringify(prior(3)));
    const loaded = loadProgress();
    localStorage.setItem(PREVIOUS_STORAGE_KEY, JSON.stringify(prior(4)));
    expect(() => saveProgress({ ...loaded, name: "过时写入" }, loaded)).toThrow(
      SaveConflictError,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("recognizes every source for exactly its own learner", () => {
    for (const key of getLegacyProfileStorageKeys(profile))
      expect(isProfileProgressEvent(key, profile)).toBe(true);
    expect(isProfileProgressEvent(PREVIOUS_STORAGE_KEY, profile)).toBe(false);
    expect(
      isProfileProgressEvent(getProfileStorageKey(nextProfile), profile),
    ).toBe(false);
  });
  it("does not assign a profile ID whose retained v4 data already exists", async () => {
    localStorage.setItem(
      `lingoquest.profile.${profile}.progress.v4`,
      JSON.stringify(prior(4)),
    );
    vi.spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(profile)
      .mockReturnValueOnce(nextProfile);
    expect(await createProfile("新的我")).toBe(nextProfile);
    expect(
      localStorage.getItem(`lingoquest.profile.${profile}.progress.v4`),
    ).toBeTruthy();
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(nextProfile))!)
        .version,
    ).toBe(12);
  });
});
