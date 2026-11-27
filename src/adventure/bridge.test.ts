import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { reduceDefense } from "../defense/engine";
import { recordDefenseTransition } from "./bridge";
import { parseAdventureState } from "./state";
import { getRecommendedEncounter } from "./engine";

const today = new Date(2026, 9, 28),
  tomorrow = new Date(2026, 9, 29);
describe("battle facts become daily progress without pretending English mastery", () => {
  it("retains every defense snapshot but only adds verified guide facts", () => {
    let p = createInitialProgress();
    const original = p;
    let defense = reduceDefense(p.defense, { type: "start", stage: 1 });
    p = recordDefenseTransition(p, p.defense, defense, today);
    defense = reduceDefense(p.defense, {
      type: "draft",
      runId: 1,
      relicId: p.defense.run!.offered[0],
    });
    p = recordDefenseTransition(p, p.defense, defense, today);
    for (const slot of [0, 1]) {
      p = recordDefenseTransition(
        p,
        p.defense,
        reduceDefense(p.defense, { type: "summon", runId: 1, slot }),
        today,
      );
      expect(p.adventure.guideSteps.includes("summon")).toBe(slot === 1);
    }
    p = recordDefenseTransition(
      p,
      p.defense,
      reduceDefense(p.defense, { type: "move", runId: 1, from: 0, to: 1 }),
      today,
    );
    p = recordDefenseTransition(
      p,
      p.defense,
      reduceDefense(p.defense, { type: "wave", runId: 1 }),
      today,
    );
    p = recordDefenseTransition(
      p,
      p.defense,
      reduceDefense(p.defense, { type: "cast", runId: 1, command: "supply" }),
      today,
    );
    expect(p.adventure.guideSteps).toEqual([
      "summon",
      "merge",
      "wave",
      "command",
    ]);
    expect(p.defense.run!.phase).toBe("battle");
    expect(original.defense.run).toBeNull();
    expect(p.adventure.daily).toEqual({});
    expect(p.xp).toBe(0);
    expect(recordDefenseTransition(p, p.defense, p.defense, today)).toBe(p);
  });
  it("records the actual day a wave ended, deduplicates it and preserves the camp context", () => {
    let p = createInitialProgress();
    const defense = reduceDefense(p.defense, { type: "start", stage: 1 });
    const before = {
      ...defense,
      run: {
        ...defense.run!,
        phase: "battle" as const,
        wave: 2,
        stats: { ...defense.run!.stats, clearedWaves: 1 },
      },
    };
    const after = {
      ...before,
      run: {
        ...before.run!,
        phase: "camp" as const,
        wave: 3,
        stats: { ...before.run!.stats, clearedWaves: 2 },
      },
    };
    p = recordDefenseTransition(
      { ...p, defense: before },
      before,
      after,
      tomorrow,
    );
    expect(p.adventure.daily["2026-10-29"].waves).toEqual(["1:2"]);
    expect(getRecommendedEncounter(p).stage).toBe(1);
    p = recordDefenseTransition(p, before, after, today);
    expect(p.adventure.daily["2026-10-28"]).toBeUndefined();
    expect(
      parseAdventureState(JSON.parse(JSON.stringify(p.adventure))),
    ).toEqual(p.adventure);
  });
  it("appends a truthful end report once, caps journal history and leaves XP unchanged", () => {
    let p = createInitialProgress();
    const base = reduceDefense(p.defense, { type: "start", stage: 1 });
    for (let id = 1; id <= 55; id++) {
      const before = {
        ...base,
        sequence: id,
        run: { ...base.run!, id, phase: "battle" as const },
      };
      const after = {
        ...before,
        run: {
          ...before.run!,
          phase: "defeat" as const,
          hp: 0,
          stats: {
            ...before.run!.stats,
            leaksByLane: [1, 3, 2] as [number, number, number],
            damageByHero: { ranger: 25, mage: 5, frost: 1 },
          },
        },
      };
      p = recordDefenseTransition(p, before, after, today);
      p = recordDefenseTransition(p, before, after, today);
    }
    expect(p.adventure.reports).toHaveLength(50);
    expect(p.adventure.reports[0].runId).toBe(6);
    expect(p.adventure.reports.at(-1)!.leaksByLane).toEqual([1, 3, 2]);
    expect(p.adventure.reports.at(-1)!.damageByHero.ranger).toBe(25);
    expect(p.xp).toBe(0);
    expect(p.history).toEqual({});
    expect(
      parseAdventureState(JSON.parse(JSON.stringify(p.adventure))),
    ).toEqual(p.adventure);
  });
});
