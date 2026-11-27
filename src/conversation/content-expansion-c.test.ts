import { describe, expect, it } from "vitest";
import type {
  ConversationTurn,
  Slots,
  TurnResolver,
  VariantId,
} from "./content-types";
import { resolveWork } from "./content/work";
import { resolveStory } from "./content/story";
import { resolveWeekend } from "./content/weekend";

const variants: VariantId[] = ["practice", "baseline", "followup"];
const resolvers = {
  work: resolveWork,
  story: resolveStory,
  weekend: resolveWeekend,
};
function paths(resolve: TurnResolver, variant: VariantId) {
  const result: ConversationTurn[][] = [];
  function visit(node: string, slots: Slots, trace: ConversationTurn[]) {
    expect(trace.length).toBeLessThan(5);
    const before = JSON.stringify(slots);
    const turn = resolve(variant, node, Object.freeze(slots));
    expect(JSON.stringify(slots)).toBe(before);
    expect(turn, `${variant}/${node}`).not.toBeNull();
    expect(turn!.id).toBe(node);
    expect(turn!.expressionId).toBeTruthy();
    expect(turn!.partner).not.toMatch(/undefined|null|\[object/);
    expect(turn!.focus.length).toBeGreaterThan(8);
    expect(turn!.intent.length).toBeGreaterThan(4);
    expect(turn!.choices.length).toBeGreaterThanOrEqual(2);
    expect(new Set(turn!.choices.map((choice) => choice.id)).size).toBe(
      turn!.choices.length,
    );
    for (const choice of turn!.choices) {
      expect(new Set(choice.accepted).size).toBeGreaterThanOrEqual(2);
      for (const text of choice.accepted) {
        expect(text.trim()).toBe(text);
        expect(text.length).toBeGreaterThan(3);
        expect(text).not.toMatch(/undefined|null|\[object/);
      }
      const next = [...trace, turn!];
      if (choice.next)
        visit(choice.next, { ...slots, ...choice.updates }, next);
      else result.push(next);
    }
  }
  visit("need", {}, []);
  return result;
}

describe("work, story and weekend authored conversations", () => {
  it.each(variants)(
    "all %s branches finish in four or five meaningful turns",
    (variant) => {
      for (const resolve of Object.values(resolvers)) {
        const routes = paths(resolve, variant);
        expect(
          new Set(routes.map((route) => route.map((turn) => turn.id).join("/")))
            .size,
        ).toBeGreaterThan(1);
        expect(new Set(routes.map((route) => route.length))).toEqual(
          new Set([4, 5]),
        );
        expect(routes.length).toBeGreaterThan(4);
      }
    },
  );
  it("uses distinct held-out circumstances, not the ordinary opening", () => {
    for (const resolve of Object.values(resolvers)) {
      expect(
        new Set(
          variants.map((variant) => resolve(variant, "need", {})!.partner),
        ).size,
      ).toBe(3);
      const material = variants.map((variant) =>
        paths(resolve, variant)
          .flat()
          .map((turn) => turn.partner)
          .join(" "),
      );
      expect(new Set(material).size).toBe(3);
    }
  });
  it.each(variants)(
    "work preserves negotiated delivery and support in %s",
    (variant) => {
      let slots: Slots = {};
      let node = "need";
      const first = resolveWork(variant, node, slots)!;
      expect(first.choices[0].next).not.toBe(first.choices[1].next);
      for (let i = 0; i < 4 && node !== "confirm"; i++) {
        const turn = resolveWork(variant, node, slots)!;
        const selected = turn.choices[1];
        slots = { ...slots, ...selected.updates };
        node = selected.next!;
      }
      const confirmation = resolveWork(variant, "confirm", slots)!;
      expect(confirmation.partner).toContain(slots.task);
      expect(confirmation.partner).toContain(slots.deadline);
      expect(confirmation.partner).toContain(slots.support);
      expect(resolveWork(variant, "support", {})).toBeNull();
      expect(
        resolveWork(variant, "confirm", { ...slots, deadline: "never" }),
      ).toBeNull();
    },
  );
  it.each(variants)(
    "story carries the event into reasons and a later plan in %s",
    (variant) => {
      const first = resolveStory(variant, "need", {})!;
      const chosen = first.choices[0];
      let slots = { ...chosen.updates };
      const problem = resolveStory(variant, chosen.next!, slots)!;
      expect(problem.partner).toContain(slots.place);
      slots = { ...slots, ...problem.choices[1].updates };
      const reason = resolveStory(variant, "reason", slots)!;
      expect(reason.partner).toContain(slots.place);
      slots = { ...slots, ...reason.choices[0].updates };
      const recommendation = resolveStory(variant, "recommend", slots)!;
      expect(recommendation.partner).toContain(slots.reason);
      slots = { ...slots, ...recommendation.choices[1].updates };
      const plan = resolveStory(variant, "plan", slots)!;
      expect(plan.partner).toContain(slots.place);
      expect(plan.partner).toContain(slots.verdict);
      expect(resolveStory(variant, "recommend", {})).toBeNull();
    },
  );
  it.each(variants)(
    "weekend changes the plan after a real obstacle in %s",
    (variant) => {
      const first = resolveWeekend(variant, "need", {})!;
      const slots = first.choices[0].updates;
      const weather = resolveWeekend(variant, "weather", slots)!;
      const alternatives = weather.choices.map((choice) => ({
        ...slots,
        ...choice.updates,
      }));
      expect(alternatives[0].activity).not.toBe(alternatives[1].activity);
      expect(alternatives[0].day).not.toBe(alternatives[1].day);
      for (let current of alternatives) {
        for (const node of ["reason", "time"]) {
          const turn = resolveWeekend(variant, node, current)!;
          expect(turn.partner).toContain(current.activity);
          current = { ...current, ...turn.choices[0].updates };
        }
        const confirmation = resolveWeekend(variant, "confirm", current)!;
        expect(confirmation.partner).toContain(current.activity);
        expect(confirmation.partner).toContain(current.day);
        expect(confirmation.partner).toContain(current.time);
      }
      expect(
        resolveWeekend(variant, "weather", first.choices[1].updates),
      ).toBeNull();
    },
  );
  it("rejects unsupported nodes and impossible partial contexts", () => {
    for (const resolve of Object.values(resolvers)) {
      expect(resolve("practice", "unknown", {})).toBeNull();
      expect(resolve("practice", "confirm", { nonsense: "yes" })).toBeNull();
    }
  });
  it("rejects invalid variants and tampered late-turn context", () => {
    const required = {
      work: ["task", "scope", "deadline", "format", "support"],
      story: ["place", "experience", "reason", "verdict"],
      weekend: ["activity", "day", "route", "reason", "time", "place"],
    };
    for (const [name, resolve] of Object.entries(resolvers)) {
      expect(resolve("unknown" as VariantId, "need", {})).toBeNull();
      let node = "need";
      let slots: Slots = {};
      for (let i = 0; i < 5; i++) {
        const turn = resolve("practice", node, slots)!;
        if (turn.choices[0].next === null) break;
        slots = { ...slots, ...turn.choices[0].updates };
        node = turn.choices[0].next!;
      }
      expect(resolve("practice", node, slots)).not.toBeNull();
      expect(resolve("practice", "unknown", slots)).toBeNull();
      for (const key of required[name as keyof typeof required]) {
        expect(
          resolve("practice", node, { ...slots, [key]: "forged" }),
        ).toBeNull();
      }
    }
    expect(
      resolveStory("practice", "problem", {
        place: "the art museum",
        experience: "not discussed",
      }),
    ).toBeNull();
  });
});
