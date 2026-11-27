import type { Topic } from "../../experience/types";
export interface ClipSeed {
  title: string;
  first: [english: string, chinese: string];
  last: [english: string, chinese: string];
  wrong: [string, string];
  explanation: string;
}
export interface ClipGroup {
  unitId: string;
  topic: Topic;
  clips: [ClipSeed, ClipSeed, ClipSeed];
}
