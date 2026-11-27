import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "./engine";
import { reduceDefense } from "../defense/engine";
import { createProfile } from "./profiles";
import { applyAdventureAction } from "../adventure/engine";
import { adventureEncounters } from "../adventure/content";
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
const fresh = "22222222-2222-4222-8222-222222222222";
const oldKey = "lingoquest.progress.v7";
function legacySeven() {
  let current = createInitialProgress();
  let defense = reduceDefense(current.defense, { type: "start", stage: 1 });
  const runId = defense.run!.id;
  defense = reduceDefense(defense, {
    type: "draft",
    runId,
    relicId: defense.run!.offered[0],
  });
  defense = reduceDefense(defense, { type: "summon", runId, slot: 0 });
  defense = reduceDefense(defense, { type: "wave", runId });
  defense = reduceDefense(defense, { type: "tick", runId, steps: 2 });
  const { adventure: _adventure, ...base } = current as typeof current & {
    adventure?: unknown;
  };
  const oldRunKeys = [
    "id",
    "stage",
    "phase",
    "wave",
    "tick",
    "waveTick",
    "spawned",
    "coins",
    "energy",
    "hp",
    "maxHp",
    "board",
    "enemies",
    "effects",
    "relics",
    "offered",
    "rng",
    "nextId",
    "kills",
    "commands",
    "castAt",
    "rewarded",
  ];
  const run = Object.fromEntries(
    oldRunKeys.map((key) => [
      key,
      (defense.run as unknown as Record<string, unknown>)[key],
    ]),
  );
  const { sequence, shards, upgrades, cleared, best, chinese } = defense;
  return {
    ...base,
    version: 7,
    defense: { sequence, shards, upgrades, cleared, best, chinese, run },
  };
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("adventure v8 persistence boundary", () => {
  it("keeps every prior source behind a separate canonical key", () => {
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
  it("initializes independent evidence records without inventing learning", () => {
    const a = createInitialProgress(),
      b = createInitialProgress();
    expect(a.adventure).toEqual({
      sequence: 0,
      guideDismissed: false,
      guideSteps: [],
      attempts: {},
      activeAttemptId: null,
      daily: {},
      reports: [],
    });
    expect(a.adventure).not.toBe(b.adventure);
    expect(a.adventure.attempts).not.toBe(b.adventure.attempts);
    expect(a.xp).toBe(0);
    expect(a.history).toEqual({});
    expect(a.reviews).toEqual({});
  });
  it("migrates actual v7 battles for default and named learners without changing old bytes", () => {
    for (const id of ["default", profile]) {
      const source =
        id === "default" ? oldKey : `lingoquest.profile.${id}.progress.v7`;
      const old = legacySeven(),
        raw = JSON.stringify(old);
      localStorage.setItem(source, raw);
      const loaded = loadProgress(id);
      expect(loaded.version).toBe(12);
      expect(loaded.defense.run?.board).toEqual(old.defense.run.board);
      expect(loaded.defense.run?.enemies).toEqual(old.defense.run.enemies);
      expect(loaded.defense.run?.tick).toBe(2);
      expect(loaded.defense.run?.captain).toBe("ranger");
      expect(loaded.defense.run?.difficulty).toBe("story");
      expect(loaded.adventure.daily).toEqual({});
      saveProgress({ ...loaded, name: "完整远征" }, loaded, id);
      expect(localStorage.getItem(source)).toBe(raw);
      expect(loadProgress(id).name).toBe("完整远征");
    }
  });
  it("requires valid adventure evidence only in v8 and preserves normal backup round trips", () => {
    expect(parseProgress(JSON.stringify(legacySeven())).version).toBe(12);
    const current = createInitialProgress();
    const { adventure: _adventure, ...without } = current;
    expect(() => parseProgress(JSON.stringify(without))).toThrow();
    for (const adventure of [
      null,
      [],
      {},
      { ...current.adventure, sequence: -1 },
    ])
      expect(() =>
        parseProgress(JSON.stringify({ ...current, adventure })),
      ).toThrow();
    expect(parseProgress(JSON.stringify(current))).toEqual(current);
  });
  it("retains v7 clear records, resources and upgrades without inventing new challenge wins", () => {
    const old = legacySeven();
    const saved = {
      ...old,
      defense: {
        ...old.defense,
        cleared: [1, 2],
        best: { "1": 80, "2": 70 },
        shards: 5,
        upgrades: { power: 2, wall: 1, focus: 1 },
        run: { ...old.defense.run, hp: 112, maxHp: 112 },
      },
    };
    const restored = parseProgress(JSON.stringify(saved));
    expect(restored.defense.shards).toBe(5);
    expect(restored.defense.upgrades).toEqual(saved.defense.upgrades);
    expect(restored.defense.cleared).toEqual([1, 2]);
    expect(restored.defense.stars).toEqual({ "1:story": 1, "2:story": 1 });
    expect(restored.defense.discoveries).toEqual(old.defense.run["relics"]);
    expect(restored.adventure.reports).toEqual([]);
    expect(restored.adventure.daily).toEqual({});
  });
  it("protects canonical v8 from later old-window writes", () => {
    localStorage.setItem(oldKey, JSON.stringify(legacySeven()));
    const before = loadProgress();
    saveProgress({ ...before, name: "新远征" }, before);
    localStorage.setItem(
      oldKey,
      JSON.stringify({ ...legacySeven(), name: "旧窗口" }),
    );
    expect(loadProgress().name).toBe("新远征");
  });
  it("checks a retained v7 source again before the first v8 save", () => {
    localStorage.setItem(oldKey, JSON.stringify(legacySeven()));
    const before = loadProgress();
    localStorage.setItem(
      oldKey,
      JSON.stringify({ ...legacySeven(), name: "另一窗口" }),
    );
    expect(() => saveProgress({ ...before, name: "过时" }, before)).toThrow(
      SaveConflictError,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("never masks corrupt current or nearest legacy sources with older records", () => {
    localStorage.setItem(
      "lingoquest.progress.v6",
      JSON.stringify({ ...legacySeven(), version: 6 }),
    );
    localStorage.setItem(oldKey, "{bad-v7");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(oldKey)).toBe("{bad-v7");
    localStorage.setItem(oldKey, JSON.stringify(legacySeven()));
    localStorage.setItem(STORAGE_KEY, "{bad-v8");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("{bad-v8");
  });
  it("does not reuse UUIDs which still own v7 data", async () => {
    const source = `lingoquest.profile.${profile}.progress.v7`,
      raw = JSON.stringify(legacySeven());
    localStorage.setItem(source, raw);
    vi.spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(profile)
      .mockReturnValueOnce(fresh);
    expect(await createProfile("新旅人")).toBe(fresh);
    expect(localStorage.getItem(source)).toBe(raw);
    expect(loadProgress(fresh).adventure.attempts).toEqual({});
  });
  it("persists real dialogue evidence, explicit collection and speaking together without fake XP", () => {
    const encounter = adventureEncounters[0],
      intent = encounter.intents[0];
    const date = new Date(2026, 9, 29, 12);
    let progress = createInitialProgress();
    let before = progress;
    progress = applyAdventureAction(
      progress,
      { type: "start", encounterId: encounter.id, intentId: intent.id },
      date,
    ).progress;
    saveProgress(progress, before);
    const attemptId = progress.adventure.activeAttemptId!;
    for (const step of intent.steps) {
      before = progress;
      progress = applyAdventureAction(
        progress,
        { type: "answer", attemptId, value: step.answers[0] },
        date,
      ).progress;
      saveProgress(progress, before);
      expect(loadProgress()).toEqual(progress);
    }
    expect(progress.adventure.daily["2026-10-29"].missions).toEqual([
      attemptId,
    ]);
    expect(progress.reviews).toEqual({});
    for (const type of ["collect", "spoken"] as const) {
      before = progress;
      progress = applyAdventureAction(
        progress,
        { type, attemptId },
        date,
      ).progress;
      saveProgress(progress, before);
    }
    expect(Object.keys(progress.reviews)).toEqual(
      intent.steps.map((step) => step.phraseId),
    );
    expect(progress.games.spokenDays).toEqual(["2026-10-29"]);
    expect(progress.xp).toBe(0);
    expect(progress.history).toEqual({});
    expect(loadProgress()).toEqual(progress);
  });
});
