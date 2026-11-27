import { describe, expect, it } from "vitest";
import { createInitialDefense } from "./defaults";
import { reduceDefense, waveEnemyCount } from "./engine";
import { castCommand, stepCombat, spawnEnemy } from "./combat";
import { parseDefenseState } from "./state";
import * as catalog from "./catalog";
import type { DefenseState, Difficulty, HeroKind } from "./types";

function start(
  captain: HeroKind = "ranger",
  difficulty: Difficulty = "story",
  stage = 1,
) {
  const cleared = Array.from(
    { length: stage - (difficulty === "story" ? 1 : 0) },
    (_, i) => i + 1,
  );
  const base = {
    ...createInitialDefense(),
    cleared,
    best: Object.fromEntries(cleared.map((id) => [id, 100])),
    stars: Object.fromEntries([
      ...cleared.map((id) => [`${id}:story`, 1]),
      ...(difficulty !== "story" ? [[`${stage}:story`, 1]] : []),
      ...(difficulty === "elite" ? [[`${stage}:veteran`, 1]] : []),
    ]),
  };
  if (difficulty !== "story") base.upgrades = { power: 5, wall: 5, focus: 5 };
  return reduceDefense(base, { type: "start", stage, captain, difficulty });
}
function draft(state: DefenseState) {
  return reduceDefense(state, {
    type: "draft",
    runId: state.run!.id,
    relicId: state.run!.offered[0],
  });
}
function emptyArena(captain: HeroKind = "ranger", stage = 1) {
  const state = draft(start(captain, "story", stage));
  return reduceDefense(state, { type: "wave", runId: state.run!.id }).run!;
}
function army(state: DefenseState) {
  let result = state;
  for (let from = 0; from < 6; from++) {
    const hero = result.run!.board[from];
    if (!hero || hero.rank === 3) continue;
    const to = result.run!.board.findIndex(
      (other, i) =>
        i > from && other?.kind === hero.kind && other.rank === hero.rank,
    );
    if (to >= 0)
      result = reduceDefense(result, {
        type: "move",
        from,
        to,
        runId: result.run!.id,
      });
  }
  for (let i = 0; i < 6; i++) {
    if (!result.run!.board[i] && result.run!.coins >= 60)
      result = reduceDefense(result, {
        type: "summon",
        slot: i,
        runId: result.run!.id,
      });
  }
  return result;
}
function progress(state: DefenseState) {
  const run = state.run!;
  if (run.phase === "draft") return draft(state);
  if (run.phase === "camp")
    return reduceDefense(state, {
      type: "camp",
      runId: run.id,
      reward: "repair",
    });
  let result = army(state);
  if (run.phase === "prepare")
    return reduceDefense(result, { type: "wave", runId: run.id });
  const now = result.run!;
  const command =
    now.hp < now.maxHp - 20
      ? "repair"
      : now.enemies.length
        ? "strike"
        : "supply";
  result = reduceDefense(result, { type: "cast", command, runId: run.id });
  return reduceDefense(result, { type: "tick", runId: run.id });
}

