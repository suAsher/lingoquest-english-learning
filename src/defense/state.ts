import { defenseRelics } from "./catalog";
import { waveEnemyCount } from "./combat";
import { createDefenseStats } from "./defaults";
import type {
  BattleEffect,
  CommandId,
  Defender,
  DefenseRun,
  DefenseState,
  Enemy,
  HeroKind,
  DefenseStats,
} from "./types";

function invalid(): never {
  throw new Error("守城存档格式无效，原有记录已保留。");
}
const record = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === "object" && !Array.isArray(v));
const number = (v: unknown, max: number, min = 0): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const member = <T extends string>(v: unknown, list: readonly T[]): v is T =>
  typeof v === "string" && list.includes(v as T);
const heroes = ["ranger", "mage", "frost"] as const;
const commands = ["strike", "freeze", "repair", "supply"] as const;

function hero(value: unknown, nextId: number): Defender | null {
  if (value === null) return null;
  if (
    !record(value) ||
    !number(value.id, nextId - 1, 1) ||
    !member(value.kind, heroes) ||
    !number(value.rank, 3, 1) ||
    !number(value.cooldown, 4)
  )
    invalid();
  return {
    id: value.id,
    kind: value.kind as HeroKind,
    rank: value.rank as 1 | 2 | 3,
    cooldown: value.cooldown,
  };
}
function enemy(value: unknown, nextId: number, tick: number): Enemy {
  if (
    !record(value) ||
    !number(value.id, nextId - 1, 1) ||
    !member(value.kind, ["slime", "swift", "armored", "boss"]) ||
    !number(value.lane, 2) ||
    !number(value.position, 1000) ||
    !number(value.hp, 20000) ||
    !number(value.maxHp, 20000, 1) ||
    value.hp > value.maxHp ||
    !number(value.slowUntil, tick + 20) ||
    !number(value.burnUntil, tick + 20)
  )
    invalid();
  return {
    id: value.id,
    kind: value.kind,
    lane: value.lane as 0 | 1 | 2,
    position: value.position,
    hp: value.hp,
    maxHp: value.maxHp,
    slowUntil: value.slowUntil,
    burnUntil: value.burnUntil,
  };
}
function effect(value: unknown, nextId: number, tick: number): BattleEffect {
  if (
    !record(value) ||
    !number(value.id, nextId - 1, 1) ||
    !member(value.kind, ["shot", "burst", "freeze", "heal", "supply"]) ||
    !number(value.lane, 2) ||
    !number(value.position, 1000) ||
    !number(value.until, tick + 2, tick) ||
    (value.slot !== undefined && !number(value.slot, 5)) ||
    (value.damage !== undefined && !number(value.damage, 10000))
  )
    invalid();
  return {
    id: value.id,
    kind: value.kind,
    lane: value.lane as 0 | 1 | 2,
    position: value.position,
    until: value.until,
    ...(value.slot === undefined ? {} : { slot: value.slot as number }),
    ...(value.damage === undefined ? {} : { damage: value.damage as number }),
  };
}
function readStats(
  value: unknown,
  legacy: boolean,
  wave: number,
  phase: string,
): DefenseStats {
  if (value === undefined && legacy) return createDefenseStats();
  if (
    !record(value) ||
    !record(value.damageByHero) ||
    Object.keys(value.damageByHero).length !== 3 ||
    heroes.some(
      (kind) =>
        !number(
          (value.damageByHero as Record<string, unknown>)[kind],
          10000000,
        ),
    ) ||
    !Array.isArray(value.leaksByLane) ||
    value.leaksByLane.length !== 3 ||
    value.leaksByLane.some((v) => !number(v, 75)) ||
    value.leaksByLane.reduce((a, b) => a + b, 0) > 75 ||
    !number(value.summons, 50000) ||
    !number(value.merges, value.summons) ||
    !number(value.clearedWaves, phase === "victory" ? 5 : wave - 1)
  )
    invalid();
  return {
    damageByHero: {
      ranger: value.damageByHero.ranger as number,
      mage: value.damageByHero.mage as number,
      frost: value.damageByHero.frost as number,
    },
    leaksByLane: [...value.leaksByLane] as [number, number, number],
    summons: value.summons,
    merges: value.merges,
    clearedWaves: value.clearedWaves,
  };
}

