import type {
  BattleEffect,
  CommandId,
  Defender,
  DefenseRun,
  Enemy,
  HeroKind,
  Lane,
} from "./types";
import { nextRandom } from "./random";

export const MAX_WAVES = 5;
export const TICK_MS = 500;
export const energyLimit = (focus: number) => 6 + focus;
export const waveEnemyCount = (wave: number) => 9 + wave * 2;
const has = (run: DefenseRun, id: string) => run.relics.includes(id);

export function getHeroStats(
  kind: HeroKind,
  rank: number,
  relics: string[] = [],
  power = 0,
) {
  const base = {
    ranger: { damage: 11, interval: 2 },
    mage: { damage: 15, interval: 4 },
    frost: { damage: 6, interval: 3 },
  }[kind];
  const reduction =
    (kind === "ranger" && relics.includes("rapid")) ||
    (kind === "mage" && relics.includes("overload"))
      ? 1
      : 0;
  const extra =
    kind === "mage" && relics.includes("wildfire")
      ? 1.25
      : kind === "ranger" && relics.includes("piercing")
        ? 1.2
        : 1;
  return {
    damage: Math.round(
      base.damage * 2.3 ** (rank - 1) * (1 + power * 0.08) * extra,
    ),
    interval: Math.max(1, base.interval - reduction),
  };
}

export function spawnEnemy(run: DefenseRun): DefenseRun {
  const roll = nextRandom(run.rng);
  const boss =
    run.wave === MAX_WAVES && run.spawned === waveEnemyCount(run.wave) - 1;
  const armored =
    run.stage > 1 && run.stage % 3 === 1
      ? run.spawned % 4 === 1
      : run.stage >= 3 && run.spawned % 5 === 3;
  const swift =
    (run.stage % 3 === 2 && run.spawned % 4 === 0) ||
    (run.stage >= 2 && run.spawned % 4 === 2);
  const kind: Enemy["kind"] = boss
    ? "boss"
    : armored
      ? "armored"
      : swift
        ? "swift"
        : "slime";
  const scale =
    (1 + (run.stage - 1) * 0.17) *
    { story: 1, veteran: 1.35, elite: 1.7 }[run.difficulty];
  const hp = Math.round(
    (26 + run.wave * 7) *
      scale *
      { slime: 1, swift: 0.72, armored: 2.1, boss: 7 }[kind],
  );
  const enemy: Enemy = {
    id: run.nextId,
    kind,
    lane: Math.floor(roll.value * 3) as Lane,
    position: 0,
    hp,
    maxHp: hp,
    slowUntil: 0,
    burnUntil: 0,
  };
  return {
    ...run,
    rng: roll.seed,
    nextId: run.nextId + 1,
    spawned: run.spawned + 1,
    enemies: [...run.enemies, enemy],
  };
}

function event(
  run: DefenseRun,
  kind: BattleEffect["kind"],
  lane: Lane,
  position: number,
  slot?: number,
  damage?: number,
): DefenseRun {
  return {
    ...run,
    nextId: run.nextId + 1,
    effects: [
      ...run.effects.slice(-35),
      {
        id: run.nextId,
        kind,
        lane,
        position,
        until: run.tick + 2,
        ...(slot === undefined ? {} : { slot }),
        ...(damage === undefined ? {} : { damage }),
      },
    ],
  };
}

function bossDamage(enemy: Enemy, damage: number, run: DefenseRun) {
  return enemy.kind === "boss" && run.stage % 3 === 2 && run.tick % 8 < 3
    ? Math.max(1, Math.round(damage * 0.7))
    : damage;
}

function applyHit(
  enemy: Enemy,
  damage: number,
  kind: HeroKind,
  run: DefenseRun,
): Enemy {
  const physical =
    kind === "ranger" && enemy.kind === "armored" && !has(run, "piercing")
      ? 0.45
      : 1;
  const frozen = enemy.slowUntil > run.tick;
  const bonus = frozen && has(run, "shatter") ? 1.4 : 1;
  return {
    ...enemy,
    hp: Math.max(
      0,
      enemy.hp -
        bossDamage(
          enemy,
          Math.max(1, Math.round(damage * physical * bonus)),
          run,
        ),
    ),
    slowUntil:
      kind === "frost"
        ? Math.max(
            enemy.slowUntil,
            run.tick +
              (has(run, "deep-freeze") ? 6 : 4) +
              (run.captain === "frost" ? 2 : 0),
          )
        : enemy.slowUntil,
    burnUntil:
      kind === "mage" && has(run, "ember") ? run.tick + 4 : enemy.burnUntil,
  };
}

