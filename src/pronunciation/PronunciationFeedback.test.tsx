import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PronunciationFeedback from "./PronunciationFeedback";
import type { PronunciationResult } from "./types";
const result: PronunciationResult = {
  id: "one",
  provider: "azure",
  locale: "en-US",
  referenceText: "Hello team",
  recognizedText: "Hello team",
  kind: "sentence",
  status: "assessed",
  scores: { accuracy: 85, completeness: 100, fluency: 70, pronunciation: 80 },
  words: [
    {
      word: "Hello",
      accuracy: 60,
      errorType: "None",
      phonemes: [
        { phoneme: "h", accuracy: 40 },
        { phoneme: "ə", accuracy: null },
      ],
    },
    { word: "team", accuracy: null, errorType: "Omission", phonemes: [] },
  ],
};
afterEach(cleanup);
it("does not label an unflagged low-score word as having no pronunciation problem", () => {
  const onListen = vi.fn(),
    onRetry = vi.fn();
  render(
    <PronunciationFeedback
      result={result}
      disabled={false}
      onListen={onListen}
      onRetry={onRetry}
    />,
  );
  expect(screen.getByText("建议再练这个词")).toBeTruthy();
  expect(screen.getByText("可能漏读")).toBeTruthy();
  expect(screen.queryByText("未标出发音问题")).toBeNull();
  expect(screen.getByText(/未返回分数/)).toBeTruthy();
  expect(screen.getByText("连贯性")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "慢速听 Hello" }));
  expect(onListen).toHaveBeenCalledWith("Hello", true);
  fireEvent.click(screen.getByRole("button", { name: "重练 Hello" }));
  expect(onRetry).toHaveBeenCalledWith("Hello");
});
it("does not offer fabricated scores for no speech or missing evidence", () => {
  render(
    <PronunciationFeedback
      result={{ ...result, status: "unrecognized" }}
      disabled
      onListen={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getByText("暂无法判断")).toBeTruthy();
  expect(screen.queryByText("85 / 100")).toBeNull();
});
it("does not teach an inserted word as a target to practise", () => {
  const inserted: PronunciationResult = {
    ...result,
    words: [
      { word: "extra", accuracy: 90, errorType: "Insertion", phonemes: [] },
    ],
  };
  render(
    <PronunciationFeedback
      result={inserted}
      disabled={false}
      onListen={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getByText("原句中没有这个词，重读时略过。")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "重练 extra" })).toBeNull();
  expect(screen.queryByRole("button", { name: "慢速听 extra" })).toBeNull();
});

const localResult: PronunciationResult = {
  ...result,
  provider: "local",
  scores: {
    accuracy: null,
    fluency: null,
    completeness: null,
    pronunciation: null,
  },
  comparison: { status: "review", method: "phoneme-comparison-v1" },
  words: [
    {
      word: "Hello",
      errorType: "Mispronunciation",
      accuracy: null,
      phonemes: [],
      comparison: {
        status: "review",
        expected: ["h", "ə", "l", "oʊ"],
        heard: ["h", "ɛ", "l", "oʊ"],
      },
    },
    {
      word: "team",
      errorType: "Omission",
      accuracy: null,
      phonemes: [],
      comparison: { status: "review", expected: ["t", "iː", "m"], heard: [] },
    },
    {
      word: "extra",
      errorType: "Insertion",
      accuracy: null,
      phonemes: [],
      comparison: { status: "review", expected: [], heard: ["x"] },
    },
  ],
};
it("shows actual local sound comparisons and omission guidance with no fabricated percentages", () => {
  const onListen = vi.fn(),
    onRetry = vi.fn();
  render(
    <PronunciationFeedback
      result={localResult}
      disabled={false}
      onListen={onListen}
      onRetry={onRetry}
    />,
  );
  expect(screen.getByText("这些地方再读一遍")).toBeTruthy();
  expect(screen.getByText("h · ə · l · oʊ")).toBeTruthy();
  expect(screen.getByText("h · ɛ · l · oʊ")).toBeTruthy();
  expect(screen.getByText("这次没有听清")).toBeTruthy();
  expect(screen.getByText("可能漏读，补上这个词")).toBeTruthy();
  expect(screen.getByText("原句中没有这个词，重读时略过。")).toBeTruthy();
  expect(screen.queryByText(/\/ 100/)).toBeNull();
  expect(screen.queryByText(/Azure Speech/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "慢速听 Hello" }));
  expect(onListen).toHaveBeenCalledWith("Hello", true);
  fireEvent.click(screen.getByRole("button", { name: "重练 team" }));
  expect(onRetry).toHaveBeenCalledWith("team");
  expect(screen.queryByRole("button", { name: "重练 extra" })).toBeNull();
});
it("keeps local uncertain and unavailable evidence distinct from a match", () => {
  const uncertain: PronunciationResult = {
    ...localResult,
    comparison: { status: "uncertain", method: "phoneme-comparison-v1" },
    words: [
      {
        word: "Hello",
        errorType: "Unknown",
        accuracy: null,
        phonemes: [],
        comparison: { status: "uncertain", expected: [], heard: [] },
      },
    ],
  };
  const view = render(
    <PronunciationFeedback
      result={uncertain}
      disabled
      onListen={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getByText("本次暂无法判断")).toBeTruthy();
  expect(screen.getByText("这个词暂无法判断")).toBeTruthy();
  expect(screen.getByText("暂无可靠参考")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "重练 Hello" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  view.rerender(
    <PronunciationFeedback
      result={{
        ...uncertain,
        status: "unrecognized",
        recognizedText: "",
        words: [],
      }}
      disabled={false}
      onListen={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getByText("本次暂无法判断")).toBeTruthy();
  expect(screen.queryByText(/辅助转写/)).toBeNull();
  expect(screen.queryByText(/本次读音匹配/)).toBeNull();
});
