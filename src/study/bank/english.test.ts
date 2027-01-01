/** Every sentence a report ever found judged wrongly, checked on every run. Add new ones to english.json. */
import { describe, expect, it } from "vitest";
import {
  conversationScenarios,
  createConversationContext,
  getConversationTurn,
} from "../../conversation/content";
import { conversationVariants } from "../../conversation/content/shared";
import type {
  ScenarioId,
  Slots,
  VariantId,
} from "../../conversation/content-types";
import { checkPattern, settingText } from "../../listen/answers";
import { scriptReport } from "../../scripts/report";
import { grammarSlip } from "../grammar";
import { talkTyped } from "../talk-typed";
import bank from "./english.json";

describe("grammar", () => {
  it.each(bank.grammar.wrong)("%s → %s", (text, right) => {
    expect(grammarSlip(text)?.right).toBe(right);
  });
  it.each(bank.grammar.right)("leaves alone: %s", (text) => {
    expect(grammarSlip(text)).toBeNull();
  });
});

describe("a script written from memory", () => {
  it.each(bank.script.same)("%s = %s", (a, b) => {
    expect(scriptReport(a, b).lines).toEqual([]);
  });
  it.each(bank.script.differs)("%s ≠ %s", (a, b, says) => {
    expect(scriptReport(a, b).lines.join("；")).toContain(says);
  });
});

describe("a sentence on a pattern", () => {
  it.each(bank.pattern)("$say → $expect", ({ frame, ref, say, ...item }) => {
    const kind = "kind" in item ? "situation" : "translate";
    const told =
      "about" in item && item.about
        ? settingText(item.about.en, item.about.zh)
        : undefined;
    const check = checkPattern(kind, frame, ref, say, told);
    expect(check.outcome).toBe(item.expect);
    if ("doubt" in item) expect(Boolean(check.doubt)).toBe(item.doubt);
    if ("says" in item) expect(check.message).toContain(item.says);
  });
});

function reply(at: string[], settled: Slots, text: string) {
  const [scene, variant, node, id] = at as [
    ScenarioId,
    VariantId,
    string,
    string,
  ];
  const turn = getConversationTurn(scene, variant, node, settled)!;
  const choice = turn.choices.find((item) => item.id === id)!;
  const others = turn.choices.filter((item) => item !== choice);
  return talkTyped(
    choice.accepted,
    others.flatMap(({ accepted }) => accepted),
    text,
    {
      scene,
      slots: { ...settled, ...choice.updates },
      updates: choice.updates,
      partner: turn.partner,
    },
  );
}
describe("a reply in a dialogue", () => {
  const rows = bank.talk.flatMap(({ at, slots, say }) =>
    say.map(([text, expected, says]) => ({ at, slots, text, expected, says })),
  );
  it.each(rows)("$text → $expected", ({ at, slots, text, expected, says }) => {
    const { outcome, message } = reply(at, slots as unknown as Slots, text);
    expect(outcome).toBe(expected);
    if (says) expect(message).toContain(says);
  });

  it("accepts every published reply of every dialogue", () => {
    const seen = new Set<string>();
    const refused: string[] = [];
    for (const { id: scene } of conversationScenarios)
      for (const variant of conversationVariants) {
        const start = createConversationContext(scene, variant);
        const visit = (node: string, slots: Slots) => {
          const key = [scene, variant, node, JSON.stringify(slots)].join("/");
          if (seen.has(key)) return;
          seen.add(key);
          const turn = getConversationTurn(scene, variant, node, slots)!;
          for (const { id, accepted, updates, next } of turn.choices) {
            for (const text of accepted)
              if (
                reply([scene, variant, node, id], slots, text).outcome !==
                "right"
              )
                refused.push(text);
            if (next) visit(next, { ...slots, ...updates });
          }
        };
        visit(start.nodeId, start.slots);
      }
    expect(seen.size).toBeGreaterThan(300);
    expect(refused).toEqual([]);
  });
});
