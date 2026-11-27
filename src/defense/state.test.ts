import { describe, expect, it } from "vitest";
import { createInitialDefense } from "./defaults";
import { reduceDefense } from "./engine";
import { parseDefenseState } from "./state";

function battle() {
  let state = reduceDefense(createInitialDefense(), {
    type: "start",
    stage: 1,
  });
  state = reduceDefense(state, {
    type: "draft",
    runId: 1,
    relicId: state.run!.offered[0],
  });
  state = reduceDefense(state, { type: "summon", runId: 1, slot: 0 });
  state = reduceDefense(state, { type: "wave", runId: 1 });
  return reduceDefense(state, { type: "tick", runId: 1 });
}

describe("defense save validation boundary", () => {
  it("rejects malformed actors, effects, arbitrary catalogs and phase inconsistencies", () => {
    const base = battle(),
      run = base.run!;
    expect(run.enemies.length).toBeGreaterThan(0);
    expect(run.effects.length).toBeGreaterThan(0);
    const variations = [
      {
        ...run,
        board: [{ ...run.board[0]!, rank: 4 }, null, null, null, null, null],
      },
      {
        ...run,
        board: [
          { ...run.board[0]!, kind: "evil" },
          null,
          null,
          null,
          null,
          null,
        ],
      },
      { ...run, enemies: [{ ...run.enemies[0], hp: -1 }] },
      { ...run, enemies: [{ ...run.enemies[0], position: 1001 }] },
      { ...run, enemies: [{ ...run.enemies[0], slowUntil: Infinity }] },
      { ...run, effects: [{ ...run.effects[0], kind: "execute" }] },
      { ...run, effects: [{ ...run.effects[0], until: -1 }] },
      { ...run, effects: [{ ...run.effects[0], slot: 6 }] },
      { ...run, effects: [{ ...run.effects[0], damage: NaN }] },
      { ...run, enemies: [{ ...run.enemies[0], id: run.board[0]!.id }] },
      { ...run, offered: ["rapid"] },
      { ...run, relics: ["rapid", "rapid"] },
      { ...run, rewarded: true },
      { ...run, phase: "victory", rewarded: true },
      { ...run, phase: "defeat" },
      {
        ...run,
        phase: "draft",
        relics: [],
        offered: ["rapid", "echo", "piercing"],
      },
      { ...run, phase: "prepare" },
      { ...run, nextId: 0 },
      { ...run, id: 0 },
      {
        ...run,
        commands: { strike: 0, freeze: 0, repair: 0, supply: 0, extra: 0 },
      },
    ];
    for (const invalid of variations)
      expect(() => parseDefenseState({ ...base, run: invalid })).toThrow();
  });
  it("normalizes without shared references and rejects malformed campaign metadata", () => {
    const base = battle();
    const parsed = parseDefenseState(base);
    expect(parsed).toEqual(base);
    expect(parsed.run!.board).not.toBe(base.run!.board);
    expect(parsed.run!.enemies[0]).not.toBe(base.run!.enemies[0]);
    for (const invalid of [
      { ...base, chinese: "yes" },
      { ...base, sequence: Infinity },
      { ...base, upgrades: { power: 6, wall: 0, focus: 0 } },
      { ...base, cleared: [1, 1] },
      { ...base, cleared: [1], best: {} },
      { ...base, best: { x: 10 } },
      { ...base, cleared: [1], best: { "01": 10 } },
      { ...base, cleared: [1], best: { "1": 216 } },
    ])
      expect(() => parseDefenseState(invalid)).toThrow();
  });
});
