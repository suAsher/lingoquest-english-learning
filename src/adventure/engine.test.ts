import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { reduceDefense } from "../defense/engine";
import { adventureEncounters } from "./content";
import {
  applyAdventureAction,
  getActiveEncounter,
  getRecommendedEncounter,
} from "./engine";
import { parseAdventureState } from "./state";
import type { Progress } from "../learning/types";

const today = new Date(2026, 9, 28),
  tomorrow = new Date(2026, 9, 29);
const topic = adventureEncounters[0],
  intent = topic.intents[0];
function begin(progress = createInitialProgress(), context = {}) {
  return applyAdventureAction(
    progress,
    { type: "start", encounterId: topic.id, intentId: intent.id, ...context },
    today,
  ).progress;
}
function complete(progress: Progress, date = today) {
  const current = getActiveEncounter(progress)!;
  let p = progress;
  for (const step of current.intent.steps.slice(current.attempt.step))
    p = applyAdventureAction(
      p,
      { type: "answer", attemptId: current.attempt.id, value: step.example },
      date,
    ).progress;
  return p;
}
function camp(): Progress {
  let p = createInitialProgress();
  p = { ...p, defense: reduceDefense(p.defense, { type: "start", stage: 1 }) };
  return {
    ...p,
    defense: {
      ...p.defense,
      run: {
        ...p.defense.run!,
        phase: "camp" as const,
        wave: 3,
        offered: [],
        stats: { ...p.defense.run!.stats, clearedWaves: 2 },
      },
    },
  };
}
describe("life English with explicit evidence and useful battle supplies", () => {
  it("resumes a preserved older attempt without changing its evidence or issuing a supply", () => {
    let p = begin();
    const first = p.adventure.activeAttemptId!,
      original = p.adventure.attempts[first];
    const other = adventureEncounters[1];
    p = applyAdventureAction(
      p,
      { type: "start", encounterId: other.id, intentId: other.intents[0].id },
      today,
    ).progress;
    const defense = p.defense;
    p = applyAdventureAction(
      p,
      { type: "resume", attemptId: first },
      tomorrow,
    ).progress;
    expect(p.adventure.activeAttemptId).toBe(first);
    expect(p.adventure.attempts[first]).toBe(original);
    expect(p.defense).toBe(defense);
    expect(
      applyAdventureAction(p, { type: "resume", attemptId: first }, tomorrow)
        .progress,
    ).toBe(p);
    expect(
      applyAdventureAction(p, { type: "resume", attemptId: "enc-999" }, today)
        .accepted,
    ).toBe(false);
  });
  it("supports all twenty-four intentions with independently matched responses and exact save order", () => {
    let p = createInitialProgress();
    for (const encounter of adventureEncounters)
      for (const target of encounter.intents) {
        p = applyAdventureAction(
          p,
          { type: "start", encounterId: encounter.id, intentId: target.id },
          today,
        ).progress;
        p = complete(p);
        p = applyAdventureAction(
          p,
          { type: "collect", attemptId: p.adventure.activeAttemptId! },
          today,
        ).progress;
        expect(
          JSON.stringify(
            parseAdventureState(JSON.parse(JSON.stringify(p.adventure))),
          ),
        ).toBe(JSON.stringify(p.adventure));
      }
    expect(Object.values(p.adventure.attempts)).toHaveLength(24);
    expect(p.adventure.daily["2026-10-28"].missions).toHaveLength(24);
    expect(Object.keys(p.reviews)).toHaveLength(48);
    expect(adventureEncounters).toContain(getRecommendedEncounter(p));
    expect(p.xp).toBe(0);
  });
  it("saves two actual responses, counts their completion day, and never invents XP or mastery", () => {
    let p = begin();
    expect(getActiveEncounter(p)!.attempt.step).toBe(0);
    p = complete(p, tomorrow);
    const active = getActiveEncounter(p)!;
    expect(active.attempt.responses).toEqual(
      intent.steps.map((s) => s.example),
    );
    expect(active.attempt.completedOn).toBe("2026-10-29");
    expect(p.adventure.daily["2026-10-29"].missions).toEqual([
      active.attempt.id,
    ]);
    expect(p.adventure.daily["2026-10-28"]).toBeUndefined();
    expect(p.xp).toBe(0);
    expect(p.reviews).toEqual({});
    expect(
      parseAdventureState(JSON.parse(JSON.stringify(p.adventure))),
    ).toEqual(p.adventure);
  });
  it("gives a matching camp supply exactly once and keeps the original response record", () => {
    let p = camp();
    const coins = p.defense.run!.coins;
    p = begin(p, { runId: p.defense.run!.id, campWave: 3 });
    p = complete(p);
    const active = getActiveEncounter(p)!;
    expect(p.defense.run!.coins).toBe(coins + 60);
    expect(p.defense.run!.phase).toBe("draft");
    expect(active.attempt.rewardClaimed).toBe(true);
    expect(p.adventure.guideSteps).toContain("camp");
    expect(
      applyAdventureAction(
        p,
        {
          type: "answer",
          attemptId: active.attempt.id,
          value: intent.steps[1].example,
        },
        today,
      ).progress,
    ).toBe(p);
  });
  it("allows completing saved learning after leaving camp without issuing a late battle reward", () => {
    let p = begin(camp(), { runId: 1, campWave: 3 });
    p = { ...p, defense: reduceDefense(p.defense, { type: "camp", runId: 1 }) };
    const coins = p.defense.run!.coins;
    p = complete(p);
    expect(p.defense.run!.coins).toBe(coins);
    expect(getActiveEncounter(p)!.attempt.rewardClaimed).toBe(false);
  });
  it("honestly separates unmatched examples, revealed hints and self-checked responses", () => {
    let p = begin();
    const id = p.adventure.activeAttemptId!;
    const wrong = applyAdventureAction(
      p,
      {
        type: "answer",
        attemptId: id,
        value: "Could I have a different snack?",
      },
      today,
    );
    expect(wrong.accepted).toBe(false);
    expect(wrong.message).toContain("示例");
    expect(getActiveEncounter(wrong.progress)!.attempt.step).toBe(0);
    expect(
      applyAdventureAction(
        p,
        {
          type: "self-check",
          attemptId: id,
          value: "I would like another snack.",
        },
        today,
      ).accepted,
    ).toBe(false);
    p = applyAdventureAction(
      p,
      { type: "hint", attemptId: id },
      today,
    ).progress;
    p = applyAdventureAction(
      p,
      {
        type: "self-check",
        attemptId: id,
        value: "I would like another snack.",
      },
      today,
    ).progress;
    p = complete(p);
    expect(getActiveEncounter(p)!.attempt.selfChecked).toBe(true);
    expect(getActiveEncounter(p)!.attempt.hintedSteps).toEqual([0]);
    expect(
      parseAdventureState(JSON.parse(JSON.stringify(p.adventure))),
    ).toEqual(p.adventure);
  });
  it("collects only on request and labels spoken work as a self-report without XP", () => {
    let p = complete(begin());
    const id = p.adventure.activeAttemptId!;
    p = applyAdventureAction(
      p,
      { type: "collect", attemptId: id },
      today,
    ).progress;
    expect(
      intent.steps.every((s) => p.reviews[s.phraseId]?.interval === 0),
    ).toBe(true);
    expect(p.xp).toBe(0);
    p = applyAdventureAction(
      p,
      { type: "spoken", attemptId: id },
      tomorrow,
    ).progress;
    expect(getActiveEncounter(p)!.attempt.spokenOn).toBe("2026-10-29");
    expect(p.games.spokenDays).toEqual(["2026-10-29"]);
    expect(
      applyAdventureAction(p, { type: "spoken", attemptId: id }, tomorrow)
        .progress,
    ).toBe(p);
  });
  it("resumes an unfinished camp intent and rejects stale IDs and impossible contexts", () => {
    const p = begin(camp(), { runId: 1, campWave: 3 });
    expect(begin(p, { runId: 1, campWave: 3 }).adventure.sequence).toBe(1);
    expect(
      applyAdventureAction(
        p,
        { type: "answer", attemptId: "enc-999", value: "hello" },
        today,
      ).accepted,
    ).toBe(false);
    for (const id of ["__proto__", "constructor", "toString"])
      expect(
        applyAdventureAction(p, { type: "resume", attemptId: id }, today)
          .accepted,
      ).toBe(false);
    expect(() => begin(p, { runId: 2, campWave: 3 })).toThrow();
    expect(() =>
      applyAdventureAction(
        p,
        { type: "start", encounterId: "fake", intentId: "fake" },
        today,
      ),
    ).toThrow();
    expect(() =>
      applyAdventureAction(
        p,
        {
          type: "answer",
          attemptId: p.adventure.activeAttemptId!,
          value: "x".repeat(501),
        },
        today,
      ),
    ).toThrow();
  });
  it("recommends the current camp, then unfinished life topics and preserves guide choices", () => {
    expect(getRecommendedEncounter(camp()).id).toBe(topic.id);
    let p = complete(begin());
    expect(getRecommendedEncounter(p).id).toBe(adventureEncounters[1].id);
    p = applyAdventureAction(
      p,
      { type: "dismiss-guide", value: true },
      today,
    ).progress;
    expect(p.adventure.guideDismissed).toBe(true);
    expect(getActiveEncounter(createInitialProgress())).toBeNull();
  });
  it("keeps partial work safe, resumes practice and makes hints and guide changes idempotent", () => {
    let p = begin();
    const id = p.adventure.activeAttemptId!;
    expect(begin(p)).toBe(p);
    expect(
      applyAdventureAction(p, { type: "collect", attemptId: id }, today)
        .accepted,
    ).toBe(false);
    expect(
      applyAdventureAction(p, { type: "spoken", attemptId: id }, today)
        .accepted,
    ).toBe(false);
    expect(
      applyAdventureAction(
        p,
        { type: "answer", attemptId: id, value: "  " },
        today,
      ).accepted,
    ).toBe(false);
    p = applyAdventureAction(
      p,
      { type: "hint", attemptId: id },
      today,
    ).progress;
    expect(
      applyAdventureAction(p, { type: "hint", attemptId: id }, today).progress,
    ).toBe(p);
    expect(
      applyAdventureAction(p, { type: "dismiss-guide", value: false }, today)
        .progress,
    ).toBe(p);
    const other = adventureEncounters[1];
    p = applyAdventureAction(
      p,
      { type: "start", encounterId: other.id, intentId: other.intents[0].id },
      today,
    ).progress;
    expect(
      applyAdventureAction(
        p,
        { type: "answer", attemptId: id, value: intent.steps[0].example },
        today,
      ).accepted,
    ).toBe(false);
    expect(p.adventure.attempts[id].step).toBe(0);
    expect(() =>
      begin({
        ...p,
        adventure: { ...p.adventure, sequence: 999999, activeAttemptId: null },
      }),
    ).toThrow("容量");
    expect(() =>
      applyAdventureAction(
        p,
        { type: "dismiss-guide", value: 1 as unknown as boolean },
        today,
      ),
    ).toThrow();
  });
  it("applies each valid camp reward and does not convert game supplies to English XP", () => {
    for (const target of topic.intents) {
      let p = camp();
      p = {
        ...p,
        defense: {
          ...p.defense,
          run: { ...p.defense.run!, hp: 50, energy: 0 },
        },
      };
      const previous = p.defense.run!;
      p = applyAdventureAction(
        p,
        {
          type: "start",
          encounterId: topic.id,
          intentId: target.id,
          runId: 1,
          campWave: 3,
        },
        today,
      ).progress;
      p = complete(p);
      if (target.reward === "coins")
        expect(p.defense.run!.coins).toBe(previous.coins + 60);
      if (target.reward === "repair") expect(p.defense.run!.hp).toBe(75);
      if (target.reward === "energy") expect(p.defense.run!.energy).toBe(3);
      expect(p.xp).toBe(0);
    }
  });
});
