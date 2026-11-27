import type { DefenseState, DefenseStats } from "./types";
export function createDefenseStats(): DefenseStats {
  return {
    damageByHero: { ranger: 0, mage: 0, frost: 0 },
    leaksByLane: [0, 0, 0],
    summons: 0,
    merges: 0,
    clearedWaves: 0,
  };
}
export function createInitialDefense(): DefenseState {
  return {
    sequence: 0,
    shards: 0,
    upgrades: { power: 0, wall: 0, focus: 0 },
    cleared: [],
    best: {},
    chinese: true,
    stars: {},
    discoveries: [],
    run: null,
  };
}
