import { expect, it } from "vitest";
import { extractPracticeWords } from "./word-practice-model";

it("preserves contractions, casing, punctuation gaps and UTF-16 positions", () => {
  const text = "👋 I’m a Technical Account Manager; I'm happy!";
  const words = extractPracticeWords(text);
  expect(words.map((word) => word.text)).toEqual([
    "I’m",
    "a",
    "Technical",
    "Account",
    "Manager",
    "I'm",
    "happy",
  ]);
  expect(words[0]).toMatchObject({ start: 3, end: 6, lookup: "i'm" });
  for (const word of words)
    expect(text.slice(word.start, word.end)).toBe(word.text);
  expect(words[2].lookup).toBe("technical");
});
it("keeps repeated words distinct and extracts Latin words without fabricating number words", () => {
  const text =
    "中文 café cafe\u0301 Ｈｅｌｌｏ hello hello 2026 B2B; co-worker.";
  const words = extractPracticeWords(text);
  expect(words.map((word) => word.text)).toEqual([
    "café",
    "cafe\u0301",
    "Ｈｅｌｌｏ",
    "hello",
    "hello",
    "B2B",
    "co",
    "worker",
  ]);
  expect(words.map((word) => word.lookup)).toEqual([
    "café",
    "café",
    "hello",
    "hello",
    "hello",
    "b2b",
    "co",
    "worker",
  ]);
  expect(new Set(words.map((word) => word.key)).size).toBe(words.length);
  expect(extractPracticeWords(text)).toEqual(words);
});
it("leaves quotes as punctuation, rejects excessive input and accepts empty non-English text", () => {
  expect(
    extractPracticeWords("‘hello’ customers’").map((word) => word.text),
  ).toEqual(["hello", "customers"]);
  expect(extractPracticeWords("中文 123 ...")).toEqual([]);
  expect(extractPracticeWords("")).toEqual([]);
  expect(() => extractPracticeWords("a".repeat(10001))).toThrow();
  expect(() => extractPracticeWords("a ".repeat(1501))).toThrow();
});