function heroAttack(
  run: DefenseRun,
  hero: Defender,
  slot: number,
  power: number,
): DefenseRun {
  const living = run.enemies.filter((e) => e.hp > 0);
  const lane = (slot % 3) as Lane;
  const same = living.filter((e) => e.lane === lane);
  const target = (same.length ? same : living)
    .slice()
    .sort((a, b) => b.position - a.position)[0];
  if (!target) return run;
  const stats = getHeroStats(hero.kind, hero.rank, run.relics, power);
  const captainBonus =
    run.captain === hero.kind &&
    (hero.kind === "ranger" || hero.kind === "mage")
      ? 1.08
      : 1;
  const damage = Math.round(
    stats.damage * (target.lane === lane ? 1 : 0.65) * captainBonus,
  );
  const radius =
    (has(run, "wildfire") ? 230 : 120) + (run.captain === "mage" ? 50 : 0);
  const echo =
    hero.kind === "ranger" && has(run, "echo")
      ? living
          .filter((e) => e.id !== target.id && e.lane === target.lane)
          .slice()
          .sort((a, b) => b.position - a.position)[0]
      : undefined;
  const storm =
    hero.kind === "frost" && has(run, "storm") && target.slowUntil > run.tick;
  const enemies = run.enemies.map((enemy) => {
    let hit = enemy;
    if (
      enemy.id === target.id ||
      (hero.kind === "mage" &&
        enemy.lane === target.lane &&
        Math.abs(enemy.position - target.position) <= radius)
    )
      hit = applyHit(hit, damage, hero.kind, run);
    if (enemy.id === echo?.id)
      hit = applyHit(hit, Math.round(damage * 0.65), hero.kind, run);
    if (storm && enemy.lane === target.lane)
      hit = { ...hit, hp: Math.max(0, hit.hp - bossDamage(hit, 8, run)) };
    return hit;
  });
  const board = run.board.map((h, i) =>
    i === slot ? { ...hero, cooldown: stats.interval } : h,
  );
  return event(
    {
      ...run,
      board,
      enemies,
      stats: {
        ...run.stats,
        damageByHero: {
          ...run.stats.damageByHero,
          [hero.kind]: Math.min(
            10000000,
            run.stats.damageByHero[hero.kind] +
              run.enemies.reduce(
                (sum, enemy, index) =>
                  sum + Math.max(0, enemy.hp - enemies[index].hp),
                0,
              ),
          ),
        },
      },
    },
    hero.kind === "mage" ? "burst" : hero.kind === "frost" ? "freeze" : "shot",
    target.lane,
    target.position,
    slot,
    damage,
  );
}

