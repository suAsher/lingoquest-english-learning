import { expect, it } from "vitest";
import { adventureEncounters, adventurePhrases } from "./content";
import { learningUnits } from "../path";
import { allExperiencePhrases } from "../learning/content-registry";

it("offers eight original life topics, three meaningful supplies and two input turns each", () => {
  expect(adventureEncounters).toHaveLength(8);
  expect(adventurePhrases).toHaveLength(48);
  expect(new Set(adventurePhrases.map((p) => p.id)).size).toBe(48);
  for (const encounter of adventureEncounters) {
    expect(learningUnits.some((u) => u.id === encounter.unitId)).toBe(true);
    expect(encounter.intents.map((i) => i.reward).sort()).toEqual([
      "coins",
      "energy",
      "repair",
    ]);
    for (const intent of encounter.intents) {
      expect(intent.steps).toHaveLength(2);
      for (const step of intent.steps) {
        expect(step.answers).toContain(step.example);
        expect(step.goal.length).toBeGreaterThan(5);
        expect(allExperiencePhrases.some((p) => p.id === step.phraseId)).toBe(
          true,
        );
      }
    }
  }
});
