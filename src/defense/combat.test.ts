import { describe, expect, it } from "vitest";
import { createInitialDefense } from "./defaults";
import { getHeroStats, reduceDefense, waveEnemyCount } from "./engine";
import { castCommand, stepCombat } from "./combat";
import { parseDefenseState } from "./state";
import type { DefenseRun, DefenseState, HeroKind } from "./types";

function game(): DefenseState {
  const s = reduceDefense(createInitialDefense(), { type: "start", stage: 1 });
  return reduceDefense(s, {
    type: "draft",
    runId: s.run!.id,
    relicId: s.run!.offered[0],
  });
}
function arena(kind: HeroKind = "ranger", relics: string[] = []): DefenseRun {
  const run = game().run!;
  return {
    ...run,
    phase: "battle",
    tick: 10,
    waveTick: 10,
    spawned: waveEnemyCount(1),
    relics,
    energy: 6,
    nextId: 100,
    board: [
      { id: 1, kind, rank: 1, cooldown: 0 },
      null,
      null,
      null,
      null,
      null,
    ],
    enemies: [
      {
        id: 10,
        kind: "slime",
        lane: 0,
        position: 500,
        hp: 500,
        maxHp: 500,
        slowUntil: 0,
        burnUntil: 0,
      },
      {
        id: 11,
        kind: "slime",
        lane: 0,
        position: 420,
        hp: 500,
        maxHp: 500,
        slowUntil: 0,
        burnUntil: 0,
      },
    ],
    effects: [],
  };
}
const health = (run: DefenseRun, id = 10) =>
  run.enemies.find((e) => e.id === id)!.hp;

describe("every relic changes real simulation rules", () => {
  it("rapid string and arcane lens really shorten attack intervals", () => {
    expect(getHeroStats("ranger", 1, ["rapid"]).interval).toBe(1);
    expect(getHeroStats("mage", 1, ["overload"]).interval).toBe(3);
    expect(getHeroStats("ranger", 3).damage).toBeGreaterThan(
      getHeroStats("ranger", 2).damage * 2,
    );
  });
  it("echo quiver hits an additional foe and piercing defeats armor mitigation", () => {
    expect(
      health(stepCombat(arena("ranger", ["echo"]), 0, 0), 11),
    ).toBeLessThan(health(stepCombat(arena(), 0, 0), 11));
    const armored = {
      ...arena(),
      enemies: arena().enemies.map((e) => ({ ...e, kind: "armored" as const })),
    };
    expect(
      health(stepCombat({ ...armored, relics: ["piercing"] }, 0, 0)),
    ).toBeLessThan(health(stepCombat(armored, 0, 0)));
  });
  it("embers continue to burn and wildfire expands the real splash radius", () => {
    const fire = stepCombat(arena("mage", ["ember"]), 0, 0);
    expect(fire.enemies[0].burnUntil).toBeGreaterThan(fire.tick);
    expect(health(stepCombat(fire, 0, 0))).toBeLessThan(health(fire));
    const far = {
      ...arena("mage"),
      enemies: arena("mage").enemies.map((e, i) =>
        i ? { ...e, position: 300 } : e,
      ),
    };
    expect(
      health(stepCombat({ ...far, relics: ["wildfire"] }, 0, 0), 11),
    ).toBeLessThan(health(stepCombat(far, 0, 0), 11));
    expect(
      health(castCommand({ ...far, relics: ["overload"] }, "strike", 0)),
    ).toBeLessThan(health(castCommand(far, "strike", 0)));
  });
  it("deep freeze is stronger; shatter and frost storm reward a real frozen combo", () => {
    const cold = stepCombat(arena("frost"), 0, 0),
      deep = stepCombat(arena("frost", ["deep-freeze"]), 0, 0);
    expect(deep.enemies[0].position).toBeLessThan(cold.enemies[0].position);
    expect(deep.enemies[0].slowUntil).toBeGreaterThan(
      cold.enemies[0].slowUntil,
    );
    const frozen = {
      ...arena(),
      enemies: arena().enemies.map((e) => ({ ...e, slowUntil: 20 })),
    };
    expect(
      health(stepCombat({ ...frozen, relics: ["shatter"] }, 0, 0)),
    ).toBeLessThan(health(stepCombat(frozen, 0, 0)));
    const frost = { ...frozen, board: arena("frost").board };
    expect(
      health(stepCombat({ ...frost, relics: ["storm"] }, 0, 0), 11),
    ).toBeLessThan(health(stepCombat(frost, 0, 0), 11));
  });
  it("bounty produces extra coins from a defeated enemy", () => {
    const weak = {
      ...arena(),
      enemies: arena().enemies.map((e) => ({ ...e, hp: 1 })),
    };
    expect(stepCombat({ ...weak, relics: ["bounty"] }, 0, 0).coins).toBe(
      stepCombat(weak, 0, 0).coins + 4,
    );
  });
  it("beacon increases actual current and maximum gate health; battery makes abilities cheaper", () => {
    const state = reduceDefense(createInitialDefense(), {
      type: "start",
      stage: 1,
    });
    const beacon = reduceDefense(
      {
        ...state,
        run: { ...state.run!, offered: ["bulwark", "rapid", "echo"] },
      },
      { type: "draft", relicId: "bulwark", runId: state.run!.id },
    );
    expect(beacon.run!.maxHp).toBe(120);
    expect(beacon.run!.hp).toBe(120);
    const base = arena();
    expect(
      castCommand({ ...base, relics: ["battery"] }, "supply", 0).energy,
    ).toBe(castCommand(base, "supply", 0).energy + 1);
    const prepared = {
      ...beacon,
      run: { ...beacon.run!, energy: 0, relics: ["battery"] },
    };
    expect(
      reduceDefense(prepared, { type: "wave", runId: prepared.run!.id }).run!
        .energy,
    ).toBe(5);
  });
});

