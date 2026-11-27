import { expect, it } from "vitest";
import { compareScript } from "./compare";

it("aligns exact normalized text including apostrophes and safe contractions", () => {
  const result = compareScript(
    "I’m really happy. I'll help!",
    "i am REALLY happy, I will help",
  );
  expect(result).toMatchObject({
    expectedWords: 7,
    matchedWords: 7,
    missingWords: 0,
    extraWords: 0,
    changedWords: 0,
  });
  expect(result.tokens.every((token) => token.kind === "match")).toBe(true);
});
it("identifies omission, replacement and extra words while retaining order", () => {
  expect(
    compareScript("I am very happy today", "I am happy today now"),
  ).toMatchObject({
    expectedWords: 5,
    matchedWords: 4,
    missingWords: 1,
    extraWords: 1,
    changedWords: 0,
  });
  expect(
    compareScript("I really really like tea", "I really like tea").missingWords,
  ).toBe(1);
  expect(compareScript("I like tea", "I really like tea").extraWords).toBe(1);
  const changed = compareScript("I like tea", "I like coffee").tokens.at(-1);
  expect(changed).toEqual({
    kind: "changed",
    expected: "tea",
    actual: "coffee",
    expectedIndex: 2,
    actualIndex: 2,
  });
});
it("handles silence, unrelated text and bounded input without truncating silently", () => {
  expect(compareScript("Hello world", "")).toMatchObject({
    missingWords: 2,
    matchedWords: 0,
  });
  expect(compareScript("", "Hello")).toMatchObject({
    extraWords: 1,
    expectedWords: 0,
  });
  expect(compareScript("", "").tokens).toEqual([]);
  expect(() => compareScript("a ".repeat(1501), "hi")).toThrow();
  expect(() => compareScript("hi", "a ".repeat(1501))).toThrow();
  expect(() => compareScript("hi", "a".repeat(10001))).toThrow();
  expect(compareScript("It’s useful", "it's useful").matchedWords).toBe(2);
  // Ambiguous 's means is/has/possessive; do not silently guess its meaning.
  expect(
    compareScript("She's been here", "she is been here").matchedWords,
  ).toBeLessThan(4);
});
