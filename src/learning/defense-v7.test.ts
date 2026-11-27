import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "./engine";
import { startGame } from "../games/engine";
import { createProfile } from "./profiles";
import { reduceDefense } from "../defense/engine";
import { createInitialDefense } from "../defense/defaults";
import {
  STORAGE_KEY,
  getLegacyProfileStorageKeys,
  getPreviousProfileStorageKey,
  getProfileStorageKey,
  loadProgress,
  loadProgressWithStatus,
  parseProgress,
  saveProgress,
  SaveConflictError,
} from "./storage";

const profile = "11111111-1111-4111-8111-111111111111";
const freshProfile = "22222222-2222-4222-8222-222222222222";
const previousKey = "lingoquest.progress.v6";
function oldSix() {
  const current = startGame(
    createInitialProgress(),
    "build",
    {},
    new Date(2026, 9, 28),
  );
  const { defense: _defense, ...old } = current;
  return { ...old, version: 6 };
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("defense v7 persistence boundary", () => {
  it("isolates the new canonical save and reads every old source in order", () => {
    expect(createInitialProgress().version).toBe(12);
    expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
    expect(getProfileStorageKey(profile)).toBe(
      `lingoquest.profile.${profile}.progress.v12`,
    );
    expect(getPreviousProfileStorageKey()).toBe("lingoquest.progress.v11");
    expect(getPreviousProfileStorageKey(profile)).toBe(
      `lingoquest.profile.${profile}.progress.v11`,
    );
    expect(getLegacyProfileStorageKeys()).toEqual(
      [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(
        (v) => `lingoquest.progress.v${v}`,
      ),
    );
    expect(getLegacyProfileStorageKeys(profile)).toEqual(
      [11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map(
        (v) => `lingoquest.profile.${profile}.progress.v${v}`,
      ),
    );
  });
  it("initializes independent game resources with no invented English XP or mastery", () => {
    const a = createInitialProgress(),
      b = createInitialProgress();
    expect(a.defense).toEqual(createInitialDefense());
    expect(a.defense).not.toBe(b.defense);
    expect(a.defense.upgrades).not.toBe(b.defense.upgrades);
    expect(a.xp).toBe(0);
    expect(a.history).toEqual({});
    expect(a.reviews).toEqual({});
  });
  it("migrates populated v6 default and named profiles preserving every old byte", () => {
    for (const id of ["default", profile]) {
      const key =
        id === "default" ? previousKey : `lingoquest.profile.${id}.progress.v6`;
      const raw = JSON.stringify(oldSix());
      localStorage.setItem(key, raw);
      const loaded = loadProgress(id);
      expect(loaded.version).toBe(12);
      expect(loaded.games).toEqual(oldSix().games);
      expect(loaded.defense.run).toBeNull();
      expect(loaded.xp).toBe(0);
      saveProgress({ ...loaded, name: "守城冒险者" }, loaded, id);
      expect(localStorage.getItem(key)).toBe(raw);
      expect(loadProgress(id).name).toBe("守城冒险者");
    }
  });
  it("requires valid defense state in v7 backups but accepts v6 without it", () => {
    expect(parseProgress(JSON.stringify(oldSix())).version).toBe(12);
    const { defense: _defense, ...without } = createInitialProgress();
    expect(() => parseProgress(JSON.stringify(without))).toThrow();
    for (const defense of [
      null,
      [],
      {},
      { ...createInitialProgress().defense, shards: -1 },
    ])
      expect(() =>
        parseProgress(JSON.stringify({ ...createInitialProgress(), defense })),
      ).toThrow();
    expect(parseProgress(JSON.stringify(createInitialProgress()))).toEqual(
      createInitialProgress(),
    );
  });
  it("preserves canonical v8 when an older v6 window writes again", () => {
    localStorage.setItem(previousKey, JSON.stringify(oldSix()));
    const first = loadProgress();
    saveProgress({ ...first, name: "新版守城记录" }, first);
    localStorage.setItem(
      previousKey,
      JSON.stringify({ ...oldSix(), name: "旧窗口" }),
    );
    expect(loadProgress().name).toBe("新版守城记录");
  });
  it("checks the latest v6 snapshot before a first v8 transaction", () => {
    localStorage.setItem(previousKey, JSON.stringify(oldSix()));
    const first = loadProgress();
    localStorage.setItem(
      previousKey,
      JSON.stringify({ ...oldSix(), name: "另一个窗口" }),
    );
    expect(() => saveProgress({ ...first, name: "过时写入" }, first)).toThrow(
      SaveConflictError,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("does not hide corrupt v7 or v6 behind valid older saves", () => {
    localStorage.setItem(
      "lingoquest.progress.v5",
      JSON.stringify({ ...oldSix(), version: 5 }),
    );
    localStorage.setItem(previousKey, "{broken-v6");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(previousKey)).toBe("{broken-v6");
    localStorage.setItem(previousKey, JSON.stringify(oldSix()));
    localStorage.setItem(STORAGE_KEY, "{broken-v7");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("{broken-v7");
  });
  it("does not reuse a profile UUID with retained v6 data", async () => {
    const key = `lingoquest.profile.${profile}.progress.v6`,
      raw = JSON.stringify(oldSix());
    localStorage.setItem(key, raw);
    vi.spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(profile)
      .mockReturnValueOnce(freshProfile);
    expect(await createProfile("新的守城者")).toBe(freshProfile);
    expect(localStorage.getItem(key)).toBe(raw);
    expect(loadProgress(freshProfile).defense.run).toBeNull();
  });
  it("round-trips actual drafting, merged heroes and an active battle without changing English records", () => {
    let progress = createInitialProgress();
    const original = structuredClone(progress);
    progress = {
      ...progress,
      defense: reduceDefense(progress.defense, { type: "start", stage: 1 }),
    };
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    progress = {
      ...progress,
      defense: reduceDefense(progress.defense, {
        type: "draft",
        relicId: progress.defense.run!.offered[0],
        runId: progress.defense.run!.id,
      }),
    };
    for (const slot of [0, 1])
      progress = {
        ...progress,
        defense: reduceDefense(progress.defense, {
          type: "summon",
          slot,
          runId: progress.defense.run!.id,
        }),
      };
    progress = {
      ...progress,
      defense: reduceDefense(progress.defense, {
        type: "move",
        from: 0,
        to: 1,
        runId: progress.defense.run!.id,
      }),
    };
    expect(progress.defense.run!.board[1]!.rank).toBe(2);
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    for (const action of [
      { type: "wave" as const },
      { type: "tick" as const, steps: 4 },
    ])
      progress = {
        ...progress,
        defense: reduceDefense(progress.defense, {
          ...action,
          runId: progress.defense.run!.id,
        }),
      };
    expect(progress.defense.run!.phase).toBe("battle");
    expect(progress.defense.run!.tick).toBe(4);
    saveProgress(progress, original);
    const restored = loadProgress();
    expect(restored).toEqual(progress);
    expect(restored.xp).toBe(0);
    expect(restored.history).toEqual({});
    expect(restored.reviews).toEqual({});
    expect(restored.defense.run).not.toBe(progress.defense.run);
    expect(original.defense.run).toBeNull();
  });
});
