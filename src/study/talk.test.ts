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
import { allTwists, twistNarration, twistOf } from "./talk-twist";
import { talkTyped } from "./talk-typed";
import manifest from "../conversation/audio-manifest.json";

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

describe("what does not go to plan", () => {
  const twists = allTwists();
  it("comes from the second visit on, each kind in turn", () => {
    expect([0, 1, 2, 3, 4].map(twistOf)).toEqual([
      null,
      "again",
      "wrong",
      "change",
      "again",
    ]);
  });
  it("can happen in every scene, and in full in the four everyday ones", () => {
    const kinds = (id: string) =>
      [
        ...new Set(
          twists
            .filter(({ moment }) => moment.scene === id)
            .map(({ kind }) => kind),
        ),
      ].sort();
    for (const { id } of talkScenes)
      expect(kinds(id), id).toEqual(
        ["cafe", "directions", "appointment", "shopping"].includes(id)
          ? ["again", "change", "wrong"]
          : ["again"],
      );
  });
  it("leaves facts the dialogue can go on with", () => {
    for (const { kind, choices, moment } of twists)
      for (const choice of choices) {
        const next = talkTurn(
          moment.scene,
          moment.variant,
          moment.chosen.next!,
          {
            ...moment.slots,
            ...choice.updates,
          },
        );
        expect(next, `${moment.scene} ${kind} ${choice.id}`).not.toBeNull();
      }
  });
  it("corrects to what was said, never to what was misheard", () => {
    for (const { kind, partner, choices, moment } of twists) {
      if (kind !== "wrong") continue;
      const value = Object.entries(moment.chosen.updates).find(
        ([key]) => moment.others[0].updates[key] !== undefined,
      )![1];
      for (const line of choices[0].accepted) expect(line).toContain(value);
      expect(partner).not.toContain(` ${value}`);
    }
    const line = "Sorry, I said coffee, not tea.";
    expect(say(line, "Sorry I said tea not coffee").message).toContain(
      "意思正好反了",
    );
  });
  it("has a recording for every line", () => {
    const recorded = new Set(manifest.entries.map(({ text }) => text));
    expect(twistNarration().filter((line) => !recorded.has(line))).toEqual([]);
  });
});

describe("a reply typed by the learner", () => {
  const tea = ["I'd like tea, please.", "Can I have tea, please?"];
  const check = (text: string) => talkTyped(coffee, tea, text);
  it("is right in a known wording, with or without punctuation and contractions", () => {
    for (const text of [
      "I'd like coffee, please.",
      "i would like coffee please",
      "Can I please have coffee?",
      "can i have some coffee",
    ])
      expect(check(text).outcome, text).toBe("right");
  });
  it("names the fact that is missing, different or misspelt", () => {
    expect(check("i want tea").message).toContain("想说的应该是 coffee");
    expect(check("give me a drink").message).toContain("还没说到 coffee");
    expect(check("I'd like cofee").message).toContain("cofee → coffee");
    expect(check("I don't want coffee").message).toContain("肯定和否定");
    for (const text of ["i want tea", "give me a drink", "I'd like cofee"])
      expect(check(text).outcome).toBe("fix");
  });
  it("leaves another wording to the learner", () => {
    expect(check("Coffee for me, thanks!").outcome).toBe("self");
    expect(
      talkTyped(
        ["Let's meet at three p.m.", "Three p.m. works for me."],
        ["Let's meet at four p.m.", "Four p.m. works for me."],
        "How about 3pm?",
      ).outcome,
    ).toBe("self");
  });
  it("accepts every published reply for its own answer", () => {
    for (const { id } of talkScenes) {
      const { nodeId, slots } = talkStart(id, "practice");
      const { choices } = talkTurn(id, "practice", nodeId, slots)!;
      for (const choice of choices)
        for (const line of choice.accepted)
          expect(
            talkTyped(
              choice.accepted,
              choices
                .filter((item) => item !== choice)
                .flatMap(({ accepted }) => accepted),
              line,
            ).outcome,
            line,
          ).toBe("right");
    }
  });
});

describe("short and courteous replies", () => {
  const say = (accepted: string[], text: string, others: string[] = []) =>
    talkTyped(accepted, others, text).outcome;
  const size = ["I'd like a large one, please.", "Can I have a large, please?"];
  it("are clear without another question", () => {
    expect(say(size, "Large, please.")).toBe("right");
    expect(say(["Yes, that's right. Thank you."], "Yes, that's right.")).toBe(
      "right",
    );
    expect(
      say(
        ["Can I have water, please?", "I'd like water, please."],
        "Water would be great, thanks!",
      ),
    ).toBe("right");
  });
  it("still have to say the right thing, in an order that makes sense", () => {
    expect(say(size, "Small, please.", ["I'd like a small one."])).toBe("fix");
    expect(say(size, "Thanks, please.")).toBe("fix");
    expect(say(["I'd like water, please."], "Water I please like")).not.toBe(
      "right",
    );
    expect(say(["Yes, that's right."], "No, that's not right.")).toBe("fix");
  });
});
