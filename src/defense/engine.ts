import { defenseRelics, defenseStages } from "./catalog";
import { castCommand, energyLimit, MAX_WAVES, stepCombat } from "./combat";
import { nextRandom } from "./random";
import { createDefenseStats } from "./defaults";
import type {
  DefenseAction,
  Defender,
  DefenseRun,
  DefenseState,
  HeroKind,
  Difficulty,
} from "./types";
export { MAX_WAVES, TICK_MS, getHeroStats, waveEnemyCount } from "./combat";
export const SUMMON_COST = 60;
export const MAX_RANK = 3;
export const getUpgradeCost = (level: number) => 2 + level * 2;

function offerRelics(run: DefenseRun): DefenseRun {
  let pool = defenseRelics
    .filter((r) => run.relics.filter((id) => id === r.id).length < r.maxStacks)
    .map((r) => r.id);
  let seed = run.rng;
  let offered: string[] = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const roll = nextRandom(seed);
    seed = roll.seed;
    const index = Math.floor(roll.value * pool.length);
    offered = [...offered, pool[index]];
    pool = pool.filter((_, j) => j !== index);
  }
  return { ...run, rng: seed, offered };
}

function startRun(
  state: DefenseState,
  stage: number,
  captain: HeroKind,
  difficulty: Difficulty,
): DefenseState {
  const id = state.sequence + 1;
  const maxHp = 100 + state.upgrades.wall * 12 + (captain === "frost" ? 15 : 0);
  const run: DefenseRun = {
    id,
    stage,
    phase: "draft",
    wave: 1,
    tick: 0,
    waveTick: 0,
    spawned: 0,
    coins: captain === "ranger" ? 220 : 180,
    energy: Math.min(
      energyLimit(state.upgrades.focus),
      3 + state.upgrades.focus,
    ),
    hp: maxHp,
    maxHp,
    board: Array.from({ length: 6 }, () => null),
    enemies: [],
    effects: [],
    relics: [],
    offered: [],
    rng: (Math.imul(id, 2654435761) + stage * 997) >>> 0,
    nextId: 1,
    kills: 0,
    commands: { strike: 0, freeze: 0, repair: 0, supply: 0 },
    castAt: -2,
    rewarded: false,
    captain,
    difficulty,
    stats: createDefenseStats(),
  };
  return { ...state, sequence: id, run: offerRelics(run) };
}

function summon(run: DefenseRun, slot: number): DefenseRun {
  if (
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= 6 ||
    run.board[slot] ||
    run.coins < SUMMON_COST
  )
    return run;
  const count = run.board.reduce(
    (sum, h) => sum + (h ? 2 ** (h.rank - 1) : 0),
    0,
  );
  const roll = nextRandom(run.rng);
  const kind: HeroKind =
    count < 2
      ? run.captain
      : count === 2
        ? run.captain === "frost"
          ? "mage"
          : "frost"
        : (["ranger", "mage", "frost"] as const)[Math.floor(roll.value * 3)];
  const hero: Defender = { id: run.nextId, kind, rank: 1, cooldown: 0 };
  return {
    ...run,
    coins: run.coins - SUMMON_COST,
    stats: { ...run.stats, summons: run.stats.summons + 1 },
    rng: roll.seed,
    nextId: run.nextId + 1,
    board: run.board.map((old, index) => (index === slot ? hero : old)),
  };
}

function move(run: DefenseRun, from: number, to: number): DefenseRun {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < 0 ||
    from >= 6 ||
    to >= 6 ||
    from === to ||
    !run.board[from]
  )
    return run;
  const source = run.board[from]!;
  const target = run.board[to];
  const merging =
    target &&
    source.kind === target.kind &&
    source.rank === target.rank &&
    source.rank < MAX_RANK;
  const board = run.board.map((hero, index) =>
    index === from
      ? merging
        ? null
        : target
      : index === to
        ? merging
          ? { ...target, rank: (target.rank + 1) as 2 | 3, cooldown: 0 }
          : source
        : hero,
  );
  return {
    ...run,
    board,
    stats: merging ? { ...run.stats, merges: run.stats.merges + 1 } : run.stats,
  };
}

function finish(state: DefenseState, run: DefenseRun): DefenseState {
  if (run.phase !== "victory" || run.rewarded) return { ...state, run };
  const key = `${run.stage}:${run.difficulty}`;
  const repeated = Boolean(state.stars[key]);
  const cleared = state.cleared.includes(run.stage);
  const stars =
    run.hp / run.maxHp >= 0.8 ? 3 : run.hp / run.maxHp >= 0.4 ? 2 : 1;
  const reward = repeated
    ? 1
    : { story: 3, veteran: 4, elite: 5 }[run.difficulty];
  const story = run.difficulty === "story";
  return {
    ...state,
    shards: Math.min(999999, state.shards + reward),
    cleared:
      !story || cleared
        ? state.cleared
        : [...state.cleared, run.stage].sort((a, b) => a - b),
    best: story
      ? {
          ...state.best,
          [run.stage]: Math.max(state.best[run.stage] ?? 0, run.hp),
        }
      : state.best,
    stars: { ...state.stars, [key]: Math.max(state.stars[key] ?? 0, stars) },
    run: { ...run, rewarded: true },
  };
}