function readRun(
  value: unknown,
  sequence: number,
  cleared: number[],
  stars: Record<string, number>,
  legacy: boolean,
): DefenseRun | null {
  if (value === null) return null;
  if (
    !record(value) ||
    !number(value.id, sequence, 1) ||
    value.id !== sequence ||
    !number(value.stage, 8, 1) ||
    value.stage > cleared.length + 1 ||
    !member(value.phase, [
      "draft",
      "prepare",
      "battle",
      "camp",
      "victory",
      "defeat",
    ]) ||
    !number(value.wave, 5, 1) ||
    !number(value.tick, 100000) ||
    !number(value.waveTick, value.tick) ||
    !number(value.spawned, waveEnemyCount(value.wave)) ||
    !number(value.coins, 99999) ||
    !number(value.energy, 11) ||
    !number(value.maxHp, 215, 100) ||
    !number(value.hp, value.maxHp) ||
    !number(value.rng, 4294967295) ||
    !number(value.nextId, 1000000, 1) ||
    !number(value.kills, 75) ||
    !number(value.castAt, value.tick, -2) ||
    typeof value.rewarded !== "boolean" ||
    !Array.isArray(value.board) ||
    value.board.length !== 6 ||
    !Array.isArray(value.enemies) ||
    value.enemies.length > 20 ||
    !Array.isArray(value.effects) ||
    value.effects.length > 36 ||
    !record(value.commands) ||
    commands.some(
      (c) => !number((value.commands as Record<string, unknown>)[c], 50000),
    ) ||
    Object.keys(value.commands).length !== 4 ||
    !Array.isArray(value.relics) ||
    value.relics.length > 5 ||
    !Array.isArray(value.offered) ||
    value.offered.length > 3
  )
    invalid();
  const captain =
    value.captain === undefined && legacy ? "ranger" : value.captain;
  const difficulty =
    value.difficulty === undefined && legacy ? "story" : value.difficulty;
  if (
    !member(captain, heroes) ||
    !member(difficulty, ["story", "veteran", "elite"])
  )
    invalid();
  if (
    (difficulty === "veteran" && !stars[`${value.stage}:story`]) ||
    (difficulty === "elite" && !stars[`${value.stage}:veteran`])
  )
    invalid();
  const stats = readStats(value.stats, legacy, value.wave, value.phase);
  const counts = Object.fromEntries(
    defenseRelics.map((r) => [
      r.id,
      (value.relics as unknown[]).filter((id: unknown) => id === r.id).length,
    ]),
  );
  if (
    value.relics.some((id) => !defenseRelics.some((r) => r.id === id)) ||
    defenseRelics.some((r) => counts[r.id] > r.maxStacks) ||
    value.offered.some(
      (id) =>
        !defenseRelics.some((r) => r.id === id && counts[r.id] < r.maxStacks),
    ) ||
    new Set(value.offered).size !== value.offered.length
  )
    invalid();
  const drafting = value.phase === "draft";
  const camp = value.phase === "camp";
  if (
    value.relics.length !== (drafting || camp ? value.wave - 1 : value.wave) ||
    value.offered.length !== (drafting ? 3 : 0) ||
    (value.phase === "defeat" && value.hp !== 0) ||
    (value.phase !== "defeat" && value.hp === 0) ||
    (value.phase === "victory" &&
      (value.wave !== 5 ||
        !value.rewarded ||
        !stars[`${value.stage}:${difficulty}`])) ||
    (value.phase !== "victory" && value.rewarded) ||
    ((value.phase === "draft" || value.phase === "prepare" || camp) &&
      (value.enemies.length > 0 ||
        value.waveTick !== 0 ||
        value.spawned !== 0)) ||
    ((value.phase === "victory" || value.phase === "defeat") &&
      (value.enemies.length > 0 || value.effects.length > 0))
  )
    invalid();
  if (camp && value.wave !== 3 && value.wave !== 5) invalid();
  const board = value.board.map((h) => hero(h, value.nextId as number));
  const enemies = value.enemies.map((e) =>
    enemy(e, value.nextId as number, value.tick as number),
  );
  const effects = value.effects.map((e) =>
    effect(e, value.nextId as number, value.tick as number),
  );
  const ids = [
    ...board.filter((h): h is Defender => h !== null).map((h) => h.id),
    ...enemies.map((e) => e.id),
    ...effects.map((e) => e.id),
  ];
  if (new Set(ids).size !== ids.length) invalid();
  return {
    id: value.id,
    stage: value.stage,
    phase: value.phase,
    wave: value.wave,
    tick: value.tick,
    waveTick: value.waveTick,
    spawned: value.spawned,
    coins: value.coins,
    energy: value.energy,
    hp: value.hp,
    maxHp: value.maxHp,
    board,
    enemies,
    effects,
    relics: [...value.relics] as string[],
    offered: [...value.offered] as string[],
    rng: value.rng,
    nextId: value.nextId,
    kills: value.kills,
    commands: Object.fromEntries(
      commands.map((c) => [c, (value.commands as Record<string, unknown>)[c]]),
    ) as Record<CommandId, number>,
    castAt: value.castAt,
    rewarded: value.rewarded,
    captain,
    difficulty,
    stats,
  };
}