export function stepCombat(
  input: DefenseRun,
  power: number,
  focus: number,
): DefenseRun {
  if (input.phase !== "battle") return input;
  let run: DefenseRun = {
    ...input,
    tick: input.tick + 1,
    waveTick: input.waveTick + 1,
    effects: input.effects.filter((e) => e.until > input.tick + 1),
    board: input.board.map((h) =>
      h ? { ...h, cooldown: Math.max(0, h.cooldown - 1) } : null,
    ),
  };
  if (run.spawned < waveEnemyCount(run.wave) && run.waveTick % 3 === 1) {
    run = spawnEnemy(run);
    if (
      run.stage % 3 === 0 &&
      run.wave >= 3 &&
      run.spawned < waveEnemyCount(run.wave)
    )
      run = spawnEnemy(run);
  }
  if (run.stage % 3 === 0 && run.tick % 8 === 0)
    run = {
      ...run,
      enemies: run.enemies.map((e) =>
        e.kind === "boss" && e.hp > 0
          ? {
              ...e,
              hp: Math.min(
                e.maxHp,
                e.hp + Math.max(1, Math.round(e.maxHp * 0.02)),
              ),
            }
          : e,
      ),
    };
  const burning = run.enemies.map((e) =>
    e.burnUntil >= run.tick
      ? { ...e, hp: Math.max(0, e.hp - bossDamage(e, 5, run)) }
      : e,
  );
  const burnDamage = run.enemies.reduce(
    (sum, e, i) => sum + Math.max(0, e.hp - burning[i].hp),
    0,
  );
  run = {
    ...run,
    enemies: burning,
    stats: {
      ...run.stats,
      damageByHero: {
        ...run.stats.damageByHero,
        mage: Math.min(10000000, run.stats.damageByHero.mage + burnDamage),
      },
    },
  };
  run = run.board.reduce(
    (current, hero, slot) =>
      hero && hero.cooldown === 0
        ? heroAttack(current, hero, slot, power)
        : current,
    run,
  );
  const dead = run.enemies.filter((e) => e.hp <= 0);
  const moved = run.enemies
    .filter((e) => e.hp > 0)
    .map((e) => ({
      ...e,
      position: Math.min(
        1000,
        e.position +
          Math.round(
            ({ slime: 16, swift: 27, armored: 11, boss: 9 }[e.kind] +
              (e.kind === "boss" && run.stage % 3 === 1 && run.tick % 8 === 0
                ? 10
                : 0)) *
              (run.stage % 3 === 2 ? 1.15 : 1) *
              { story: 1, veteran: 1.06, elite: 1.12 }[run.difficulty] *
              (e.slowUntil > run.tick
                ? has(run, "deep-freeze")
                  ? 0.35
                  : 0.6
                : 1),
          ),
      ),
    }));
  const escaped = moved.filter((e) => e.position >= 1000);
  const hp = Math.max(
    0,
    run.hp -
      escaped.reduce(
        (sum, e) =>
          sum + (e.kind === "boss" ? 45 : e.kind === "armored" ? 18 : 12),
        0,
      ),
  );
  run = {
    ...run,
    hp,
    stats: {
      ...run.stats,
      leaksByLane: run.stats.leaksByLane.map(
        (count, lane) => count + escaped.filter((e) => e.lane === lane).length,
      ) as [number, number, number],
    },
    kills: run.kills + dead.length,
    coins: Math.min(
      99999,
      run.coins + dead.length * (has(run, "bounty") ? 12 : 8),
    ),
    energy: Math.min(energyLimit(focus), run.energy + dead.length),
    enemies: moved.filter((e) => e.position < 1000),
  };
  if (hp === 0) return { ...run, phase: "defeat", enemies: [], effects: [] };
  if (run.spawned >= waveEnemyCount(run.wave) && run.enemies.length === 0) {
    if (run.wave === MAX_WAVES)
      return {
        ...run,
        phase: "victory",
        effects: [],
        stats: { ...run.stats, clearedWaves: 5 },
      };
    return {
      ...run,
      phase: run.wave === 2 || run.wave === 4 ? "camp" : "draft",
      wave: run.wave + 1,
      stats: { ...run.stats, clearedWaves: run.wave },
      waveTick: 0,
      spawned: 0,
      coins: Math.min(99999, run.coins + 60),
      effects: [],
    };
  }
  return run;
}

export function castCommand(
  run: DefenseRun,
  command: CommandId,
  focus: number,
): DefenseRun {
  const cost = has(run, "battery") ? 2 : 3;
  if (run.phase !== "battle" || run.energy < cost || run.tick - run.castAt < 2)
    return run;
  let result: DefenseRun = {
    ...run,
    energy: run.energy - cost,
    castAt: run.tick,
    commands: { ...run.commands, [command]: run.commands[command] + 1 },
  };
  if (command === "strike") {
    const front = run.enemies.slice().sort((a, b) => b.position - a.position);
    const target =
      run.stage >= 7
        ? (front.find((e) => e.kind === "boss") ?? front[0])
        : run.stage >= 5
          ? run.enemies.slice().sort((a, b) => b.hp - a.hp)[0]
          : front[0];
    if (!target) return run;
    const damage = Math.round(
      (52 + focus * 5) * (has(run, "overload") ? 1.3 : 1),
    );
    result = {
      ...result,
      enemies: run.enemies.map((e) =>
        e.lane === target.lane && Math.abs(e.position - target.position) <= 170
          ? { ...e, hp: Math.max(0, e.hp - bossDamage(e, damage, run)) }
          : e,
      ),
    };
    return event(
      result,
      "burst",
      target.lane,
      target.position,
      undefined,
      damage,
    );
  }
  if (command === "freeze") {
    if (!run.enemies.length) return run;
    result = {
      ...result,
      enemies: run.enemies.map((e) => ({
        ...e,
        hp: Math.max(0, e.hp - bossDamage(e, 8, run)),
        slowUntil: Math.max(
          e.slowUntil,
          run.tick + 6 + (run.captain === "frost" ? 2 : 0),
        ),
      })),
    };
    return event(result, "freeze", 1, 500);
  }
  if (command === "repair") {
    if (run.hp >= run.maxHp) return run;
    return event(
      { ...result, hp: Math.min(run.maxHp, run.hp + 25) },
      "heal",
      1,
      1000,
    );
  }
  return event(
    { ...result, coins: Math.min(99999, run.coins + 40) },
    "supply",
    1,
    1000,
  );
}
