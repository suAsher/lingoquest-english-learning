import { describe, expect, it } from "vitest";
import { CHALLENGE_GOAL, challengeKept, challengeTasks } from "./challenge";
import {
  allowKeeping,
  isKept,
  keptTitle,
  keepAnswer,
  KEPT_UNREADABLE,
  MAX_KEPT,
  parseKept,
  removeKept,
  type KeptAnswers,
} from "./kept";

const entry = {
  title: "情景练习 · 工作",
  prompt: "介绍你的工作",
  answer: "  I look after the app.  ",
  sample: "I'm responsible for the app.",
};
const at = "2026-12-26T10:00:00.000Z";
const empty = parseKept(null);

describe("kept answers", () => {
  it("knows an answer to a challenge kept before its name was written another way", () => {
    const now = challengeKept(challengeTasks[0], "Could you join us?");
    const before = { ...now, title: `新情境 · ${CHALLENGE_GOAL}` };
    expect(isKept(keepAnswer(empty, before, at), now)).toBe(true);
    expect(keptTitle(before.title)).toBe(`新情景 · ${CHALLENGE_GOAL}`);
    expect(keptTitle(entry.title)).toBe(entry.title);
  });

  it("starts by asking, and keeps one trimmed copy of the same answer", () => {
    expect(empty).toEqual({ mode: "ask", items: [] });
    const once = keepAnswer(empty, entry, at);
    expect(once).toEqual({
      mode: "on",
      items: [{ ...entry, answer: "I look after the app.", at }],
    });
    expect(keepAnswer(once, entry).items).toHaveLength(1);
    expect(isKept(once, entry)).toBe(true);
    expect(keepAnswer(empty, { ...entry, answer: "  " })).toBe(empty);
    expect(parseKept(JSON.stringify(once))).toEqual(once);
  });

  it("gives two answers from the same moment their own identity", () => {
    const two = keepAnswer(
      keepAnswer(empty, entry, at),
      { ...entry, answer: "Second" },
      at,
    );
    expect(two.items.map((item) => item.answer)).toEqual([
      "Second",
      "I look after the app.",
    ]);
    expect(removeKept(two, at).items.map((item) => item.answer)).toEqual([
      "Second",
    ]);
  });

  it("refuses a new one when full instead of dropping an old one", () => {
    let state: KeptAnswers = empty;
    for (let i = 0; i < MAX_KEPT; i += 1)
      state = keepAnswer(state, { ...entry, answer: `Answer ${i}` });
    expect(() => keepAnswer(state, entry)).toThrow("100 条");
    expect(() =>
      keepAnswer(empty, { ...entry, answer: "a".repeat(1001) }),
    ).toThrow("1000");
  });

  it("writes nothing while switched off, and explains again once switched on", () => {
    const off = allowKeeping(keepAnswer(empty, entry, at), false);
    expect(keepAnswer(off, { ...entry, answer: "New" })).toBe(off);
    expect(off.items).toHaveLength(1);
    expect(removeKept(off, at)).toEqual({ mode: "off", items: [] });
    expect(allowKeeping(off, true).mode).toBe("ask");
  });

  it("reports damaged data instead of treating it as empty", () => {
    for (const raw of [
      "{",
      "null",
      "[]",
      '{"mode":"on"}',
      '{"mode":"on","items":[{"at":1}]}',
    ])
      expect(() => parseKept(raw)).toThrow(KEPT_UNREADABLE);
  });
});
