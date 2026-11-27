import { describe, expect, it } from "vitest";
import {
  countWords,
  emptyStudy,
  normalizeScriptInput,
  parseScriptDocument,
  splitScript,
} from "./model";

const id = "01234567-89ab-4def-8123-0123456789ab";
const stamp = "2026-11-11T02:00:00.000Z";
const input = () => ({
  title: "My introduction",
  text: "Hi, everyone! I am glad to be here.",
  study: emptyStudy(),
});
describe("private script model", () => {
  it("normalizes plain text without mutating or silently changing words", () => {
    const value = {
      ...input(),
      title: "  My talk  ",
      text: " Hello.\r\n Nice to meet you. ",
    };
    const normalized = normalizeScriptInput(value);
    expect(normalized.title).toBe("My talk");
    expect(normalized.text).toBe("Hello.\n Nice to meet you.");
    expect(normalized.study).not.toBe(value.study);
    expect(value.title).toBe("  My talk  ");
  });
  it("segments sentences and preserves decimal, initials, abbreviation, and quoted endings", () => {
    expect(
      splitScript(
        'Dr. Lee works in the U.S. office. He paid 3.50 dollars.\n"Nice to meet you!" I agree.',
      ),
    ).toEqual([
      "Dr. Lee works in the U.S. office.",
      "He paid 3.50 dollars.",
      '"Nice to meet you!"',
      "I agree.",
    ]);
    expect(splitScript("Mr. A. Smith is here. Good morning!")).toEqual([
      "Mr. A. Smith is here.",
      "Good morning!",
    ]);
    expect(countWords("I'm a part-time TAM at GMI Cloud.")).toBe(9);
  });
  it("requires bounded title, English text, words, sentences and valid objects", () => {
    for (const value of [
      null,
      [],
      {},
      { ...input(), title: "" },
      { ...input(), title: "a".repeat(101) },
      { ...input(), text: "你好" },
      { ...input(), text: "a".repeat(10001) },
      { ...input(), text: "word ".repeat(1501) },
      { ...input(), text: "Hi. ".repeat(201) },
      { ...input(), text: "Hi\u0000world" },
    ]) {
      expect(() => normalizeScriptInput(value)).toThrow();
    }
    expect(() =>
      normalizeScriptInput({ ...input(), text: "word ".repeat(1500) }),
    ).not.toThrow();
  });
  it("deduplicates bounded indices and validates attempt evidence without inventing completion", () => {
    const attempt = {
      id,
      at: stamp,
      scope: "sentence",
      index: 0,
      source: "recognition",
      expectedWords: 2,
      matchedWords: 2,
      missingWords: 0,
      extraWords: 0,
      changedWords: 0,
      completed: false,
    };
    const value = {
      ...input(),
      study: {
        sentenceChecks: [1, 1],
        focusSentences: [0, 0],
        attempts: [attempt],
      },
    };
    expect(normalizeScriptInput(value).study).toEqual({
      sentenceChecks: [1],
      focusSentences: [0],
      attempts: [attempt],
    });
    for (const patch of [
      { index: 2 },
      { at: "wrong" },
      { matchedWords: -1 },
      { expectedWords: 3 },
      { source: "ai" },
      { scope: "full", index: 0 },
      { id: "bad" },
      { completed: 1 },
      { extraWords: 1501 },
    ]) {
      expect(() =>
        normalizeScriptInput({
          ...input(),
          study: { ...emptyStudy(), attempts: [{ ...attempt, ...patch }] },
        }),
      ).toThrow();
    }
    expect(() =>
      normalizeScriptInput({
        ...input(),
        study: { ...emptyStudy(), sentenceChecks: [-1] },
      }),
    ).toThrow();
    expect(() =>
      normalizeScriptInput({
        ...input(),
        study: { ...emptyStudy(), focusSentences: [2] },
      }),
    ).toThrow();
    expect(() =>
      normalizeScriptInput({
        ...input(),
        study: { ...emptyStudy(), attempts: [attempt, attempt] },
      }),
    ).toThrow();
    expect(() =>
      normalizeScriptInput({
        ...input(),
        study: { ...emptyStudy(), attempts: Array(21).fill(attempt) },
      }),
    ).toThrow();
  });
  it("validates full self-checks, document identity, revision and chronology", () => {
    const value = {
      ...input(),
      id,
      revision: 1,
      createdAt: stamp,
      updatedAt: stamp,
    };
    expect(parseScriptDocument(value)).toEqual(value);
    for (const patch of [
      { id: "../../x" },
      { revision: 0 },
      { revision: 1.5 },
      { updatedAt: "bad" },
      { createdAt: "2026-11-12T00:00:00.000Z" },
    ])
      expect(() => parseScriptDocument({ ...value, ...patch })).toThrow();
    const self = {
      id,
      at: stamp,
      scope: "full",
      index: null,
      source: "self",
      expectedWords: countWords(value.text),
      matchedWords: 0,
      missingWords: 0,
      extraWords: 0,
      changedWords: 0,
      completed: true,
    };
    expect(
      normalizeScriptInput({
        ...input(),
        study: { ...emptyStudy(), attempts: [self] },
      }).study.attempts[0].completed,
    ).toBe(true);
  });
});
