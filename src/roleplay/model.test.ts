import { describe, expect, it } from "vitest";
import {
  addDays,
  createCard,
  dueCards,
  mergeObjectives,
  normalizeCards,
  normalizeSource,
  normalizeTurnText,
  parseRoleplaySession,
  reviewCard,
  sanitizeDebrief,
} from "./model";
import { findScenario, isScenarioId, roleplayScenarios } from "./scenarios";

const SESSION = "6b0f5c8e-2d4a-4c1e-9f3a-1a2b3c4d5e6f";
const CARD = "0e7d2a10-7a6f-4b8e-8c1d-2f3e4a5b6c7d";

describe("scenarios", () => {
  it("are complete, unique and fictional", () => {
    const ids = roleplayScenarios.map((scenario) => scenario.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const scenario of roleplayScenarios) {
      expect(scenario.objectives.length).toBeGreaterThanOrEqual(2);
      expect(scenario.objectives.length).toBeLessThanOrEqual(4);
      expect(new Set(scenario.objectives.map((item) => item.id)).size).toBe(
        scenario.objectives.length,
      );
      expect(scenario.starterEn.length).toBeLessThanOrEqual(600);
      expect(scenario.keyExpressions.length).toBeGreaterThan(0);
    }
    expect(isScenarioId("incident-update")).toBe(true);
    expect(isScenarioId("cafe")).toBe(false);
    expect(findScenario("nope")).toBeUndefined();
  });
});

describe("turn input", () => {
  it("accepts trimmed plain text within the limit", () => {
    expect(normalizeTurnText("  Hello   there \r\n")).toBe("Hello there");
    expect(() => normalizeTurnText("")).toThrow();
    expect(() => normalizeTurnText("x".repeat(401))).toThrow();
    expect(() => normalizeTurnText("bad\u0007text")).toThrow();
    expect(() => normalizeTurnText(42)).toThrow();
    expect(normalizeSource("transcript")).toBe("transcript");
    expect(() => normalizeSource("voice")).toThrow();
  });
});

describe("debrief sanitizing", () => {
  const user = ["Sorry for the problem.", "We is checking the servers now."];
  const ids = ["acknowledge", "status", "next-update"];

  it("keeps only evidence the learner actually wrote", () => {
    const result = sanitizeDebrief(
      {
        objectives: [
          { id: "acknowledge", met: true, evidence: "sorry for  THE problem" },
          { id: "status", met: true, evidence: "We are checking" },
          { id: "next-update", met: false, evidence: null },
          { id: "invented", met: true, evidence: "Sorry" },
        ],
        suggestions: [
          {
            original: "We is checking the servers now",
            better: "We are checking the servers now.",
            whyZh: "主谓一致。",
            category: "grammar",
          },
          {
            original: "Sorry for the problem",
            better: "Sorry for the problem.",
            whyZh: "没有变化。",
            category: "naturalness",
          },
          {
            original: "Never said",
            better: "x",
            whyZh: "y",
            category: "grammar",
          },
        ],
        expressions: [
          { en: "I'll keep you posted.", zh: "我会随时同步。", example: "" },
          { en: "Two", zh: "二", example: "" },
          { en: "Three", zh: "三", example: "" },
          { en: "Four", zh: "四", example: "" },
        ],
        summaryZh: "很好。",
      },
      user,
      ids,
    );
    expect(result.objectives).toEqual([
      { id: "acknowledge", met: true, evidence: "sorry for THE problem" },
      { id: "status", met: false, evidence: null },
      { id: "next-update", met: false, evidence: null },
    ]);
    expect(result.suggestions).toHaveLength(1);
    expect(result.expressions).toHaveLength(3);
    expect(result.summaryZh).toBe("很好。");
  });

  it("survives garbage without throwing", () => {
    const result = sanitizeDebrief("nonsense", user, ids);
    expect(result.objectives.every((item) => !item.met)).toBe(true);
    expect(result.suggestions).toEqual([]);
    expect(result.summaryZh).toBe("");
  });
});

