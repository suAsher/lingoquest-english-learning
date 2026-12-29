import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { parseProgressData } from "../learning/validation";
import type {
  PronunciationResult,
  PronunciationWord,
} from "../pronunciation/types";
import {
  countMarks,
  marksFromPronunciation,
  marksFromTranscript,
} from "./align";
import {
  MAX_READER_CHECKS,
  applyReaderEvent,
  currentPassageId,
  parseReaderState,
  readerTasks,
} from "./state";

const word = (
  text: string,
  errorType: PronunciationWord["errorType"],
  status?: "matched" | "review" | "uncertain",
): PronunciationWord => ({
  word: text,
  accuracy: null,
  errorType,
  phonemes: [],
  ...(status ? { comparison: { status, expected: ["a"], heard: ["a"] } } : {}),
});
const result = (
  words: PronunciationWord[],
  status: PronunciationResult["status"] = "assessed",
): PronunciationResult => ({
  id: "x",
  provider: "local",
  locale: "en-US",
  referenceText: "",
  recognizedText: "",
  kind: "sentence",
  status,
  scores: {
    accuracy: null,
    fluency: null,
    completeness: null,
    pronunciation: null,
  },
  words,
  comparison: { status: "review", method: "phoneme-comparison-v1" },
});

describe("marksFromPronunciation", () => {
  const text = "I take an umbrella.";

  it("maps words one to one when the result lines up", () => {
    expect(
      marksFromPronunciation(
        text,
        result([
          word("I", "None", "matched"),
          word("take", "Mispronunciation", "review"),
          word("an", "Unknown", "uncertain"),
          word("umbrella", "Omission", "review"),
        ]),
      ),
    ).toEqual(["matched", "review", "uncertain", "omitted"]);
  });

  it("ignores inserted words", () => {
    expect(
      marksFromPronunciation(
        text,
        result([
          word("I", "None", "matched"),
          word("take", "None", "matched"),
          word("an", "None", "matched"),
          word("umbrella", "None", "matched"),
          word("please", "Insertion"),
        ]),
      ),
    ).toEqual(["matched", "matched", "matched", "matched"]);
  });

  it("never marks words it cannot line up as matched", () => {
    expect(
      marksFromPronunciation(
        text,
        result([
          word("I", "None", "matched"),
          word("umbrella", "None", "matched"),
        ]),
      ),
    ).toEqual(["matched", "uncertain", "uncertain", "matched"]);
  });

  it("marks everything uncertain when nothing was recognized", () => {
    expect(marksFromPronunciation(text, result([], "unrecognized"))).toEqual([
      "uncertain",
      "uncertain",
      "uncertain",
      "uncertain",
    ]);
  });

  it("treats a curly apostrophe like a straight one", () => {
    expect(
      marksFromPronunciation(
        "It’s fine",
        result([
          word("It's", "None", "matched"),
          word("fine", "None", "matched"),
        ]),
      ),
    ).toEqual(["matched", "matched"]);
  });
});

describe("marksFromTranscript", () => {
  it("separates missing words from words heard as something else", () => {
    expect(
      marksFromTranscript("I take an umbrella today", "I took an umbrella"),
    ).toEqual([
      "text-ok",
      "text-changed",
      "text-ok",
      "text-ok",
      "text-missing",
    ]);
  });

  it("never claims a pronunciation match", () => {
    const marks = marksFromTranscript("Go straight", "go straight");
    expect(marks).toEqual(["text-ok", "text-ok"]);
    expect(countMarks(marks).matched).toBe(0);
  });
});

