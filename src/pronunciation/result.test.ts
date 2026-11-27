import { expect, it } from "vitest";
import {
  resultSummary,
  targetIssue,
  targetKind,
  validCapabilities,
  validResult,
} from "./result";
import type { PronunciationRequest, PronunciationResult } from "./types";
const request: PronunciationRequest = {
  requestId: "one",
  referenceText: "Hello",
  kind: "word",
  audioBase64: "audio",
  consentVersion: "azure-pronunciation-v1",
};
const result: PronunciationResult = {
  id: "one",
  referenceText: "Hello",
  recognizedText: "Hello",
  provider: "azure",
  locale: "en-US",
  kind: "word",
  status: "assessed",
  scores: { accuracy: 90, completeness: 100, fluency: 90, pronunciation: 90 },
  words: [{ word: "Hello", accuracy: 90, errorType: "None", phonemes: [] }],
};
const caps = {
  enabled: true,
  reason: null,
  provider: "azure",
  locale: "en-US",
  maxSeconds: 30,
  maxReferenceChars: 500,
  maxWords: 60,
  consentVersion: "azure-pronunciation-v1",
};
it("validates capabilities and exact result identity without coercing scores", () => {
  expect(validCapabilities(caps)).toBe(true);
  for (const bad of [
    null,
    {},
    { ...caps, provider: "unknown" },
    { ...caps, maxSeconds: 60 },
    { ...caps, consentVersion: "old" },
  ])
    expect(validCapabilities(bad)).toBe(false);
  expect(validResult(result, request)).toBe(true);
  for (const bad of [
    null,
    {},
    { ...result, id: "another" },
    { ...result, referenceText: "Morning" },
    { ...result, kind: "sentence" },
    { ...result, scores: { ...result.scores, accuracy: "90" } },
    { ...result, scores: { ...result.scores, accuracy: NaN } },
    { ...result, words: [{ ...result.words[0], accuracy: 101 }] },
    {
      ...result,
      words: [
        { ...result.words[0], phonemes: [{ phoneme: "h", accuracy: -1 }] },
      ],
    },
    { ...result, words: Array(121).fill(result.words[0]) },
  ])
    expect(validResult(bad, request)).toBe(false);
});
it("rejects empty or oversized targets instead of silently trimming the task", () => {
  expect(targetIssue("Hello", "word")).toBe("");
  expect(targetIssue("Hi team.", "sentence")).toBe("");
  expect(targetIssue("", "word")).toContain("选择");
  expect(targetIssue("Hello team", "word")).toContain("一个单词");
  expect(targetIssue("a".repeat(501), "sentence")).toContain("拆成短句");
  expect(targetIssue(Array(61).fill("a").join(" "), "sentence")).toContain(
    "拆成短句",
  );
});
it("uses the server lexical grammar for hyphens, punctuation, controls and English text", () => {
  expect(targetKind("co-worker")).toBe("sentence");
  expect(targetKind("hello/world")).toBe("sentence");
  expect(targetKind("don't")).toBe("word");
  expect(targetKind("we’re")).toBe("word");
  expect(targetKind("café")).toBe("word");
  expect(targetIssue("co-worker", "word")).toContain("一个单词");
  expect(targetIssue("co-worker", "sentence")).toBe("");
  expect(targetIssue("a".repeat(100), "word")).toBe("");
  expect(targetIssue("a".repeat(101), "word")).toContain("单词过长");
  expect(targetIssue(`Hello ${"a".repeat(101)}.`, "sentence")).toContain(
    "单词过长",
  );
  expect(targetIssue(Array(61).fill("a").join("-"), "sentence")).toContain(
    "拆成短句",
  );
  for (const value of [
    "中文",
    "123",
    "é",
    "hello\nteam",
    "hello\tteam",
    "hello\u007f",
    "hello\u0000",
  ])
    expect(targetIssue(value, "sentence")).not.toBe("");
});
it("does not turn a high acoustic score for different recognized words into a pass", () => {
  expect(resultSummary({ ...result, recognizedText: "World" })).toBe(
    "建议重练",
  );
  expect(resultSummary({ ...result, recognizedText: "" })).toBe("暂无法判断");
});
it("keeps unknown, missing, and error evidence distinct from learning feedback", () => {
  expect(resultSummary(result)).toBe("本次较清楚");
  for (const value of [
    { ...result, status: "unrecognized" },
    { ...result, scores: { ...result.scores, accuracy: null } },
    { ...result, words: [] },
    { ...result, words: [{ ...result.words[0], errorType: "Unknown" }] },
    { ...result, words: [{ ...result.words[0], accuracy: null }] },
    {
      ...result,
      kind: "sentence",
      scores: { ...result.scores, completeness: null },
    },
  ])
    expect(resultSummary(value as PronunciationResult)).toBe("暂无法判断");
  for (const value of [
    { ...result, scores: { ...result.scores, accuracy: 50 } },
    { ...result, words: [{ ...result.words[0], errorType: "Omission" }] },
    { ...result, words: [{ ...result.words[0], accuracy: 60 }] },
    {
      ...result,
      kind: "sentence",
      scores: { ...result.scores, completeness: 80 },
    },
  ])
    expect(resultSummary(value as PronunciationResult)).toBe("建议重练");
});