describe("a lasting defense campaign", () => {
  it("offers explicit captains, real opening perks and difficulty gates", () => {
    expect(catalog.defenseCaptains).toHaveLength(3);
    expect(catalog.defenseDifficulties).toHaveLength(3);
    const ranger = start("ranger").run!,
      mage = start("mage").run!,
      frost = start("frost").run!;
    expect(ranger.coins).toBe(220);
    expect(mage.coins).toBe(180);
    expect(frost.maxHp).toBe(115);
    expect(
      reduceDefense(createInitialDefense(), {
        type: "start",
        stage: 1,
        difficulty: "elite",
      }).run,
    ).toBeNull();
    const first = reduceDefense(draft(start("mage")), {
      type: "summon",
      slot: 0,
      runId: 1,
    });
    expect(first.run!.board[0]!.kind).toBe("mage");
    expect(first.run!.stats.summons).toBe(1);
  });
  it("records actual damage, leaks by lane and merges without counting overkill", () => {
    const run = emptyArena();
    const test = {
      ...run,
      spawned: waveEnemyCount(1),
      enemies: [
        {
          id: 30,
          kind: "slime" as const,
          lane: 0 as const,
          position: 500,
          hp: 2,
          maxHp: 33,
          slowUntil: 0,
          burnUntil: 0,
        },
      ],
      nextId: 31,
      board: [
        { id: 1, kind: "ranger" as const, rank: 1 as const, cooldown: 0 },
        null,
        null,
        null,
        null,
        null,
      ],
    };
    const hit = stepCombat(test, 0, 0);
    expect(hit.stats.damageByHero.ranger).toBe(2);
    const escaped = stepCombat(
      {
        ...test,
        board: Array(6).fill(null),
        enemies: [{ ...test.enemies[0], position: 999, lane: 2 }],
      },
      0,
      0,
    );
    expect(escaped.stats.leaksByLane).toEqual([0, 0, 1]);
    let state = draft(start());
    state = reduceDefense(state, { type: "summon", slot: 0, runId: 1 });
    state = reduceDefense(state, { type: "summon", slot: 1, runId: 1 });
    state = reduceDefense(state, { type: "move", from: 0, to: 1, runId: 1 });
    expect(state.run!.stats.merges).toBe(1);
  });
  it("makes weather, pressure and boss rules visible and changes the simulation", () => {
    expect(catalog.getStageRule(1).title).toBe("晨光试炼");
    expect(catalog.getStageRule(8, "elite").description).toContain("精英");
    expect(catalog.getStageRule(8, "veteran").description).toContain("进阶");
    expect(
      new Set(
        [2, 3, 4].map((stage) => catalog.getStageRule(stage, "story").title),
      ).size,
    ).toBe(3);
    const wind = emptyArena("ranger", 2),
      dense = emptyArena("ranger", 3);
    expect(spawnEnemy({ ...wind, spawned: 0 }).enemies[0].kind).toBe("swift");
    const pulse = stepCombat({ ...dense, wave: 3, waveTick: 0 }, 0, 0);
    expect(pulse.spawned).toBe(2);
    const stronger = emptyArena();
    expect(
      spawnEnemy({ ...stronger, difficulty: "elite" }).enemies[0].hp,
    ).toBeGreaterThan(spawnEnemy(stronger).enemies[0].hp);
  });
  it("normalizes v7 saves separately and strictly rejects missing current fields", () => {
    const current = start();
    const { stars, discoveries, ...old } = current;
    const { captain, difficulty, stats, ...oldRun } = current.run!;
    const legacy = { ...old, run: oldRun };
    expect(() => parseDefenseState(legacy)).toThrow();
    const restored = parseDefenseState(legacy, true);
    expect(restored.run!.captain).toBe("ranger");
    expect(restored.run!.difficulty).toBe("story");
    expect(restored.run!.stats.clearedWaves).toBe(0);
    expect(JSON.stringify(parseDefenseState(current))).toBe(
      JSON.stringify(current),
    );
    expect(() =>
      parseDefenseState({ ...current, stars: { "9:story": 1 } }),
    ).toThrow();
  });
  it("retains a v7 first-clear fact so replay cannot claim a second first-clear reward", () => {
    const old = {
      sequence: 2,
      shards: 2,
      upgrades: { power: 0, wall: 0, focus: 0 },
      cleared: [1],
      best: { "1": 80 },
      chinese: true,
      run: null,
    };
    let state = reduceDefense(parseDefenseState(old, true), {
      type: "start",
      stage: 1,
    });
    for (
      let i = 0;
      i < 2500 && !["victory", "defeat"].includes(state.run!.phase);
      i++
    )
      state = progress(state);
    expect(state.run!.phase).toBe("victory");
    expect(state.shards).toBe(3);
    expect(state.cleared).toEqual([1]);
  });
  it("offers two once-only camps and discovers only actually selected relics", () => {
    let state = start();
    expect(state.discoveries).toEqual([]);
    state = draft(state);
    expect(state.discoveries).toEqual(state.run!.relics);
    for (let i = 0; i < 1200 && state.run!.phase !== "camp"; i++)
      state = progress(state);
    expect(state.run!.phase).toBe("camp");
    expect(state.run!.wave).toBe(3);
    expect(state.run!.stats.clearedWaves).toBe(2);
    const coins = state.run!.coins;
    const next = reduceDefense(state, {
      type: "camp",
      runId: 1,
      reward: "coins",
    });
    expect(next.run!.coins).toBe(coins + 60);
    expect(next.run!.phase).toBe("draft");
    expect(
      reduceDefense(next, { type: "camp", runId: 1, reward: "coins" }),
    ).toBe(next);
    expect(() => parseDefenseState(state)).not.toThrow();
  });
  it("makes each captain's combat passive real rather than only changing a label", () => {
    const enemy = {
      id: 40,
      kind: "slime" as const,
      lane: 0 as const,
      position: 500,
      hp: 1000,
      maxHp: 1000,
      slowUntil: 0,
      burnUntil: 0,
    };
    const source = {
      ...emptyArena(),
      spawned: waveEnemyCount(1),
      nextId: 43,
      enemies: [enemy, { ...enemy, id: 41, position: 350 }],
      board: [
        { id: 1, kind: "mage" as const, rank: 1 as const, cooldown: 0 },
        null,
        null,
        null,
        null,
        null,
      ],
    };
    const ordinary = stepCombat(source, 0, 0),
      arcane = stepCombat({ ...source, captain: "mage" }, 0, 0);
    expect(ordinary.enemies.find((e) => e.id === 41)!.hp).toBe(1000);
    expect(arcane.enemies.find((e) => e.id === 41)!.hp).toBeLessThan(1000);
    expect(arcane.stats.damageByHero.mage).toBeGreaterThan(
      ordinary.stats.damageByHero.mage,
    );
    const ice = castCommand({ ...source, captain: "frost" }, "freeze", 0);
    const normal = castCommand(source, "freeze", 0);
    expect(ice.enemies[0].slowUntil - normal.enemies[0].slowUntil).toBe(2);
  });
  it("boss rush, timed shell and regeneration have different observable effects", () => {
    const enemy = {
      id: 30,
      kind: "boss" as const,
      lane: 0 as const,
      position: 100,
      hp: 500,
      maxHp: 1000,
      slowUntil: 0,
      burnUntil: 0,
    };
    const boss = {
      ...emptyArena(),
      wave: 5,
      spawned: waveEnemyCount(5),
      nextId: 31,
      enemies: [enemy],
      tick: 7,
      waveTick: 7,
    };
    expect(stepCombat(boss, 0, 0).enemies[0].position).toBe(119);
    expect(stepCombat({ ...boss, tick: 8 }, 0, 0).enemies[0].position).toBe(
      109,
    );
    const shell = {
      ...boss,
      stage: 2,
      board: [
        { id: 1, kind: "ranger" as const, rank: 1 as const, cooldown: 0 },
        null,
        null,
        null,
        null,
        null,
      ],
    };
    expect(stepCombat(shell, 0, 0).stats.damageByHero.ranger).toBeLessThan(
      stepCombat({ ...shell, tick: 3 }, 0, 0).stats.damageByHero.ranger,
    );
    expect(stepCombat({ ...boss, stage: 3 }, 0, 0).enemies[0].hp).toBe(520);
  });
  it("keeps bounded camp repairs/energy and rejects forged campaign options", () => {
    let state = start();
    for (let i = 0; i < 1200 && state.run!.phase !== "camp"; i++)
      state = progress(state);
    const repair = reduceDefense(state, {
      type: "camp",
      runId: state.run!.id,
      reward: "repair",
    });
    const energy = reduceDefense(state, {
      type: "camp",
      runId: state.run!.id,
      reward: "energy",
    });
    expect(repair.run!.hp).toBeLessThanOrEqual(repair.run!.maxHp);
    expect(energy.run!.energy).toBeLessThanOrEqual(6);
    expect(
      reduceDefense(state, { type: "camp", runId: 999, reward: "coins" }),
    ).toBe(state);
    expect(
      reduceDefense(state, {
        type: "camp",
        runId: state.run!.id,
        reward: "fake" as never,
      }),
    ).toBe(state);
    expect(
      reduceDefense(createInitialDefense(), {
        type: "start",
        stage: 1,
        captain: "fake" as never,
      }),
    ).toEqual(createInitialDefense());
    expect(
      reduceDefense(createInitialDefense(), {
        type: "start",
        stage: 1,
        difficulty: "fake" as never,
      }),
    ).toEqual(createInitialDefense());
    for (const broken of [
      { ...state, discoveries: ["fake"] },
      { ...state, stars: { "1:veteran": 1 } },
      {
        ...state,
        run: {
          ...state.run,
          stats: { ...state.run!.stats, leaksByLane: [76, 0, 0] },
        },
      },
      {
        ...state,
        run: {
          ...state.run,
          stats: {
            ...state.run!.stats,
            damageByHero: { ranger: Infinity, mage: 0, frost: 0 },
          },
        },
      },
    ])
      expect(() => parseDefenseState(broken)).toThrow();
  });
  for (const captain of ["mage", "frost"] as const)
    for (const stage of [1, 4, 8]) {
      it(`${captain} can complete story stage ${stage} without permanent upgrades`, () => {
        let state = start(captain, "story", stage);
        for (
          let i = 0;
          i < 2500 && !["victory", "defeat"].includes(state.run!.phase);
          i++
        )
          state = progress(state);
        expect(state.run!.phase).toBe("victory");
      });
    }
  for (const difficulty of ["story", "veteran", "elite"] as const) {
    for (let stage = 1; stage <= 8; stage++) {
      it(`can complete stage ${stage} on ${difficulty}, settles stars/rewards exactly once and reads every step`, () => {
        let state = start("ranger", difficulty, stage);
        const shards = state.shards;
        for (
          let i = 0;
          i < 2500 && !["victory", "defeat"].includes(state.run!.phase);
          i++
        ) {
          state = progress(state);
          expect(
            JSON.stringify(
              parseDefenseState(JSON.parse(JSON.stringify(state))),
            ),
          ).toBe(JSON.stringify(state));
        }
        expect(state.run!.phase).toBe("victory");
        expect(state.run!.stats.clearedWaves).toBe(5);
        expect(state.stars[`${stage}:${difficulty}`]).toBeGreaterThanOrEqual(1);
        expect(state.shards - shards).toBe(
          { story: 3, veteran: 4, elite: 5 }[difficulty],
        );
        expect(
          reduceDefense(state, { type: "tick", runId: state.run!.id }),
        ).toBe(state);
      });
    }
  }
});