describe("objectives", () => {
  it("only move forward", () => {
    const ids = ["a", "b"];
    const first = mergeObjectives({}, { a: true, b: "yes" }, ids);
    expect(first).toEqual({ a: "likely_met", b: "open" });
    expect(mergeObjectives(first, { a: false, b: true }, ids)).toEqual({
      a: "likely_met",
      b: "likely_met",
    });
  });
});

describe("session parsing", () => {
  const base = {
    id: SESSION,
    scenarioId: "clarify-request",
    status: "active",
    turns: [
      { id: "t1", role: "partner", text: "Hey.", at: "2026-11-28T00:00:00Z" },
      {
        id: "t2",
        role: "user",
        text: "Sure, what do you need?",
        source: "typed",
        at: "2026-11-28T00:00:01Z",
      },
    ],
    objectives: { scope: "likely_met", extra: "likely_met" },
    debrief: null,
    revision: 2,
    createdAt: "2026-11-28T00:00:00Z",
    updatedAt: "2026-11-28T00:00:01Z",
  };
  it("normalizes known objectives and rejects malformed sessions", () => {
    const session = parseRoleplaySession(base);
    expect(session.objectives).toEqual({
      scope: "likely_met",
      deadline: "open",
      recap: "open",
    });
    expect(() => parseRoleplaySession({ ...base, scenarioId: "x" })).toThrow();
    expect(() => parseRoleplaySession({ ...base, revision: 0 })).toThrow();
    expect(() =>
      parseRoleplaySession({
        ...base,
        turns: [{ ...base.turns[1], source: "voice" }],
      }),
    ).toThrow();
  });
  it("parses a stored debrief", () => {
    const session = parseRoleplaySession({
      ...base,
      status: "finished",
      debrief: {
        objectives: [{ id: "scope", met: true, evidence: "what do you need" }],
        suggestions: [
          { original: "a", better: "b", whyZh: "c", category: "grammar" },
          { original: "a", better: "b", whyZh: "c", category: "other" },
        ],
        expressions: [
          { en: "Got it.", zh: "明白了。", example: "Got it, thanks." },
        ],
        summaryZh: "好",
      },
    });
    expect(session.debrief?.objectives[0]).toEqual({
      id: "scope",
      met: true,
      evidence: "what do you need",
    });
    expect(session.debrief?.objectives[1].met).toBe(false);
    expect(session.debrief?.suggestions).toHaveLength(1);
  });
});

describe("expression cards", () => {
  const card = () =>
    createCard(
      { en: "I'll keep you posted.", zh: "我会随时同步。", example: "" },
      { scenarioId: "incident-update", sessionId: SESSION },
      "2026-11-28",
      CARD,
      new Date("2026-11-28T03:00:00Z"),
    );

  it("schedule with 1/3/7/14/30 day intervals", () => {
    const first = card();
    expect(first.srs).toEqual({
      interval: 1,
      dueDay: "2026-11-29",
      lastDay: null,
      reviews: 0,
    });
    const recalled = reviewCard(first, "recalled", "2026-11-29");
    expect(recalled.srs.interval).toBe(3);
    expect(recalled.srs.dueDay).toBe("2026-12-02");
    expect(reviewCard(recalled, "partial", "2026-12-02").srs.interval).toBe(3);
    expect(reviewCard(recalled, "forgot", "2026-12-02").srs.interval).toBe(1);
    let top = first;
    for (let index = 0; index < 8; index += 1)
      top = reviewCard(top, "recalled", "2026-12-01");
    expect(top.srs.interval).toBe(30);
    expect(top.srs.reviews).toBe(8);
  });

  it("validate decks and find due cards", () => {
    const value = card();
    expect(normalizeCards([value])).toEqual([value]);
    expect(() => normalizeCards([value, value])).toThrow();
    expect(() => normalizeCards({})).toThrow();
    expect(() =>
      normalizeCards([{ ...value, srs: { ...value.srs, interval: 2 } }]),
    ).toThrow();
    expect(() => normalizeCards([{ ...value, en: "" }])).toThrow();
    expect(dueCards([value], "2026-11-28")).toHaveLength(0);
    expect(dueCards([value], "2026-11-29")).toHaveLength(1);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(() => addDays("bad", 1)).toThrow();
  });
});
