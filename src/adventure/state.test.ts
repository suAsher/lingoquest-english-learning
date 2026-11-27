import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { createInitialAdventure } from "./defaults";
import { applyAdventureAction, getActiveEncounter } from "./engine";
import { adventureEncounters } from "./content";
import { parseAdventureState } from "./state";
import type { AdventureState } from "./types";

const date = new Date(2026, 9, 28),
  topic = adventureEncounters[0],
  intent = topic.intents[0];
function fresh(completed = false): AdventureState {
  let p = applyAdventureAction(
    createInitialProgress(),
    { type: "start", encounterId: topic.id, intentId: intent.id },
    date,
  ).progress;
  if (completed)
    for (const step of intent.steps)
      p = applyAdventureAction(
        p,
        {
          type: "answer",
          attemptId: p.adventure.activeAttemptId!,
          value: step.example,
        },
        date,
      ).progress;
  return p.adventure;
}
const report = {
  runId: 1,
  stage: 1,
  difficulty: "story" as const,
  captain: "ranger" as const,
  day: "2026-10-28",
  outcome: "defeat" as const,
  waves: 0,
  hp: 0,
  maxHp: 100,
  leaksByLane: [1, 2, 3] as [number, number, number],
  damageByHero: { ranger: 1, mage: 0, frost: 0 },
  relics: ["rapid"],
  commands: { strike: 0, freeze: 0, repair: 0, supply: 0 },
};
describe("strict adventure evidence boundary", () => {
  it("round-trips default, partial, completed and journal states in exact CAS order", () => {
    for (const state of [
      createInitialAdventure(),
      fresh(),
      fresh(true),
      { ...fresh(true), reports: [report] },
    ]) {
      const raw = JSON.stringify(state);
      expect(JSON.stringify(parseAdventureState(JSON.parse(raw)))).toBe(raw);
    }
  });
  it("rejects fabricated response progress, misleading assistance flags and invalid contexts", () => {
    const corruptions: ((raw: any) => void)[] = [
      (r) => (r.sequence = -1),
      (r) => (r.activeAttemptId = "enc-9"),
      (r) => (r.guideSteps = ["fake"]),
      (r) => (r.guideSteps = ["wave", "wave"]),
      (r) => (r.attempts["enc-1"].id = "enc-2"),
      (r) => (r.attempts["enc-1"].encounterId = "fake"),
      (r) => (r.attempts["enc-1"].intentId = "fake"),
      (r) => (r.attempts["enc-1"].runId = 1),
      (r) => (r.attempts["enc-1"].campWave = 5),
      (r) => (r.attempts["enc-1"].startedOn = "2026-02-30"),
      (r) => (r.attempts["enc-1"].completedOn = "2026-10-28"),
      (r) => (r.attempts["enc-1"].responses = ["invented"]),
      (r) => (r.attempts["enc-1"].hintedSteps = [1]),
      (r) => (r.attempts["enc-1"].mistakes = Infinity),
      (r) => (r.attempts["enc-1"].rewardClaimed = true),
      (r) => (r.attempts["enc-1"].selfChecked = true),
      (r) => (r.attempts["enc-1"].spokenOn = "2026-10-28"),
      (r) => {
        r.attempts["enc-1"].step = 1;
        r.attempts["enc-1"].responses = ["invented"];
      },
      (r) => {
        r.attempts["enc-1"].step = 1;
        r.attempts["enc-1"].responses = [" "];
      },
    ];
    for (const corrupt of corruptions) {
      const raw = structuredClone(fresh());
      corrupt(raw);
      expect(() => parseAdventureState(raw)).toThrow();
    }
    for (const raw of [
      null,
      {},
      [],
      { ...fresh(), attempts: [] },
      { ...fresh(), daily: [] },
      { ...fresh(), reports: {} },
      { ...fresh(), sequence: 0 },
    ])
      expect(() => parseAdventureState(raw)).toThrow();
  });
  it("rejects duplicate or orphan daily facts and dates that contradict completion", () => {
    const corruptions: ((raw: any) => void)[] = [
      (r) => (r.daily = {}),
      (r) => (r.daily["2026-02-30"] = { waves: ["1:1"], missions: [] }),
      (r) => (r.daily["2026-10-29"] = { waves: [], missions: ["enc-1"] }),
      (r) => (r.daily["2026-10-29"] = { waves: [], missions: ["enc-999"] }),
      (r) => (r.daily["2026-10-29"] = { waves: [], missions: [] }),
      (r) => (r.daily["2026-10-29"] = { waves: ["1:6"], missions: [] }),
      (r) => {
        r.daily["2026-10-28"].waves = ["1:2"];
        r.daily["2026-10-29"] = { waves: ["1:2"], missions: [] };
      },
      (r) =>
        (r.attempts["enc-1"].responses[0] =
          "not an accepted independent response"),
      (r) => (r.attempts["enc-1"].spokenOn = "2026-10-27"),
      (r) => (r.attempts["enc-1"].completedOn = "2026-10-27"),
    ];
    for (const corrupt of corruptions) {
      const raw = structuredClone(fresh(true));
      corrupt(raw);
      expect(() => parseAdventureState(raw)).toThrow();
    }
  });
  it("rejects impossible reports and bounds arrays rather than trusting imported files", () => {
    const corruptions: ((raw: any) => void)[] = [
      (r) => (r.reports = [report, report]),
      (r) => (r.reports[0].runId = 0),
      (r) => (r.reports[0].stage = 9),
      (r) => (r.reports[0].difficulty = "fake"),
      (r) => (r.reports[0].captain = "fake"),
      (r) => (r.reports[0].day = "bad"),
      (r) => (r.reports[0].outcome = "victory"),
      (r) => (r.reports[0].waves = 6),
      (r) => (r.reports[0].hp = 101),
      (r) => (r.reports[0].maxHp = 251),
      (r) => (r.reports[0].leaksByLane = [1, 2]),
      (r) => (r.reports[0].damageByHero.ranger = -1),
      (r) => (r.reports[0].relics = ["fake"]),
      (r) => (r.reports[0].relics = ["rapid", "rapid"]),
      (r) => (r.reports[0].commands.strike = NaN),
      (r) => (r.reports = Array.from({ length: 51 }, () => report)),
      (r) => (r.guideSteps = Array(6).fill("wave")),
    ];
    for (const corrupt of corruptions) {
      const raw = structuredClone({
        ...createInitialAdventure(),
        reports: [report],
      });
      corrupt(raw);
      expect(() => parseAdventureState(raw)).toThrow();
    }
  });
  it("accepts a deliberately labelled self-check without calling it independent recall", () => {
    let p = applyAdventureAction(
      createInitialProgress(),
      { type: "start", encounterId: topic.id, intentId: intent.id },
      date,
    ).progress;
    const id = p.adventure.activeAttemptId!;
    p = applyAdventureAction(p, { type: "hint", attemptId: id }, date).progress;
    p = applyAdventureAction(
      p,
      {
        type: "self-check",
        attemptId: id,
        value: "I would prefer a cheese sandwich.",
      },
      date,
    ).progress;
    expect(getActiveEncounter(p)!.attempt.selfChecked).toBe(true);
    expect(parseAdventureState(p.adventure)).toEqual(p.adventure);
  });
});