describe("tactics and bounded saved rounds", () => {
  it("english commands have different useful outcomes and honor mana, cooldown and phases", () => {
    const base = arena();
    expect(castCommand(base, "strike", 0).enemies[0].hp).toBeLessThan(
      base.enemies[0].hp,
    );
    expect(castCommand(base, "freeze", 0).enemies[0].slowUntil).toBe(16);
    const damaged = { ...base, hp: 50 };
    expect(castCommand(damaged, "repair", 0).hp).toBe(75);
    expect(castCommand(base, "repair", 0)).toBe(base);
    expect(castCommand(base, "supply", 0).coins).toBe(base.coins + 40);
    expect(castCommand({ ...base, energy: 0 }, "supply", 0).coins).toBe(
      base.coins,
    );
    expect(castCommand({ ...base, castAt: base.tick }, "supply", 0).coins).toBe(
      base.coins,
    );
    expect(castCommand({ ...base, phase: "prepare" }, "supply", 0).coins).toBe(
      base.coins,
    );
    const empty = { ...base, enemies: [] };
    expect(castCommand(empty, "strike", 0)).toBe(empty);
    expect(castCommand(empty, "freeze", 0)).toBe(empty);
  });
  it("cross-lane fire is weaker and enemy armor and speed are different", () => {
    const here = stepCombat(arena(), 0, 0);
    const away = stepCombat(
      {
        ...arena(),
        enemies: arena().enemies.map((e) => ({ ...e, lane: 2 as const })),
      },
      0,
      0,
    );
    expect(health(away)).toBeGreaterThan(health(here));
    const moving = {
      ...arena(),
      board: Array.from({ length: 6 }, () => null),
      enemies: arena().enemies.map((e, i) => ({
        ...e,
        kind: i ? ("swift" as const) : ("armored" as const),
        position: 200,
      })),
    };
    const after = stepCombat(moving, 0, 0);
    expect(after.enemies[1].position).toBeGreaterThan(
      after.enemies[0].position,
    );
  });
  it("strongest-foe and boss instructions actually select the target named in English", () => {
    const base = arena();
    const foes = base.enemies.map((e, i) =>
      i
        ? {
            ...e,
            kind: "boss" as const,
            lane: 2 as const,
            position: 100,
            maxHp: 900,
            hp: 900,
          }
        : e,
    );
    expect(
      health(
        castCommand({ ...base, stage: 5, enemies: foes }, "strike", 0),
        11,
      ),
    ).toBeLessThan(900);
    expect(
      health(
        castCommand({ ...base, stage: 8, enemies: foes }, "strike", 0),
        11,
      ),
    ).toBeLessThan(900);
    expect(
      health(
        castCommand({ ...base, stage: 3, enemies: foes }, "strike", 0),
        10,
      ),
    ).toBeLessThan(500);
  });
  it("swaps different heroes, refuses stale/invalid input and preserves JSON order for CAS", () => {
    let state = game();
    state = reduceDefense(state, {
      type: "summon",
      slot: 0,
      runId: state.run!.id,
    });
    state = reduceDefense(state, {
      type: "summon",
      slot: 1,
      runId: state.run!.id,
    });
    state = reduceDefense(state, {
      type: "summon",
      slot: 2,
      runId: state.run!.id,
    });
    expect(state.run!.board[2]!.kind).toBe("frost");
    const swapped = reduceDefense(state, {
      type: "move",
      from: 0,
      to: 2,
      runId: state.run!.id,
    });
    expect(swapped.run!.board[0]!.kind).toBe("frost");
    for (const action of [
      { type: "move", from: 3, to: 0, runId: state.run!.id },
      { type: "move", from: 0, to: 0, runId: state.run!.id },
      { type: "draft", relicId: "fake", runId: state.run!.id },
      { type: "tick", runId: state.run!.id, steps: 99 },
      { type: "upgrade", upgrade: "wall" },
    ] as const)
      expect(reduceDefense(state, action)).toBe(state);
    expect(JSON.stringify(parseDefenseState(state))).toBe(
      JSON.stringify(state),
    );
  });
});
