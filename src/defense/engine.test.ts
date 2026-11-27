import { describe, expect, it } from "vitest";
import { createInitialDefense } from "./defaults";
import { defenseRelics, defenseStages, getCommandCards } from "./catalog";
import { reduceDefense, SUMMON_COST, getUpgradeCost } from "./engine";
import { parseDefenseState } from "./state";
import type { DefenseState } from "./types";

function start(stage = 1): DefenseState {
  return reduceDefense(
    {
      ...createInitialDefense(),
      cleared: Array.from({ length: stage - 1 }, (_, i) => i + 1),
    },
    { type: "start", stage },
  );
}
function ready(state = start()) {
  return reduceDefense(state, {
    type: "draft",
    relicId: state.run!.offered[0],
    runId: state.run!.id,
  });
}
function summon(state: DefenseState, slot: number) {
  return reduceDefense(state, { type: "summon", slot, runId: state.run!.id });
}

describe("original defense campaign", () => {
  it("offers 8 curriculum-linked stages, 12 real relics and progressively useful commands", () => {
    expect(defenseStages).toHaveLength(8);
    expect(defenseRelics).toHaveLength(12);
    expect(new Set(defenseRelics.map((r) => r.id)).size).toBe(12);
    expect(getCommandCards(1).map((c) => c.id)).toEqual([
      "strike",
      "freeze",
      "repair",
      "supply",
    ]);
    expect(getCommandCards(8)[0].english).not.toBe(
      getCommandCards(1)[0].english,
    );
    expect(getCommandCards(3)[0].description).toContain("最靠近");
    expect(getCommandCards(5)[0].description).toContain("生命最高");
    expect(getCommandCards(8)[0].description).toContain("Boss");
    expect(getCommandCards(1)[1].english).toBe("Slow them down!");
    expect(getCommandCards(8)[1].english).toBe("Hold them back!");
    expect(getCommandCards(1)[1].description).toContain("短暂减速");
  });
  it("creates a frozen three-choice opening and requires explicit replacement", () => {
    const state = start();
    expect(state.run!.offered).toHaveLength(3);
    expect(new Set(state.run!.offered).size).toBe(3);
    expect(state.run!.coins).toBeGreaterThanOrEqual(SUMMON_COST * 3);
    expect(reduceDefense(state, { type: "start", stage: 1 })).toBe(state);
    expect(
      reduceDefense(state, { type: "start", stage: 1, replace: true }).run!.id,
    ).not.toBe(state.run!.id);
    expect(
      reduceDefense(createInitialDefense(), { type: "start", stage: 8 }),
    ).toEqual(createInitialDefense());
  });
  it("summons the tutorial merge pair, merges safely and can move to empty spaces", () => {
    let state = ready();
    const original = state;
    state = summon(summon(state, 0), 1);
    expect(original.run!.board.every((h) => h === null)).toBe(true);
    expect(state.run!.board[0]!.kind).toBe("ranger");
    expect(state.run!.board[1]!.kind).toBe("ranger");
    state = reduceDefense(state, {
      type: "move",
      from: 0,
      to: 1,
      runId: state.run!.id,
    });
    expect(state.run!.board[0]).toBeNull();
    expect(state.run!.board[1]!.rank).toBe(2);
    state = reduceDefense(state, {
      type: "move",
      from: 1,
      to: 4,
      runId: state.run!.id,
    });
    expect(state.run!.board[4]!.rank).toBe(2);
    expect(state.run!.board[1]).toBeNull();
    expect(
      reduceDefense(state, { type: "summon", slot: 4, runId: state.run!.id }),
    ).toBe(state);
    expect(
      reduceDefense(state, { type: "summon", slot: 99, runId: state.run!.id }),
    ).toBe(state);
    expect(
      reduceDefense(state, { type: "tick", runId: state.run!.id - 1 }),
    ).toBe(state);
  });
  it("runs deterministic real combat and an empty defense actually loses", () => {
    let a = ready(),
      b = ready();
    a = reduceDefense(a, { type: "wave", runId: a.run!.id });
    b = reduceDefense(b, { type: "wave", runId: b.run!.id });
    for (let i = 0; i < 300 && a.run!.phase === "battle"; i++) {
      a = reduceDefense(a, { type: "tick", runId: a.run!.id });
      b = reduceDefense(b, { type: "tick", runId: b.run!.id });
    }
    expect(a).toEqual(b);
    expect(a.run!.phase).toBe("defeat");
    expect(a.run!.hp).toBe(0);
    expect(a.shards).toBe(0);
    expect(reduceDefense(a, { type: "tick", runId: a.run!.id })).toBe(a);
  });
  it("strictly parses its own new campaign and rejects corrupt or overlong values", () => {
    expect(parseDefenseState(JSON.parse(JSON.stringify(start())))).toEqual(
      start(),
    );
    for (const invalid of [
      null,
      {},
      { ...start(), shards: -1 },
      { ...start(), run: { ...start().run, board: [] } },
      { ...start(), run: { ...start().run, enemies: [{ id: 99 }] } },
      { ...start(), cleared: [8] },
      { ...start(), run: { ...start().run, relics: ["fake"] } },
    ]) {
      expect(() => parseDefenseState(invalid)).toThrow();
    }
  });
  it("upgrades require earned shards, have capped levels and retain immutable originals", () => {
    const state = { ...createInitialDefense(), shards: 100 };
    expect(getUpgradeCost(0)).toBeGreaterThan(0);
    let next = state;
    for (let i = 0; i < 5; i++)
      next = reduceDefense(next, { type: "upgrade", upgrade: "power" });
    expect(next.upgrades.power).toBe(5);
    expect(state.upgrades.power).toBe(0);
    expect(reduceDefense(next, { type: "upgrade", upgrade: "power" })).toBe(
      next,
    );
    expect(
      reduceDefense(createInitialDefense(), {
        type: "upgrade",
        upgrade: "wall",
      }),
    ).toEqual(createInitialDefense());
  });
});
