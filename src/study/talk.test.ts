import { describe, expect, it } from "vitest";
import type { Slots } from "../conversation/content-types";
import { sentenceTokens } from "../vocab/placement-model";
import {
  talkCheck,
  talkScenes,
  talkStart,
  talkTurn,
  talkVariants,
} from "./talk";
import { naturalOrders, plainWords } from "./talk-order";

const coffee = [
  "I'd like coffee, please.",
  "Can I have coffee, please?",
] as const;
const say = (line: string, built: string) => talkCheck([line], line, built);

/** Every reply of every scene, in all three conditions. */
const replies = new Set<string>();
for (const { id } of talkScenes)
  for (const variant of talkVariants) {
    const seen = new Set<string>();
    const { nodeId, slots } = talkStart(id, variant);
    const open: [string, Slots][] = [[nodeId, slots]];
    while (open.length) {
      const [node, now] = open.pop()!;
      const key = node + JSON.stringify(now);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const choice of talkTurn(id, variant, node, now)!.choices) {
        for (const line of choice.accepted) replies.add(line);
        if (choice.next)
          open.push([choice.next, { ...now, ...choice.updates }]);
      }
    }
  }

describe("a reply built from tiles", () => {
  it("is right in any natural order", () => {
    expect(talkCheck(coffee, coffee[1], "Can I have coffee please")).toEqual({
      right: true,
      message: "",
    });
    const other = talkCheck(coffee, coffee[1], "Can I please have coffee");
    expect(other.right).toBe(true);
    expect(other.message).toContain("这样说也自然");
    for (const [line, built] of [
      ["See you on Tuesday at four p.m.", "See you at four p.m on Tuesday"],
      ["I'll walk, thank you.", "thank you I'll walk"],
      ["I can send a draft by Friday.", "by Friday I can send a draft"],
      [
        "I chose it because it fits my budget.",
        "because it fits my budget I chose it",
      ],
    ])
      expect(say(line, built).right, built).toBe(true);
  });
  it("says whether the order or the meaning is off", () => {
    const order = say(coffee[1], "Can I have please coffee");
    expect(order.right).toBe(false);
    expect(order.message).toContain("“Can I have”放对了");
    expect(say(coffee[1], "I can have coffee please").message).toContain(
      "“Can”开头",
    );
    for (const [line, built] of [
      [
        "I prefer a picnic to a museum visit.",
        "I prefer a museum visit to a picnic",
      ],
      [
        "A picnic sounds better than a museum visit.",
        "A museum visit sounds better than a picnic",
      ],
    ]) {
      const { right, message } = say(line, built);
      expect(right).toBe(false);
      expect(message).toContain("意思正好反了");
    }
  });
  it("keeps the words of every published reply, and accepts it as it is", () => {
    expect(replies.size).toBeGreaterThan(500);
    const sorted = (text: string) => text.split(" ").sort().join(" ");
    for (const line of replies) {
      expect(
        say(line, sentenceTokens(line).join(" ")),
        `${line} itself`,
      ).toEqual({ right: true, message: "" });
      for (const order of naturalOrders(line))
        expect(sorted(order), order).toBe(sorted(plainWords(line)));
    }
  });
});
