import type { CampReward } from "./types";

export interface RawStep {
  npc: string;
  goal: string;
  example: string;
  answers: string[];
  explanation: string;
  translation: string;
}
export interface RawEncounter {
  id: string;
  stage: number;
  title: string;
  npc: string;
  scene: string;
  unitId: string;
  intents: {
    id: string;
    title: string;
    reward: CampReward;
    steps: RawStep[];
  }[];
}
export const line = (
  npc: string,
  goal: string,
  example: string,
  translation: string,
  answers: string[] = [],
  explanation = "先表达需求，再接住对方的追问。参考只是有限示例，可以用自己的表达自查继续。",
): RawStep => ({
  npc,
  goal,
  example,
  answers: [example, ...answers],
  explanation,
  translation,
});
