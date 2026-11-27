import type { CommandId, HeroKind } from "../defense/types";
import type { Progress } from "../learning/types";

export type CampReward = "coins" | "repair" | "energy";
export type GuideStep = "summon" | "merge" | "wave" | "command" | "camp";
export interface EncounterStep {
  npc: string;
  goal: string;
  example: string;
  answers: string[];
  phraseId: string;
  explanation: string;
}
export interface EncounterIntent {
  id: string;
  title: string;
  reward: CampReward;
  steps: EncounterStep[];
}
export interface LearningEncounter {
  id: string;
  stage: number;
  title: string;
  npc: string;
  scene: string;
  unitId: string;
  intents: EncounterIntent[];
}
export interface EncounterAttempt {
  id: string;
  encounterId: string;
  intentId: string;
  runId: number | null;
  campWave: 3 | 5 | null;
  step: number;
  responses: string[];
  hintedSteps: number[];
  mistakes: number;
  startedOn: string;
  completedOn: string | null;
  rewardClaimed: boolean;
  selfChecked: boolean;
  spokenOn: string | null;
}
export interface AdventureDay {
  waves: string[];
  missions: string[];
}
export interface BattleReport {
  runId: number;
  stage: number;
  difficulty: "story" | "veteran" | "elite";
  captain: HeroKind;
  day: string;
  outcome: "victory" | "defeat";
  waves: number;
  hp: number;
  maxHp: number;
  leaksByLane: [number, number, number];
  damageByHero: Record<HeroKind, number>;
  relics: string[];
  commands: Record<CommandId, number>;
}
export interface AdventureState {
  sequence: number;
  guideDismissed: boolean;
  guideSteps: GuideStep[];
  attempts: Record<string, EncounterAttempt>;
  activeAttemptId: string | null;
  daily: Record<string, AdventureDay>;
  reports: BattleReport[];
}
export type AdventureAction =
  | { type: "resume"; attemptId: string }
  | {
      type: "start";
      encounterId: string;
      intentId: string;
      runId?: number;
      campWave?: 3 | 5;
    }
  | { type: "answer"; attemptId: string; value: string }
  | { type: "hint"; attemptId: string }
  | { type: "self-check"; attemptId: string; value: string }
  | { type: "collect"; attemptId: string }
  | { type: "spoken"; attemptId: string }
  | { type: "dismiss-guide"; value: boolean };
export interface AdventureFeedback {
  accepted: boolean;
  complete: boolean;
  message: string;
}
export interface AdventureResult extends AdventureFeedback {
  progress: Progress;
}
