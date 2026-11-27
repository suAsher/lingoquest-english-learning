import { describe, expect, it } from "vitest";
import {
  conversationScenarios,
  createConversationContext,
  getConversationNarration,
  getConversationScenario,
  getConversationTurn,
} from "./content";
import type {
  ScenarioId,
  Slots,
  VariantId,
  ConversationTurn,
} from "./content-types";

const variants: VariantId[] = ["practice", "baseline", "followup"];
function walk(scenario: ScenarioId, variant: VariantId) {
  const start = createConversationContext(scenario, variant);
  const paths: ConversationTurn[][] = [];
  function visit(node: string, slots: Slots, trace: ConversationTurn[]) {
    expect(trace.length).toBeLessThan(5);
    const turn = getConversationTurn(scenario, variant, node, slots);
    expect(turn, `${scenario}/${variant}/${node}`).not.toBeNull();
    for (const choice of turn!.choices) {
      const next = [...trace, turn!];
      if (choice.next)
        visit(choice.next, { ...slots, ...choice.updates }, next);
      else paths.push(next);
    }
  }
  visit(start.nodeId, start.slots, []);
  return paths;
}

describe("twelve connected authored conversations", () => {
  it("ships twelve distinct scenes with safe lookup boundaries", () => {
    expect(conversationScenarios.map((x) => x.id)).toEqual([
      "cafe",
      "directions",
      "appointment",
      "shopping",
      "hotel",
      "restaurant",
      "transport",
      "help",
      "social",
      "work",
      "story",
      "weekend",
    ]);
    expect(getConversationScenario("unknown")).toBeUndefined();
    expect(getConversationTurn("cafe", "practice", "unknown", {})).toBeNull();
    for (const scene of conversationScenarios)
      expect(getConversationScenario(scene.id)).toEqual(scene);
  });
  it.each(variants)(
    "every reachable %s path has 3–5 complete turns and specific feedback",
    (variant) => {
      for (const scene of conversationScenarios) {
        const paths = walk(scene.id, variant);
        expect(paths.length).toBeGreaterThan(2);
        expect(
          new Set(paths.map((path) => path.map((t) => t.id).join(","))).size,
        ).toBeGreaterThan(1);
        for (const path of paths) {
          expect(path.length).toBeGreaterThanOrEqual(3);
          expect(path.length).toBeLessThanOrEqual(5);
          for (const turn of path) {
            expect([
              "request",
              "clarify",
              "confirm",
              "change",
              "reason",
              "compare",
              "preference",
              "describe",
              "past",
              "plan",
              "offer",
              "problem",
            ]).toContain(turn.expressionId);
            expect(turn.partner.length).toBeGreaterThan(8);
            expect(turn.intent.length).toBeGreaterThan(4);
            expect(turn.focus.length).toBeGreaterThan(8);
            expect(new Set(turn.choices.map((c) => c.id)).size).toBe(
              turn.choices.length,
            );
            for (const choice of turn.choices) {
              expect(choice.labelZh.length).toBeGreaterThan(1);
              expect(new Set(choice.accepted).size).toBeGreaterThanOrEqual(2);
              expect(choice.accepted.every((text) => text.length > 3)).toBe(
                true,
              );
            }
          }
        }
      }
    },
  );
  it("keeps ordinary, first-day and seventh-day opening contexts distinct", () => {
    for (const scene of conversationScenarios) {
      const opening = variants.map((variant) => {
        const start = createConversationContext(scene.id, variant);
        return getConversationTurn(
          scene.id,
          variant,
          start.nodeId,
          start.slots,
        )!.partner;
      });
      expect(new Set(opening).size).toBe(3);
    }
  });
  it("carries the selected drink into stock handling and the final order", () => {
    const start = createConversationContext("cafe", "practice");
    const opening = getConversationTurn(
      "cafe",
      "practice",
      start.nodeId,
      start.slots,
    )!;
    const unavailable = opening.choices[0];
    const chosen = { ...start.slots, ...unavailable.updates };
    const stock = getConversationTurn(
      "cafe",
      "practice",
      unavailable.next!,
      chosen,
    )!;
    expect(stock.partner.toLowerCase()).toContain(chosen.drink);
    expect(opening.choices[1].next).not.toBe(unavailable.next);
    let slots = { ...chosen, ...stock.choices[0].updates };
    let node = stock.choices[0].next!;
    while (node !== "confirm") {
      const turn = getConversationTurn("cafe", "practice", node, slots)!;
      slots = { ...slots, ...turn.choices[0].updates };
      node = turn.choices[0].next!;
    }
    const confirmation = getConversationTurn("cafe", "practice", node, slots)!;
    expect(confirmation.partner.toLowerCase()).toContain(slots.drink);
    expect(confirmation.partner.toLowerCase()).toContain(slots.size);
    expect(confirmation.partner.toLowerCase()).toContain(slots.service);
  });
  it("routes change with the destination and clarification leads back into that route", () => {
    const start = createConversationContext("directions", "practice");
    const opening = getConversationTurn(
      "directions",
      "practice",
      start.nodeId,
      start.slots,
    )!;
    const views = opening.choices.map(
      (choice) =>
        getConversationTurn("directions", "practice", choice.next!, {
          ...start.slots,
          ...choice.updates,
        })!,
    );
    expect(views[0].partner).not.toBe(views[1].partner);
    expect(views[0].partner.toLowerCase()).toContain("left");
    expect(views[1].partner.toLowerCase()).toContain("right");
    const clarify = views[0].choices.find(
      (choice) => choice.next === "repeat",
    )!;
    const repeated = getConversationTurn("directions", "practice", "repeat", {
      ...start.slots,
      ...opening.choices[0].updates,
      ...clarify.updates,
    })!;
    expect(repeated.partner.toLowerCase()).toContain("left");
    expect(repeated.partner.toLowerCase()).not.toContain("right");
  });
  it("remembers the proposed day and revised time in appointment confirmation", () => {
    const start = createConversationContext("appointment", "practice");
    const first = getConversationTurn(
      "appointment",
      "practice",
      start.nodeId,
      start.slots,
    )!;
    const results = first.choices.map((firstChoice) => {
      let slots = { ...start.slots, ...firstChoice.updates };
      let node = firstChoice.next!;
      while (node !== "confirm") {
        const turn = getConversationTurn(
          "appointment",
          "practice",
          node,
          slots,
        )!;
        const choice = turn.choices[node === "reschedule" ? 1 : 0];
        slots = { ...slots, ...choice.updates };
        node = choice.next!;
      }
      return {
        slots,
        turn: getConversationTurn("appointment", "practice", node, slots)!,
      };
    });
    expect(results[0].turn.partner).not.toBe(results[1].turn.partner);
    for (const result of results) {
      expect(result.turn.partner).toContain(result.slots.day);
      expect(result.turn.partner).toContain(result.slots.time);
      expect(result.turn.partner).toContain(result.slots.place);
    }
  });
  it("exports every reachable partner and model response for offline narration", () => {
    const narration = getConversationNarration();
    expect(new Set(narration).size).toBe(narration.length);
    expect(
      narration.every((text) => text.trim() === text && text.length > 0),
    ).toBe(true);
    for (const scene of conversationScenarios)
      for (const variant of variants)
        for (const path of walk(scene.id, variant))
          for (const turn of path) {
            expect(narration).toContain(turn.partner);
            for (const choice of turn.choices)
              for (const example of choice.accepted)
                expect(narration).toContain(example);
          }
  });
  it("does not mutate input state or share a mutable initial context", () => {
    for (const scene of conversationScenarios) {
      const start = createConversationContext(scene.id, "practice");
      const before = JSON.stringify(start);
      Object.freeze(start.slots);
      getConversationTurn(scene.id, "practice", start.nodeId, start.slots);
      expect(JSON.stringify(start)).toBe(before);
      expect(createConversationContext(scene.id, "practice").slots).not.toBe(
        start.slots,
      );
    }
  });

  it("refuses unsupported contexts and misrouted slot combinations", () => {
    expect(() =>
      createConversationContext("constructor" as ScenarioId, "practice"),
    ).toThrow();
    expect(() =>
      createConversationContext("cafe", "future" as VariantId),
    ).toThrow();
    expect(
      getConversationTurn("constructor" as ScenarioId, "practice", "order", {}),
    ).toBeNull();
    expect(
      getConversationTurn("cafe", "future" as VariantId, "order", {}),
    ).toBeNull();
    const invalid: [ScenarioId, string, Slots][] = [
      ["cafe", "stock", { drink: "tea" }],
      ["cafe", "size", { drink: "coffee" }],
      ["cafe", "service", { drink: "tea" }],
      ["cafe", "confirm", { drink: "tea", size: "small" }],
      ["cafe", "unknown", { drink: "tea", size: "small", service: "to go" }],
      ["directions", "route", { destination: "airport" }],
      ["directions", "confirm", { destination: "library", method: "flight" }],
      ["directions", "unknown", { destination: "library", method: "walk" }],
      ["appointment", "reschedule", { day: "Tuesday" }],
      ["appointment", "time", { day: "Monday" }],
      ["appointment", "place", { day: "Tuesday" }],
      ["appointment", "confirm", { day: "Tuesday", time: "three p.m." }],
      [
        "appointment",
        "unknown",
        { day: "Tuesday", time: "three p.m.", place: "library" },
      ],
    ];
    for (const [scene, node, slots] of invalid)
      expect(getConversationTurn(scene, "practice", node, slots)).toBeNull();
  });
});
