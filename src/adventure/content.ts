import type { Word } from "../learning/types";
import { foundationEncounters } from "./content-foundation";
import { connectedEncounters } from "./content-connected";
import type { LearningEncounter } from "./types";

const raw = [...foundationEncounters, ...connectedEncounters];
export const adventureEncounters: LearningEncounter[] = raw.map(
  (encounter) => ({
    ...encounter,
    intents: encounter.intents.map((intent) => ({
      ...intent,
      steps: intent.steps.map((step, index) => ({
        npc: step.npc,
        goal: step.goal,
        example: step.example,
        answers: [...step.answers],
        phraseId: `${encounter.id}-${intent.id}-${index + 1}`,
        explanation: step.explanation,
      })),
    })),
  }),
);
export const adventurePhrases: Word[] = raw.flatMap((encounter) =>
  encounter.intents.flatMap((intent) =>
    intent.steps.map((step, index) => ({
      id: `${encounter.id}-${intent.id}-${index + 1}`,
      kind: "expression" as const,
      english: step.example,
      meaning: step.translation,
      phonetic: "",
      example: step.example,
      translation: step.translation,
    })),
  ),
);
export const getEncounterDefinition = (id: string) =>
  adventureEncounters.find((encounter) => encounter.id === id);
