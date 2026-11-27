import { it, expect } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { parseProgress, serializeProgress } from "../learning/storage";
import { applyHarborAction, createHarborState } from "./engine";
it("keeps old v8 absence and existing records intact", () => {
  const original = createInitialProgress();
  const { harbor: _, ...old } = original;
  const raw = JSON.stringify(old);
  const loaded = parseProgress(raw);
  expect(loaded).not.toHaveProperty("harbor");
  expect(JSON.stringify(loaded)).toBe(raw);
});
it("exports and imports chapter continuation and rejects corruption", () => {
  const p = createInitialProgress();
  p.harbor = applyHarborAction(
    createHarborState(),
    { type: "start" },
    "2026-10-29",
  );
  expect(parseProgress(serializeProgress(p))).toEqual(p);
  expect(() =>
    parseProgress(
      JSON.stringify({ ...p, harbor: { ...p.harbor, sequence: -1 } }),
    ),
  ).toThrow();
});
it("counts completed harbor practice without creating XP or automatic speech scores", async () => {
  const { getLearningDays, hasLearningOn } =
    await import("../learning/learning-days");
  const p = createInitialProgress();
  p.harbor = {
    sequence: 1,
    run: null,
    history: [
      {
        runId: 1,
        day: "2026-10-30",
        quantity: 2,
        gate: "left",
        equipment: "burn",
        outcome: "victory",
        hp: 76,
        assisted: true,
        spoken: false,
      },
    ],
  };
  expect(hasLearningOn(p, "2026-10-30")).toBe(true);
  expect(getLearningDays(p)).toContain("2026-10-30");
  expect(p.xp).toBe(0);
  expect(p.games.spokenDays).toEqual([]);
});
it("isolates v9 from later writes by old v8 windows, retaining source bytes", async () => {
  const {
    STORAGE_KEY,
    PREVIOUS_V8_STORAGE_KEY,
    getProfileStorageKey,
    getPreviousProfileStorageKey,
    loadProgress,
    saveProgress,
  } = await import("../learning/storage");
  for (const id of ["default", "11111111-1111-4111-8111-111111111111"]) {
    localStorage.clear();
    const { harbor: _, ...base } = createInitialProgress();
    const old = { ...base, version: 8 };
    const source = getPreviousProfileStorageKey(id);
    const raw = JSON.stringify(old);
    localStorage.setItem(source, raw);
    const current = loadProgress(id);
    expect(current.version).toBe(12);
    expect(source).not.toBe(getProfileStorageKey(id));
    const next = {
      ...current,
      harbor: applyHarborAction(
        createHarborState(),
        { type: "start" },
        "2026-10-29",
      ),
    };
    saveProgress(next, current, id);
    expect(localStorage.getItem(source)).toBe(raw);
    localStorage.setItem(
      source,
      JSON.stringify({ ...old, name: "old window write" }),
    );
    expect(loadProgress(id).harbor).toEqual(next.harbor);
  }
  expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
  expect(PREVIOUS_V8_STORAGE_KEY).toBe("lingoquest.progress.v8");
  localStorage.clear();
});