describe("reader state", () => {
  const id = "my-morning";

  it("records steps, aids and checks, and round-trips through the parser", () => {
    let state = applyReaderEvent(
      undefined,
      { type: "open", id },
      "2026-11-28T01:00:00.000Z",
    );
    state = applyReaderEvent(
      state,
      { type: "step", id, step: "read" },
      "2026-11-28T01:01:00.000Z",
    );
    state = applyReaderEvent(state, { type: "aid", id, aid: "translation" });
    state = applyReaderEvent(state, {
      type: "questions",
      id,
      answered: 2,
      correct: 1,
    });
    state = applyReaderEvent(state, {
      type: "check",
      id,
      record: {
        source: "phoneme",
        segments: 3,
        words: 83,
        matched: 60,
        review: 5,
        omitted: 2,
        uncertain: 16,
      },
    });
    expect(state.passages[id].step).toBe("read");
    expect(state.passages[id].translations).toBe(1);
    expect(state.passages[id].checks).toHaveLength(1);
    expect(parseReaderState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("keeps only the latest checks", () => {
    let state = applyReaderEvent(undefined, { type: "open", id });
    for (let i = 0; i < MAX_READER_CHECKS + 5; i++)
      state = applyReaderEvent(state, {
        type: "check",
        id,
        record: {
          source: "self",
          segments: 1,
          words: 10,
          matched: 0,
          review: 0,
          omitted: 0,
          uncertain: 0,
        },
      });
    expect(state.passages[id].checks).toHaveLength(MAX_READER_CHECKS);
  });

  it("rejects a transcript check that claims matched sounds", () => {
    const state = applyReaderEvent(undefined, { type: "open", id });
    const forged = JSON.parse(JSON.stringify(state));
    forged.passages[id].checks = [
      {
        at: "2026-11-28T01:00:00.000Z",
        source: "transcript",
        segments: 1,
        words: 10,
        matched: 10,
        review: 0,
        omitted: 0,
        uncertain: 0,
      },
    ];
    expect(() => parseReaderState(forged)).toThrow();
  });

  it("drops unknown passages and ignores events for them", () => {
    const state = applyReaderEvent(undefined, { type: "open", id: "nope" });
    expect(state.passages).toEqual({});
    const parsed = parseReaderState({
      passages: {
        retired: { bad: true },
        ...applyReaderEvent(undefined, { type: "open", id }).passages,
      },
    });
    expect(Object.keys(parsed.passages)).toEqual([id]);
  });

  it("continues the most recent unfinished passage", () => {
    let state = applyReaderEvent(
      undefined,
      { type: "step", id, step: "read" },
      "2026-11-28T01:00:00.000Z",
    );
    state = applyReaderEvent(
      state,
      { type: "step", id: "new-phone", step: "read" },
      "2026-11-28T02:00:00.000Z",
    );
    expect(currentPassageId(state)).toBe("new-phone");
    state = applyReaderEvent(
      state,
      { type: "step", id: "new-phone", step: "summary" },
      "2026-11-28T03:00:00.000Z",
    );
    expect(currentPassageId(state)).toBe(id);
  });
});

describe("reading mistakes", () => {
  const answer = (
    state: Parameters<typeof applyReaderEvent>[0],
    id: string,
    choices: number[],
    correct: number,
    now: string,
  ) =>
    applyReaderEvent(
      state,
      { type: "questions", id, choices, answered: 2, correct },
      now,
    );
  it("keeps an earlier text with mistakes after a later one is read", () => {
    let state = answer(
      undefined,
      "asking-the-way",
      [1, 2],
      0,
      "2026-12-25T01:00:00.000Z",
    );
    state = answer(
      state,
      "project-update",
      [1, 1],
      2,
      "2026-12-25T02:00:00.000Z",
    );
    expect(readerTasks(state).mistakes).toEqual([
      { id: "asking-the-way", title: "问路", wrong: 2 },
    ]);
  });
  it("keeps the first result through later attempts and the parser", () => {
    let state = answer(
      undefined,
      "my-morning",
      [9, 9],
      0,
      "2026-12-25T01:00:00.000Z",
    );
    expect(state.passages["my-morning"].firstQuestions).toBeUndefined();
    state = answer(state, "my-morning", [0, 0], 1, "2026-12-25T02:00:00.000Z");
    state = answer(state, "my-morning", [0, 1], 2, "2026-12-25T03:00:00.000Z");
    const saved = parseReaderState(JSON.parse(JSON.stringify(state)));
    expect(saved.passages["my-morning"].firstQuestions).toEqual({
      answered: 2,
      correct: 0,
    });
    const broken = JSON.parse(JSON.stringify(state));
    broken.passages["my-morning"].firstQuestions.correct = 3;
    expect(() => parseReaderState(broken)).toThrow();
  });
});

describe("progress backup", () => {
  it("keeps reader progress through the shared progress validator", () => {
    const reader = applyReaderEvent(undefined, {
      type: "open",
      id: "my-morning",
    });
    const progress = { ...createInitialProgress(), reader };
    expect(
      parseProgressData(JSON.parse(JSON.stringify(progress))).reader,
    ).toEqual(reader);
    expect("reader" in parseProgressData(createInitialProgress())).toBe(false);
  });
});
