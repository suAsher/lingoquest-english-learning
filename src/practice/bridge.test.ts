import { expect, it } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import { practiceUnits } from "./content";
import { getSessionStep } from "./engine";
import { applyPracticeToProgress, exposePracticePhrase, exposePracticeActivity, findPracticeForPhrase } from "./bridge";
import { getActivityIds, getActivityDefinition } from "../learning/activity-catalog";

it("connects exposure without crediting independent expression", () => {
  const initial = createInitialProgress();
  const next = exposePracticePhrase(
    initial,
    practiceUnits[0].expressions[0].phraseId,
  );
  expect(next.practice?.exposures).toHaveProperty(
    practiceUnits[0].expressions[0].phraseId,
  );
  expect(next.practice?.attempts).toEqual([]);
  expect(next.xp).toBe(0);
  expect(initial.practice?.attempts ?? []).toEqual([]);
});

it("puts actually practiced expressions into the existing word collection without inventing XP", () => {
  let progress = applyPracticeToProgress(createInitialProgress(), {
    type: "start",
    unitId: practiceUnits[0].id,
    mode: "quick",
    modality: "write",
  });
  const active = progress.practice!.active!;
  const step = getSessionStep(active);
  if (!step?.turn)
    throw new Error("quick session must contain an authored response");
  progress = applyPracticeToProgress(progress, {
    type: "submit",
    sessionId: active.id,
    stepId: step.id,
    value: step.turn.accepted[0],
  });
  expect(progress.experience.savedPhraseIds).toContain(step.phraseId);
  expect(progress.reviews[step.phraseId].due).toBe(localDate());
  expect(progress.practice?.attempts.at(-1)?.modality).toBe("write");
  expect(progress.xp).toBe(0);
});

it("connects a discovered expression and an old activity to practice without claiming skill", () => {
  const phraseId = "path-introductions-my-name";
  expect(findPracticeForPhrase(phraseId)).toBe("introductions");
  expect(findPracticeForPhrase("not-a-registered-phrase")).toBeUndefined();
  const activity = getActivityIds().find(id => getActivityDefinition(id)!.phraseIds.includes(phraseId));
  expect(activity).toBeDefined();
  const next = exposePracticeActivity(createInitialProgress(), activity!);
  expect(next.practice?.exposures[phraseId]).toBe(localDate());
  expect(next.practice?.attempts).toEqual([]);
  expect(next.practice?.reviews).toEqual({});
  expect(next.xp).toBe(0);
  expect(exposePracticeActivity(next, "clip:unknown")).toBe(next);
  expect(exposePracticePhrase(next, phraseId)).toBe(next);
});
