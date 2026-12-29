import { describe, expect, it } from "vitest";
import { talkScenes, talkStart, talkTurn, talkVariants } from "../study/talk";
import { contradiction } from "./answers";

/** Every group of wordings that the dialogues accept for one and the same answer. */
function accepted(): string[][] {
  const groups = new Map<string, string[]>();
  for (const { id } of talkScenes)
    for (const variant of talkVariants) {
      const first = talkStart(id, variant);
      const open = [[first.nodeId, first.slots] as const];
      for (let i = 0; i < open.length && i < 200; i += 1) {
        const turn = talkTurn(id, variant, open[i][0], open[i][1]);
        for (const choice of turn?.choices ?? []) {
          groups.set(choice.accepted.join("|"), [...choice.accepted]);
          if (choice.next && open.length < 200)
            open.push([choice.next, { ...open[i][1], ...choice.updates }]);
        }
      }
    }
  return [...groups.values()];
}

describe("another wording is not a contradiction", () => {
  it("between any two accepted ways to say the same", () => {
    const groups = accepted();
    expect(groups.length).toBeGreaterThan(60);
    const wrong = groups.flatMap((lines) =>
      lines.flatMap((one) =>
        lines.flatMap((other) => {
          const found = one === other ? null : contradiction(one, other);
          return found ? [`${one} ≠ ${other}: ${found.message}`] : [];
        }),
      ),
    );
    expect(wrong).toEqual([]);
  });
});