const localRequest = {
  ...request,
  consentVersion: "local-pronunciation-v1" as const,
};
const localResult = {
  ...result,
  provider: "local" as const,
  scores: {
    accuracy: null,
    fluency: null,
    completeness: null,
    pronunciation: null,
  },
  comparison: {
    status: "matched" as const,
    method: "phoneme-comparison-v1" as const,
  },
  words: [
    {
      word: "Hello",
      accuracy: null,
      errorType: "None" as const,
      phonemes: [],
      comparison: {
        status: "matched" as const,
        expected: ["h", "ə", "l", "oʊ"],
        heard: ["h", "ə", "l", "oʊ"],
      },
    },
  ],
};
it("accepts local capability only with local consent and a bounded non-scoring comparison", () => {
  expect(
    validCapabilities({
      ...caps,
      provider: "local",
      consentVersion: "local-pronunciation-v1",
    }),
  ).toBe(true);
  expect(validCapabilities({ ...caps, provider: "local" })).toBe(false);
  expect(
    validCapabilities({ ...caps, consentVersion: "local-pronunciation-v1" }),
  ).toBe(false);
  expect(validResult(localResult, localRequest)).toBe(true);
  expect(validResult(localResult, request)).toBe(false);
  expect(validResult(result, localRequest)).toBe(false);
  for (const invalid of [
    { ...localResult, scores: { ...localResult.scores, accuracy: 100 } },
    {
      ...localResult,
      comparison: { ...localResult.comparison, method: "invented" },
    },
    {
      ...localResult,
      comparison: { ...localResult.comparison, status: "perfect" },
    },
    { ...localResult, words: [{ ...localResult.words[0], accuracy: 100 }] },
    {
      ...localResult,
      words: [
        {
          ...localResult.words[0],
          comparison: {
            ...localResult.words[0].comparison,
            heard: ["w", "ɜː", "l", "d"],
          },
        },
      ],
    },
    {
      ...localResult,
      words: [
        {
          ...localResult.words[0],
          comparison: {
            ...localResult.words[0].comparison,
            heard: [],
            expected: [],
          },
        },
      ],
    },
    {
      ...localResult,
      words: [
        { ...localResult.words[0], phonemes: [{ phoneme: "h", accuracy: 90 }] },
      ],
    },
    {
      ...localResult,
      words: [
        {
          ...localResult.words[0],
          comparison: {
            ...localResult.words[0].comparison,
            heard: Array(101).fill("h"),
          },
        },
      ],
    },
    {
      ...localResult,
      words: [
        {
          ...localResult.words[0],
          comparison: {
            ...localResult.words[0].comparison,
            expected: ["x".repeat(31)],
          },
        },
      ],
    },
  ])
    expect(validResult(invalid, localRequest)).toBe(false);
});
it("uses local acoustic comparisons without inventing a numerical accuracy", () => {
  expect(resultSummary(localResult)).toBe("本次读音匹配");
  expect(
    resultSummary({
      ...localResult,
      comparison: { ...localResult.comparison, status: "review" },
    }),
  ).toBe("这些地方再读一遍");
  expect(resultSummary({ ...localResult, recognizedText: "World" })).toBe(
    "本次读音匹配",
  );
  expect(resultSummary({ ...localResult, recognizedText: "" })).toBe(
    "本次读音匹配",
  );
  for (const uncertain of [
    { ...localResult, status: "unrecognized" },
    {
      ...localResult,
      comparison: { ...localResult.comparison, status: "uncertain" },
    },
    { ...localResult, words: [] },
    {
      ...localResult,
      words: [{ ...localResult.words[0], comparison: undefined }],
    },
    {
      ...localResult,
      words: [
        {
          ...localResult.words[0],
          comparison: {
            ...localResult.words[0].comparison,
            status: "uncertain",
          },
        },
      ],
    },
  ])
    expect(resultSummary(uncertain as PronunciationResult)).toBe(
      "本次暂无法判断",
    );
});
