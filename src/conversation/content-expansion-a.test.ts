import { describe, expect, it } from "vitest";
import { resolveShopping } from "./content/shopping";
import { resolveHotel } from "./content/hotel";
import { resolveRestaurant } from "./content/restaurant";
import type {
  ConversationTurn,
  Slots,
  TurnResolver,
  VariantId,
} from "./content-types";

const variants: VariantId[] = ["practice", "baseline", "followup"];
const scenes = {
  shopping: resolveShopping,
  hotel: resolveHotel,
  restaurant: resolveRestaurant,
};
const expressionIds = [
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
];
function paths(resolve: TurnResolver, variant: VariantId) {
  const completed: ConversationTurn[][] = [];
  const walk = (node: string, slots: Slots, trace: ConversationTurn[]) => {
    expect(trace.length).toBeLessThan(5);
    const before = JSON.stringify(slots);
    const turn = resolve(variant, node, Object.freeze(slots));
    expect(JSON.stringify(slots)).toBe(before);
    expect(turn, `${variant}/${node}`).not.toBeNull();
    for (const choice of turn!.choices) {
      const next = [...trace, turn!];
      if (choice.next) walk(choice.next, { ...slots, ...choice.updates }, next);
      else completed.push(next);
    }
  };
  walk("need", {}, []);
  return completed;
}

describe.each(Object.entries(scenes))(
  "%s connected content",
  (_name, resolve) => {
    it.each(variants)(
      "all %s branches have specific feedback and 4–5 rounds",
      (variant) => {
        const completed = paths(resolve, variant);
        expect(
          new Set(completed.map((p) => p.map((turn) => turn.id).join("/")))
            .size,
        ).toBeGreaterThan(1);
        for (const path of completed) {
          expect(path.length).toBeGreaterThanOrEqual(4);
          expect(path.length).toBeLessThanOrEqual(5);
          for (const turn of path) {
            expect(expressionIds).toContain(turn.expressionId);
            expect(turn.partner.length).toBeGreaterThan(10);
            expect(turn.intent.length).toBeGreaterThan(8);
            expect(turn.focus.length).toBeGreaterThan(10);
            expect(turn.choices.length).toBe(2);
            expect(new Set(turn.choices.map((choice) => choice.id)).size).toBe(
              2,
            );
            for (const choice of turn.choices) {
              expect(choice.labelZh.length).toBeGreaterThan(2);
              expect(new Set(choice.accepted).size).toBeGreaterThanOrEqual(2);
              expect(
                choice.accepted.every(
                  (line) => line.length > 5 && line.length <= 500,
                ),
              ).toBe(true);
            }
          }
        }
      },
    );
    it("keeps three opening conditions distinct and rejects invalid states", () => {
      expect(
        new Set(variants.map((v) => resolve(v, "need", {})!.partner)).size,
      ).toBe(3);
      expect(resolve("practice", "unknown", {})).toBeNull();
      expect(resolve("practice", "confirm", {})).toBeNull();
      expect(resolve("unknown" as VariantId, "need", {})).toBeNull();
    });
  },
);

it("shopping carries unavailable sizes, changed choices and exchange information", () => {
  const need = resolveShopping("practice", "need", {})!;
  let slots = { ...need.choices[0].updates };
  const stock = resolveShopping("practice", need.choices[0].next!, slots)!;
  expect(stock.partner).toContain(slots.color);
  expect(stock.partner).toContain(slots.size);
  slots = { ...slots, ...stock.choices[1].updates };
  const fitting = resolveShopping("practice", "fit", slots)!;
  expect(fitting.partner).toContain(slots.color);
  expect(fitting.partner).toContain(slots.size);
  slots = { ...slots, ...fitting.choices[1].updates };
  const policy = resolveShopping("practice", "policy", slots)!;
  slots = { ...slots, ...policy.choices[0].updates };
  const confirm = resolveShopping("practice", "confirm", slots)!;
  expect(confirm.partner).toContain(slots.color);
  expect(confirm.partner).toContain(slots.size);
  expect(confirm.partner).toContain("exchange");
  expect(confirm.choices[0].updates.decision).not.toBe(
    confirm.choices[1].updates.decision,
  );
});