/** Invalid, stale or out-of-phase actions are harmless no-ops. */
export function reduceDefense(
  state: DefenseState,
  action: DefenseAction,
): DefenseState {
  if (action.type === "chinese")
    return typeof action.value === "boolean" && action.value !== state.chinese
      ? { ...state, chinese: action.value }
      : state;
  if (action.type === "upgrade") {
    if (
      !(["power", "wall", "focus"] as string[]).includes(action.upgrade) ||
      (state.run && !["victory", "defeat"].includes(state.run.phase))
    )
      return state;
    const level = state.upgrades[action.upgrade];
    const cost = getUpgradeCost(level);
    return level >= 5 || state.shards < cost
      ? state
      : {
          ...state,
          shards: state.shards - cost,
          upgrades: { ...state.upgrades, [action.upgrade]: level + 1 },
        };
  }
  if (action.type === "start") {
    const captain = action.captain ?? "ranger",
      difficulty = action.difficulty ?? "story";
    if (
      !defenseStages.some((s) => s.id === action.stage) ||
      !["ranger", "mage", "frost"].includes(captain) ||
      !["story", "veteran", "elite"].includes(difficulty) ||
      (difficulty === "story" && action.stage > state.cleared.length + 1) ||
      (difficulty === "veteran" && !state.stars[`${action.stage}:story`]) ||
      (difficulty === "elite" && !state.stars[`${action.stage}:veteran`]) ||
      state.sequence >= 999999 ||
      (state.run &&
        !["victory", "defeat"].includes(state.run.phase) &&
        !action.replace)
    )
      return state;
    return startRun(state, action.stage, captain, difficulty);
  }
  const current = state.run;
  if (!current || action.runId !== current.id) return state;
  if (action.type === "camp") {
    if (
      current.phase !== "camp" ||
      (action.reward !== undefined &&
        !["coins", "repair", "energy"].includes(action.reward))
    )
      return state;
    const run = {
      ...current,
      phase: "draft" as const,
      coins: Math.min(
        99999,
        current.coins + (action.reward === "coins" ? 60 : 0),
      ),
      hp: Math.min(
        current.maxHp,
        current.hp + (action.reward === "repair" ? 25 : 0),
      ),
      energy: Math.min(
        energyLimit(state.upgrades.focus),
        current.energy + (action.reward === "energy" ? 3 : 0),
      ),
    };
    return { ...state, run: offerRelics(run) };
  }
  if (action.type === "draft") {
    if (current.phase !== "draft" || !current.offered.includes(action.relicId))
      return state;
    const maxHp = current.maxHp + (action.relicId === "bulwark" ? 20 : 0);
    return {
      ...state,
      discoveries: state.discoveries.includes(action.relicId)
        ? state.discoveries
        : [...state.discoveries, action.relicId],
      run: {
        ...current,
        phase: "prepare",
        relics: [...current.relics, action.relicId],
        offered: [],
        maxHp,
        hp: Math.min(
          maxHp,
          current.hp + (action.relicId === "bulwark" ? 20 : 0),
        ),
      },
    };
  }
  if (action.type === "wave")
    return current.phase === "prepare"
      ? {
          ...state,
          run: {
            ...current,
            phase: "battle",
            waveTick: 0,
            spawned: 0,
            energy: Math.min(
              energyLimit(state.upgrades.focus),
              current.energy + 3 + (current.relics.includes("battery") ? 2 : 0),
            ),
          },
        }
      : state;
  if (action.type === "summon" || action.type === "move") {
    if (current.phase !== "prepare" && current.phase !== "battle") return state;
    const run =
      action.type === "summon"
        ? summon(current, action.slot)
        : move(current, action.from, action.to);
    return run === current ? state : { ...state, run };
  }
  if (action.type === "cast") {
    if (!["strike", "freeze", "repair", "supply"].includes(action.command))
      return state;
    const run = castCommand(current, action.command, state.upgrades.focus);
    return run === current ? state : { ...state, run };
  }
  if (action.type === "tick") {
    const steps = action.steps ?? 1;
    if (
      current.phase !== "battle" ||
      !Number.isInteger(steps) ||
      steps < 1 ||
      steps > 4
    )
      return state;
    let run = current;
    for (let i = 0; i < steps && run.phase === "battle"; i++)
      run = stepCombat(run, state.upgrades.power, state.upgrades.focus);
    if (run.phase === "draft" && !run.offered.length) run = offerRelics(run);
    return finish(state, run);
  }
  return state;
}
