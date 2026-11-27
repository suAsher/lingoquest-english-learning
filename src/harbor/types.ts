export type HarborPhase =
  | "briefing"
  | "order"
  | "delivery"
  | "equipment"
  | "battle"
  | "debrief"
  | "complete";
export type HarborEquipment = "multishot" | "burn" | "chain";
export type HarborLane = 0 | 1 | 2;
export type HarborHero = "ranger" | "mage" | "frost";
export interface HarborEnemy {
  id: number;
  kind: "slime" | "swift" | "armored";
  lane: HarborLane;
  hp: number;
  maxHp: number;
  position: number;
  slow: number;
  burn: number;
}
export interface HarborEffect {
  id: number;
  lane: HarborLane;
  kind: "arrow" | "fire" | "ice" | "strike" | "leak";
  position: number;
  source: HarborLane | null;
  damage: number;
}
export interface HarborRun {
  id: number;
  phase: HarborPhase;
  day: string;
  quantity: 2 | 3;
  gate: "left" | "right";
  order: string;
  delivery: "left" | "right" | null;
  repaired: boolean;
  equipment: HarborEquipment | null;
  board: HarborHero[];
  wave: number;
  tick: number;
  hp: number;
  maxHp: number;
  enemies: HarborEnemy[];
  spawned: number;
  defeated: number;
  leaks: number;
  energy: number;
  castAt: number;
  effects: HarborEffect[];
  assisted: string[];
  mistakes: number;
  feedback: string;
  outcome: "victory" | "defeat" | null;
  answer: string;
  spoken: boolean;
  battleAttempts?: {
    equipment: HarborEquipment;
    outcome: "victory" | "defeat";
    hp: number;
    leaks: number;
  }[];
}
export interface HarborRecord {
  runId: number;
  day: string;
  quantity: 2 | 3;
  gate: "left" | "right";
  equipment: HarborEquipment;
  outcome: "victory" | "defeat";
  hp: number;
  assisted: boolean;
  spoken: boolean;
}
export interface HarborState {
  sequence: number;
  run: HarborRun | null;
  history: HarborRecord[];
  practiceDays?: string[];
}
export type HarborAction =
  | { type: "start" }
  | { type: "briefing"; runId: number; quantity: number; gate: string }
  | { type: "order"; runId: number; value: string }
  | { type: "deliver"; runId: number; gate: "left" | "right" }
  | { type: "equip"; runId: number; equipment: HarborEquipment }
  | { type: "move"; runId: number; from: number; to: number }
  | { type: "tick"; runId: number; tick: number }
  | { type: "cast"; runId: number; lane: HarborLane }
  | { type: "hint"; runId: number }
  | { type: "answer"; runId: number; value: string }
  | { type: "spoken"; runId: number; value: boolean }
  | { type: "finish"; runId: number }
  | { type: "retry"; runId: number };
