export type HeroKind = "ranger" | "mage" | "frost";
export type Lane = 0 | 1 | 2;
export type CommandId = "strike" | "freeze" | "repair" | "supply";
export type UpgradeId = "power" | "wall" | "focus";
export type Difficulty = "story" | "veteran" | "elite";
export type CampReward = "coins" | "repair" | "energy";
export interface DefenseStats {
  damageByHero: Record<HeroKind, number>;
  leaksByLane: [number, number, number];
  summons: number;
  merges: number;
  clearedWaves: number;
}
export type DefensePhase =
  | "draft"
  | "prepare"
  | "battle"
  | "camp"
  | "victory"
  | "defeat";
export interface Defender {
  id: number;
  kind: HeroKind;
  rank: 1 | 2 | 3;
  cooldown: number;
}
export interface Enemy {
  id: number;
  kind: "slime" | "swift" | "armored" | "boss";
  lane: Lane;
  position: number;
  hp: number;
  maxHp: number;
  slowUntil: number;
  burnUntil: number;
}
export interface BattleEffect {
  id: number;
  kind: "shot" | "burst" | "freeze" | "heal" | "supply";
  lane: Lane;
  position: number;
  until: number;
  slot?: number;
  damage?: number;
}
export interface DefenseRun {
  id: number;
  stage: number;
  phase: DefensePhase;
  wave: number;
  tick: number;
  waveTick: number;
  spawned: number;
  coins: number;
  energy: number;
  hp: number;
  maxHp: number;
  board: (Defender | null)[];
  enemies: Enemy[];
  effects: BattleEffect[];
  relics: string[];
  offered: string[];
  rng: number;
  nextId: number;
  kills: number;
  commands: Record<CommandId, number>;
  castAt: number;
  rewarded: boolean;
  captain: HeroKind;
  difficulty: Difficulty;
  stats: DefenseStats;
}
export interface DefenseState {
  sequence: number;
  shards: number;
  upgrades: Record<UpgradeId, number>;
  cleared: number[];
  best: Record<string, number>;
  chinese: boolean;
  stars: Record<string, number>;
  discoveries: string[];
  run: DefenseRun | null;
}
export type DefenseAction =
  | {
      type: "start";
      stage: number;
      replace?: boolean;
      captain?: HeroKind;
      difficulty?: Difficulty;
    }
  | { type: "camp"; runId: number; reward?: CampReward }
  | { type: "draft"; relicId: string; runId: number }
  | { type: "summon"; slot: number; runId: number }
  | { type: "move"; from: number; to: number; runId: number }
  | { type: "wave"; runId: number }
  | { type: "tick"; runId: number; steps?: number }
  | { type: "cast"; command: CommandId; runId: number }
  | { type: "upgrade"; upgrade: UpgradeId }
  | { type: "chinese"; value: boolean };
