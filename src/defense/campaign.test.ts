import { describe, expect, it } from "vitest";
import { createInitialDefense } from "./defaults";
import { reduceDefense } from "./engine";
import { parseDefenseState } from "./state";
import type { DefenseAction, DefenseState } from "./types";

const priority = [
  "rapid",
  "echo",
  "piercing",
  "shatter",
  "wildfire",
  "overload",
  "ember",
  "deep-freeze",
  "storm",
  "bounty",
  "battery",
  "bulwark",
];
function action(state: DefenseState, next: DefenseAction) {
  const result = reduceDefense(state, next);
  expect(JSON.stringify(parseDefenseState(result))).toBe(
    JSON.stringify(result),
  );
  return result;
}
function deploy(state: DefenseState): DefenseState {
  let current = state;
  for (let attempts = 0; attempts < 12; attempts++) {
    const run = current.run!;
    const pair = run.board.flatMap((hero, from) =>
      hero && hero.rank < 3
        ? run.board.flatMap((other, to) =>
            to > from && other?.kind === hero.kind && other.rank === hero.rank
              ? [{ from, to }]
              : [],
          )
        : [],
    )[0];
    if (pair) {
      current = action(current, { type: "move", ...pair, runId: run.id });
      continue;
    }
    const slot = run.board.findIndex((h) => h === null);
    if (slot < 0 || run.coins < 60) break;
    current = action(current, { type: "summon", slot, runId: run.id });
  }
  return current;
}
function complete(input: DefenseState) {
  let current = input;
  for (let safety = 0; safety < 3000; safety++) {
    let run = current.run!;
    if (run.phase === "victory" || run.phase === "defeat") return current;
    if (run.phase === "draft") {
      const relicId = priority.find((id) => run.offered.includes(id))!;
      current = action(current, { type: "draft", relicId, runId: run.id });
    } else if (run.phase === "camp") {
      current = action(current, { type: "camp", runId: run.id });
    } else if (run.phase === "prepare") {
      current = deploy(current);
      current = action(current, { type: "wave", runId: run.id });
    } else {
      if (run.tick % 6 === 0) {
        current = deploy(current);
        run = current.run!;
        const command =
          run.hp < run.maxHp - 20
            ? "repair"
            : run.enemies.length > 3
              ? "strike"
              : "supply";
        current = action(current, { type: "cast", command, runId: run.id });
      }
      current = action(current, { type: "tick", runId: run.id });
    }
  }
  throw new Error("combat did not end");
}

describe("eight complete, playable and persistable stages", () => {
  for (let stage = 1; stage <= 8; stage++)
    it(`stage ${stage} can be won by combining, constructing and using tactics`, () => {
      const cleared = Array.from({ length: stage - 1 }, (_, i) => i + 1);
      const initial = {
        ...createInitialDefense(),
        cleared,
        best: Object.fromEntries(cleared.map((id) => [id, 100])),
        stars: Object.fromEntries(cleared.map((id) => [`${id}:story`, 1])),
      };
      const state = action(initial, { type: "start", stage });
      const won = complete(state);
      expect(won.run!.phase).toBe("victory");
      expect(won.run!.wave).toBe(5);
      expect(won.run!.tick).toBeGreaterThanOrEqual(100);
      expect(won.run!.stats.clearedWaves).toBe(5);
      expect(won.cleared).toContain(stage);
      expect(won.shards).toBe(3);
      expect(won.run!.rewarded).toBe(true);
      expect(won.run!.board.some((h) => h && h.rank > 1)).toBe(true);
    });
  it("victory rewards are idempotent and replay earns one shard instead of another first clear", () => {
    const first = complete(
      action(createInitialDefense(), { type: "start", stage: 1 }),
    );
    expect(reduceDefense(first, { type: "tick", runId: first.run!.id })).toBe(
      first,
    );
    const second = complete(action(first, { type: "start", stage: 1 }));
    expect(second.shards).toBe(4);
    expect(second.cleared).toEqual([1]);
    expect(second.best["1"]).toBeGreaterThan(0);
  });
  it("a frozen mid-battle save resumes deterministically and ticks are explicitly bounded", () => {
    let state = reduceDefense(createInitialDefense(), {
      type: "start",
      stage: 1,
    });
    state = reduceDefense(state, {
      type: "draft",
      runId: state.run!.id,
      relicId: state.run!.offered[0],
    });
    state = deploy(state);
    state = action(state, { type: "wave", runId: state.run!.id });
    state = action(state, { type: "tick", runId: state.run!.id, steps: 4 });
    const frozen = JSON.stringify(state);
    const restored = parseDefenseState(JSON.parse(frozen));
    expect(
      reduceDefense(state, { type: "tick", runId: state.run!.id, steps: 4 }),
    ).toEqual(
      reduceDefense(restored, {
        type: "tick",
        runId: restored.run!.id,
        steps: 4,
      }),
    );
    for (const steps of [0, 5, NaN, Infinity, 1.5])
      expect(
        reduceDefense(state, { type: "tick", runId: state.run!.id, steps }),
      ).toBe(state);
    expect(JSON.stringify(state)).toBe(frozen);
  });
});
