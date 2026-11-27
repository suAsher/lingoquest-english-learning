import { beforeEach, describe, expect, it } from "vitest";
import { createInitialProgress } from "./engine";
import {
  markClipWatched,
  setLastClip,
  submitActivityAnswer,
} from "./experience";
import { allClips } from "./content-registry";
import {
  getLegacyProfileStorageKeys,
  getProfileStorageKey,
  getPreviousProfileStorageKey,
  loadProgress,
  loadProgressWithStatus,
  parseProgress,
  saveProgress,
  STORAGE_KEY,
  PREVIOUS_V7_STORAGE_KEY,
  PREVIOUS_V6_STORAGE_KEY,
  PREVIOUS_STORAGE_KEY as IMMEDIATE_PREVIOUS_STORAGE_KEY,
  PREVIOUS_V4_STORAGE_KEY as PREVIOUS_STORAGE_KEY,
  PREVIOUS_V3_STORAGE_KEY,
  PREVIOUS_V2_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  isProfileProgressEvent,
  SaveConflictError,
} from "./storage";
const profile = "11111111-1111-4111-8111-111111111111";
beforeEach(() => localStorage.clear());
function old(version: 2 | 3, name = "旧记录") {
  const current = createInitialProgress();
  const { watchedClipIds, ...experience } = current.experience;
  return { ...current, version, name, experience };
}
describe("feed progress boundary through v9 migration", () => {
  it("uses isolated canonical keys and ordered read-only old sources", () => {
    expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
    expect(PREVIOUS_STORAGE_KEY).toBe("lingoquest.progress.v4");
    expect(PREVIOUS_V2_STORAGE_KEY).toBe("lingoquest.progress.v2");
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
    expect(getLegacyProfileStorageKeys(profile)).toEqual([
      `lingoquest.profile.${profile}.progress.v11`,
      `lingoquest.profile.${profile}.progress.v10`,
      `lingoquest.profile.${profile}.progress.v9`,
      `lingoquest.profile.${profile}.progress.v8`,
      `lingoquest.profile.${profile}.progress.v7`,
      `lingoquest.profile.${profile}.progress.v6`,
      `lingoquest.profile.${profile}.progress.v5`,
      `lingoquest.profile.${profile}.progress.v4`,
      `lingoquest.profile.${profile}.progress.v3`,
      `lingoquest.profile.${profile}.progress.v2`,
    ]);
  });
  for (const version of [2, 3] as const)
    it(`migrates default and named v${version} saves without touching source bytes`, () => {
      for (const id of ["default", profile]) {
        const key =
          id === "default"
            ? `lingoquest.progress.v${version}`
            : `lingoquest.profile.${id}.progress.v${version}`;
        const raw = JSON.stringify(old(version));
        localStorage.setItem(key, raw);
        const progress = loadProgress(id);
        expect(progress.version).toBe(12);
        expect(progress.experience.watchedClipIds).toEqual([]);
        saveProgress({ ...progress, name: "继续学习" }, progress, id);
        expect(localStorage.getItem(key)).toBe(raw);
        expect(
          JSON.parse(localStorage.getItem(getProfileStorageKey(id))!).version,
        ).toBe(12);
      }
    });
  it("prioritizes v3 over v2 and never hides a corrupt higher-priority source", () => {
    localStorage.setItem(PREVIOUS_V2_STORAGE_KEY, JSON.stringify(old(2, "v2")));
    localStorage.setItem(PREVIOUS_V3_STORAGE_KEY, JSON.stringify(old(3, "v3")));
    expect(loadProgress().name).toBe("v3");
    localStorage.setItem(PREVIOUS_V3_STORAGE_KEY, "{bad");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(PREVIOUS_V3_STORAGE_KEY)).toBe("{bad");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("preserves canonical progress despite an old window writing its source later", () => {
    localStorage.setItem(PREVIOUS_STORAGE_KEY, JSON.stringify(old(3)));
    const initial = loadProgress();
    const next = markClipWatched(initial, "coffee");
    saveProgress(next, initial);
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify(old(3, "旧窗口的新写入")),
    );
    expect(loadProgress().experience.watchedClipIds).toEqual(["coffee"]);
    expect(loadProgress().name).toBe("旧记录");
  });
  it("protects first-write CAS across old source changes", () => {
    localStorage.setItem(PREVIOUS_V2_STORAGE_KEY, JSON.stringify(old(2)));
    const initial = loadProgress();
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify(old(3, "新的来源")),
    );
    expect(() => saveProgress({ ...initial, name: "过期" }, initial)).toThrow(
      SaveConflictError,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("recognizes only this learner legacy synchronization keys", () => {
    for (const key of getLegacyProfileStorageKeys(profile))
      expect(isProfileProgressEvent(key, profile)).toBe(true);
    expect(isProfileProgressEvent(PREVIOUS_STORAGE_KEY, profile)).toBe(false);
    expect(
      isProfileProgressEvent(getLegacyProfileStorageKeys(profile)[1]),
    ).toBe(false);
  });
  it("records watched clips immutably and idempotently without learning rewards", () => {
    const initial = createInitialProgress();
    const next = markClipWatched(initial, "coffee");
    expect(initial.experience.watchedClipIds).toEqual([]);
    expect(next.experience.watchedClipIds).toEqual(["coffee"]);
    expect(next.xp).toBe(0);
    expect(next.history).toEqual({});
    expect(next.experience.completedActivities).toEqual([]);
    expect(next.reviews).toEqual({});
    expect(markClipWatched(next, "coffee")).toBe(next);
    expect(() => markClipWatched(next, "invented")).toThrow();
    expect(parseProgress(JSON.stringify(next))).toEqual(next);
  });
  it("validates watched IDs without accepting duplicate, unknown or missing lists in v4", () => {
    const initial = createInitialProgress();
    for (const watchedClipIds of [
      ["coffee", "coffee"],
      ["invented"],
      null,
      undefined,
      "coffee",
    ]) {
      expect(() =>
        parseProgress(
          JSON.stringify({
            ...initial,
            experience: { ...initial.experience, watchedClipIds },
          }),
        ),
      ).toThrow();
    }
    const prior = {
      ...old(3),
      experience: { ...old(3).experience, watchedClipIds: ["invented"] },
    };
    expect(
      parseProgress(JSON.stringify(prior)).experience.watchedClipIds,
    ).toEqual([]);
  });
  it("registers all expanded clip IDs and keeps their challenge rewards deduplicated", () => {
    expect(allClips).toHaveLength(84);
    expect(new Set(allClips.map((c) => c.id)).size).toBe(84);
    for (const clip of [
      allClips.find((c) => c.id.startsWith("daily-"))!,
      allClips.at(-1)!,
    ]) {
      const initial = createInitialProgress();
      const viewed = setLastClip(markClipWatched(initial, clip.id), clip.id);
      const result = submitActivityAnswer(
        viewed,
        `clip:${clip.id}`,
        clip.challenge.answer,
      );
      expect(result.awardedXP).toBe(10);
      expect(result.progress.reviews[clip.phraseId]).toBeTruthy();
      expect(parseProgress(JSON.stringify(result.progress))).toEqual(
        result.progress,
      );
      expect(
        submitActivityAnswer(
          result.progress,
          `clip:${clip.id}`,
          clip.challenge.answer,
        ).awardedXP,
      ).toBe(0);
    }
  });
});