/** Strict, bounded save boundary; normalization never mutates its input. */
export function parseDefenseState(
  value: unknown,
  legacy = false,
): DefenseState {
  if (
    !record(value) ||
    !number(value.sequence, 999999) ||
    !number(value.shards, 999999) ||
    typeof value.chinese !== "boolean" ||
    !record(value.upgrades) ||
    Object.keys(value.upgrades).length !== 3 ||
    !number(value.upgrades.power, 5) ||
    !number(value.upgrades.wall, 5) ||
    !number(value.upgrades.focus, 5) ||
    !Array.isArray(value.cleared) ||
    value.cleared.length > 8 ||
    value.cleared.some((id, i) => id !== i + 1) ||
    !record(value.best) ||
    Object.keys(value.best).length !== value.cleared.length ||
    Object.entries(value.best).some(
      ([id, hp]) =>
        !(value.cleared as unknown[]).includes(Number(id)) ||
        String(Number(id)) !== id ||
        !number(hp, 215, 1),
    )
  )
    invalid();
  const stars =
    legacy && value.stars === undefined
      ? Object.fromEntries(value.cleared.map((id) => [`${id}:story`, 1]))
      : value.stars;
  const discoveries =
    legacy && value.discoveries === undefined
      ? Array.from(
          new Set(
            record(value.run) && Array.isArray(value.run.relics)
              ? value.run.relics
              : [],
          ),
        )
      : value.discoveries;
  if (
    !record(stars) ||
    Object.keys(stars).length > 24 ||
    Object.entries(stars).some(
      ([key, score]) =>
        !/^([1-8]):(story|veteran|elite)$/.test(key) || !number(score, 3, 1),
    ) ||
    !Array.isArray(discoveries) ||
    discoveries.length > defenseRelics.length ||
    new Set(discoveries).size !== discoveries.length ||
    discoveries.some((id) => !defenseRelics.some((r) => r.id === id))
  )
    invalid();
  for (const id of value.cleared) if (!stars[`${id}:story`]) invalid();
  for (const key of Object.keys(stars)) {
    const [id, mode] = key.split(":");
    if (
      (mode === "story" && !value.cleared.includes(Number(id))) ||
      (mode === "veteran" && !stars[`${id}:story`]) ||
      (mode === "elite" && !stars[`${id}:veteran`])
    )
      invalid();
  }
  const run = readRun(
    value.run,
    value.sequence,
    value.cleared as number[],
    stars as Record<string, number>,
    legacy,
  );
  if (run && run.relics.some((id) => !discoveries.includes(id))) invalid();
  return {
    sequence: value.sequence,
    shards: value.shards,
    upgrades: {
      power: value.upgrades.power,
      wall: value.upgrades.wall,
      focus: value.upgrades.focus,
    },
    cleared: [...value.cleared] as number[],
    best: { ...value.best } as Record<string, number>,
    chinese: value.chinese,
    stars: { ...stars } as Record<string, number>,
    discoveries: [...discoveries] as string[],
    run,
  };
}
