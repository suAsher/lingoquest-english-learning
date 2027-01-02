import { expect, test } from "vitest";
import {
  conversationScenarios,
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import { conversationVariants } from "../conversation/content/shared";
import type { ScenarioId } from "../conversation/content-types";
import { turnedRound } from "./talk-claims";
import { talkTyped } from "./talk-typed";

/** Types a reply to the first turn of a scene, meaning the choice with this id. */
function type(scene: ScenarioId, id: string, text: string) {
  const { nodeId, slots } = createConversationContext(scene, "practice");
  const turn = getConversationTurn(scene, "practice", nodeId, slots)!;
  const choice = turn.choices.find((item) => item.id === id)!;
  return talkTyped(
    choice.accepted,
    turn.choices
      .filter((item) => item !== choice)
      .flatMap((item) => item.accepted),
    text,
    {
      scene,
      slots: { ...slots, ...choice.updates },
      updates: choice.updates,
      partner: turn.partner,
    },
  );
}

test("a hint names whole words: team is not te and am", () => {
  const { message } = type("work", "deadline", "When is it due?");
  expect(message).toContain("team、notes");
  expect(
    talkTyped(["Let's meet at three p.m."], [], "Let's meet at 3pm.").outcome,
  ).toBe("right");
});

test("a size can be written as a letter", () => {
  for (const text of [
    "A blue one, size M, please.",
    "I want a blue shirt, M size.",
    "Blue, M please.",
    "I'd like a blue shirt in M, please.",
  ])
    expect(type("shopping", "first", text).outcome, text).not.toBe("fix");
  expect(type("shopping", "first", "A blue shirt, size L.").message).toBe(
    "大小不对：是 medium，你写的是 large。",
  );
  // The "m" of "I'm" is no size.
  expect(
    type("shopping", "first", "I'm looking for a blue shirt.").message,
  ).toContain("还没说到 medium");
});

test("a lost thing can be called by its kind", () => {
  expect(type("help", "bag", "I've lost my backpack.").outcome).toBe("right");
  expect(type("help", "bag", "I've lost a handbag.").outcome).not.toBe("fix");
  expect(type("help", "phone", "I can't find my mobile.").outcome).toBe(
    "right",
  );
  expect(type("help", "bag", "I've lost my phone.").outcome).toBe("fix");
});

test("naming the day to turn it down is not proposing it", () => {
  for (const text of [
    "I'm busy on Monday.",
    "I am busy Monday",
    "I have a meeting on Monday.",
    "Sorry, I have to work on Monday.",
    "Monday is not OK.",
    "Monday doesn't work for me.",
    "Monday is too early.",
  ])
    expect(type("appointment", "day-1", text).outcome, text).toBe("fix");
  for (const text of [
    "I'm free on Monday.",
    "I'm busy on Tuesday, so how about Monday?",
    "I'm busy on Tuesday and free on Monday.",
    "I have a class on Tuesday. Let's do Monday.",
    "I'm not busy on Monday.",
    "I don't have any classes on Monday.",
    "Are you busy on Monday?",
    "Monday is not a problem.",
    "Monday is not bad.",
    "Why not Monday?",
  ])
    expect(type("appointment", "day-1", text).outcome, text).not.toBe("fix");
});

test("a bag that was found or wanted is not a lost bag", () => {
  for (const text of [
    "I found a bag.",
    "I want to buy a bag.",
    "I need a bag.",
  ])
    expect(type("help", "bag", text).outcome, text).toBe("fix");
  for (const text of [
    "I think I left my bag on the train.",
    "My bag is missing.",
    "Somebody took my bag.",
    "Have you found a black bag?",
    "I want to find my bag.",
    "I need help. I lost my bag.",
    "I'm looking for my bag.",
    "Can you help me find my bag?",
  ])
    expect(type("help", "bag", text).outcome, text).not.toBe("fix");
});

test("no wording of any dialogue is taken for its opposite", () => {
  let count = 0;
  for (const { id: scene } of conversationScenarios)
    for (const variant of conversationVariants) {
      const start = createConversationContext(scene, variant);
      const open = [[start.nodeId, start.slots] as const];
      const seen = new Set<string>();
      for (const [node, slots] of open) {
        const key = node + JSON.stringify(slots);
        if (seen.has(key)) continue;
        seen.add(key);
        const turn = getConversationTurn(scene, variant, node, slots);
        for (const { accepted, updates, next } of turn?.choices ?? []) {
          const context = {
            scene,
            slots: { ...slots, ...updates },
            updates,
            partner: turn!.partner,
          };
          for (const line of accepted) {
            count += 1;
            expect(turnedRound(line, context), line).toBeNull();
            expect(talkTyped(accepted, [], line, context).outcome, line).toBe(
              "right",
            );
          }
          if (next) open.push([next, context.slots]);
        }
      }
    }
  expect(count).toBeGreaterThan(500);
});
