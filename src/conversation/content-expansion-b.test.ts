import { describe, expect, it } from "vitest";
import { resolveTransport } from "./content/transport";
import { resolveHelp } from "./content/help";
import { resolveSocial } from "./content/social";
import type {
  ConversationTurn,
  Slots,
  TurnResolver,
  VariantId,
} from "./content-types";

const variants: VariantId[] = ["practice", "baseline", "followup"];
const scenes = {
  transport: resolveTransport,
  help: resolveHelp,
  social: resolveSocial,
};
const purposes = [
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
  const completed: { turns: ConversationTurn[]; slots: Slots }[] = [];
  const visit = (node: string, slots: Slots, trace: ConversationTurn[]) => {
    expect(trace.length, `${node}: cycle or too many turns`).toBeLessThan(5);
    const turn = resolve(variant, node, slots);
    expect(turn, `${variant}/${node}/${JSON.stringify(slots)}`).not.toBeNull();
    expect(turn!.id).toBe(node);
    expect(purposes).toContain(turn!.expressionId);
    expect(turn!.partner.length).toBeGreaterThan(10);
    expect(turn!.intent.length).toBeGreaterThan(5);
    expect(turn!.focus.length).toBeGreaterThan(8);
    expect(turn!.choices.length).toBeGreaterThanOrEqual(2);
    expect(new Set(turn!.choices.map((choice) => choice.id)).size).toBe(
      turn!.choices.length,
    );
    for (const choice of turn!.choices) {
      expect(new Set(choice.accepted).size).toBeGreaterThanOrEqual(2);
      expect(
        choice.accepted.every(
          (text) => text.trim() === text && text.length > 5,
        ),
      ).toBe(true);
      const nextSlots = { ...slots, ...choice.updates };
      const nextTrace = [...trace, turn!];
      if (choice.next) visit(choice.next, nextSlots, nextTrace);
      else completed.push({ turns: nextTrace, slots: nextSlots });
    }
  };
  visit("need", {}, []);
  return completed;
}

describe("transport, help and social conversations", () => {
  it.each(variants)(
    "every %s branch is reachable, meaningful and bounded",
    (variant) => {
      for (const resolve of Object.values(scenes)) {
        const complete = paths(resolve, variant);
        expect(complete.length).toBeGreaterThan(4);
        expect(
          new Set(
            complete.map((path) => path.turns.map((turn) => turn.id).join(",")),
          ).size,
        ).toBeGreaterThan(1);
        for (const path of complete) {
          expect(path.turns.length).toBeGreaterThanOrEqual(4);
          expect(path.turns.length).toBeLessThanOrEqual(5);
        }
      }
    },
  );
  it("keeps each checkpoint context distinct and rejects impossible late nodes", () => {
    for (const resolve of Object.values(scenes)) {
      expect(
        new Set(
          variants.map((variant) => resolve(variant, "need", {})!.partner),
        ).size,
      ).toBe(3);
      for (const variant of variants) {
        expect(resolve(variant, "unknown", {})).toBeNull();
        expect(resolve(variant, "confirm", {})).toBeNull();
      }
    }
  });
  it.each(variants)(
    "transport carries the selected journey, departure and boarding point in %s",
    (variant) => {
      const complete = paths(resolveTransport, variant);
      expect(new Set(complete.map(({ slots }) => slots.mode))).toEqual(
        new Set(["train", "bus"]),
      );
      for (const { turns, slots } of complete) {
        const last = turns.at(-1)!.partner;
        for (const key of ["destination", "time", "boarding"])
          expect(last).toContain(slots[key]);
        expect(last).toContain(slots.mode);
      }
    },
  );
  it.each(variants)(
    "lost-property help preserves description and last-seen location in %s",
    (variant) => {
      const complete = paths(resolveHelp, variant);
      expect(new Set(complete.map(({ slots }) => slots.item)).size).toBe(2);
      expect(
        complete.some(({ turns }) => turns.some((turn) => turn.id === "found")),
      ).toBe(true);
      expect(
        complete.some(({ turns }) =>
          turns.some((turn) => turn.id === "search"),
        ),
      ).toBe(true);
      for (const { turns, slots } of complete) {
        const last = turns.at(-1)!.partner;
        expect(last).toContain(slots.description);
        expect(last).toContain(slots.place);
        expect(last).toContain(slots.action);
      }
    },
  );
  it.each(variants)(
    "social invitations carry hobby and negotiated plan in %s",
    (variant) => {
      const complete = paths(resolveSocial, variant);
      expect(
        complete.some(({ turns }) =>
          turns.some((turn) => turn.id === "reschedule"),
        ),
      ).toBe(true);
      expect(
        complete.some(({ turns }) =>
          turns.some((turn) => turn.id === "meeting"),
        ),
      ).toBe(true);
      for (const { turns, slots } of complete) {
        expect(turns[1].partner).toContain(slots.hobby);
        for (const key of ["day", "time", "place"])
          expect(turns.at(-1)!.partner).toContain(slots[key]);
      }
    },
  );
});