it("hotel corrects different booking problems and carries the selected room", () => {
  const issues: string[] = [];
  for (const variant of variants) {
    const first = resolveHotel(variant, "need", {})!;
    let slots = { ...first.choices[0].updates };
    const booking = resolveHotel(variant, "booking", slots)!;
    issues.push(booking.partner);
    slots = { ...slots, ...booking.choices[0].updates };
    const room = resolveHotel(variant, "room", slots)!;
    expect(room.partner).toContain(slots.nights);
    slots = { ...slots, ...room.choices[1].updates };
    const location = resolveHotel(variant, "location", slots)!;
    expect(location.partner).toContain(slots.room);
    slots = { ...slots, ...location.choices[1].updates };
    const confirm = resolveHotel(variant, "confirm", slots)!;
    expect(confirm.partner).toContain(slots.room);
    expect(confirm.partner).toContain(slots.nights);
    expect(confirm.partner.toLowerCase()).toContain("wi-fi");
  }
  expect(issues[0]).toContain("one night");
  expect(issues[1]).toContain("breakfast");
  expect(issues[2]).toContain("tomorrow");
});

it("restaurant changes seating when full and retains the dietary request through confirmation", () => {
  for (const variant of variants) {
    const need = resolveRestaurant(variant, "need", {})!;
    let slots = { ...need.choices[0].updates };
    const wait = resolveRestaurant(variant, "wait", slots)!;
    expect(wait.partner).toContain("outside");
    slots = { ...slots, ...wait.choices[1].updates };
    const menu = resolveRestaurant(variant, "menu", slots)!;
    expect(menu.partner).toContain("inside");
    slots = { ...slots, ...menu.choices[0].updates };
    const adjust = resolveRestaurant(variant, "adjust", slots)!;
    expect(adjust.partner).toContain(slots.diet);
    slots = { ...slots, ...adjust.choices[1].updates };
    const confirm = resolveRestaurant(variant, "confirm", slots)!;
    for (const key of ["people", "seating", "meal", "diet", "drink"])
      expect(confirm.partner).toContain(slots[key]);
  }
});

it("rejects missing and mismatched information in later branches", () => {
  for (const node of ["fit", "policy", "confirm"])
    expect(
      resolveShopping("practice", node, { color: "purple", size: "medium" }),
    ).toBeNull();
  expect(
    resolveShopping("practice", "stock", { color: "green", size: "medium" }),
  ).toBeNull();
  expect(
    resolveShopping("practice", "compare", { color: "blue", size: "large" }),
  ).toBeNull();
  expect(
    resolveShopping("practice", "policy", { color: "green", size: "medium" }),
  ).toBeNull();
  expect(
    resolveShopping("practice", "confirm", {
      color: "green",
      size: "medium",
      fitted: "yes",
    }),
  ).toBeNull();
  expect(
    resolveShopping("practice", "unknown", {
      color: "green",
      size: "medium",
      fitted: "yes",
      question: "receipt",
    }),
  ).toBeNull();
  expect(
    resolveHotel("practice", "booking", {
      nights: "one night",
      booking: "walk-in",
    }),
  ).toBeNull();
  expect(
    resolveHotel("practice", "room", {
      nights: "two nights",
      booking: "reserved",
    }),
  ).toBeNull();
  const guest = { nights: "one night", booking: "walk-in" };
  expect(
    resolveHotel("practice", "location", {
      ...guest,
      room: "203",
      direction: "right",
    }),
  ).toBeNull();
  expect(
    resolveHotel("practice", "confirm", {
      ...guest,
      room: "203",
      direction: "left",
      question: "parking",
    }),
  ).toBeNull();
  expect(
    resolveHotel("practice", "unknown", {
      ...guest,
      room: "203",
      direction: "left",
      question: "wifi",
    }),
  ).toBeNull();
  expect(
    resolveRestaurant("practice", "wait", { people: "two", seating: "inside" }),
  ).toBeNull();
  expect(
    resolveRestaurant("practice", "menu", {
      people: "two",
      seating: "outside",
    }),
  ).toBeNull();
  const meal = {
    people: "two",
    seating: "inside",
    meal: "vegetable soup",
    diet: "no meat",
  };
  expect(
    resolveRestaurant("practice", "adjust", { ...meal, diet: "no nuts" }),
  ).toBeNull();
  expect(
    resolveRestaurant("practice", "confirm", { ...meal, drink: "coffee" }),
  ).toBeNull();
  expect(
    resolveRestaurant("practice", "unknown", { ...meal, drink: "water" }),
  ).toBeNull();
});
