import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { passageWords, readerPassages } from "../reader/content";
import {
  applyReaderEvent,
  begun,
  currentPassageId,
  readerToday,
} from "../reader/state";
import type { ReaderState } from "../reader/types";
import { nextText } from "./start";
import { doneToday } from "./today";

const at = "2026-12-29T09:00:00.000Z";
const day = "2026-12-29";
const words = (id: string | null) =>
  passageWords(readerPassages.find((passage) => passage.id === id)!);
/** A text read to the end, with this many right answers out of two. */
const read = (state: ReaderState | undefined, id: string, correct: number) =>
  [
    { type: "step" as const, step: "read" as const },
    {
      type: "questions" as const,
      choices: [0, 0],
      answered: 2,
      correct,
    },
    { type: "quiet" as const },
  ].reduce((now, event) => applyReaderEvent(now, { ...event, id }, at), state)!;

describe("looking at a text is not reading it", () => {
  const looked = applyReaderEvent(
    undefined,
    { type: "open", id: "new-coworker" },
    at,
  );
  it("keeps an opened word list out of what is under way", () => {
    expect(looked.passages["new-coworker"].step).toBe("preview");
    expect(begun(looked.passages["new-coworker"])).toBe(false);
    expect(currentPassageId(looked)).toBeNull();
    expect(readerToday(looked, day).started).toBe(false);
    expect(nextText(looked)).toBe(readerPassages[0].id);
  });
  it("starts with the text itself", () => {
    const state = applyReaderEvent(
      looked,
      { type: "step", id: "new-coworker", step: "read" },
      at,
    );
    expect(currentPassageId(state)).toBe("new-coworker");
  });
});

describe("the next text stays close to the last one", () => {
  it("does not jump from 81 to 291 words, whatever the word level", () => {
    const state = read(undefined, "new-coworker", 2);
    for (const rank of [1, 2001]) {
      const next = nextText(state, rank);
      expect(next).not.toBe("new-coworker");
      expect(words(next)).toBeLessThanOrEqual(81 * 1.6);
    }
  });
  it("grows after a full score and waits after a mistake", () => {
    const short = readerPassages
      .filter(({ stage }) => stage === "foundation")
      .map(({ id }) => id);
    const upTo = (correct: number) =>
      words(
        nextText(
          short.reduce<ReaderState | undefined>(
            (state, id) => read(state, id, correct),
            undefined,
          ),
        ),
      );
    expect(upTo(2)).toBeGreaterThan(100);
    expect(upTo(1)).toBeLessThanOrEqual(upTo(2));
  });
  it("offers every text once and then none", () => {
    let state: ReaderState | undefined;
    const seen: string[] = [];
    for (let id = nextText(state); id; id = nextText(state)) {
      expect(seen).not.toContain(id);
      seen.push(id);
      state = read(state, id, 2);
    }
    expect(seen).toHaveLength(readerPassages.length);
  });
});

describe("what was finished today", () => {
  it("names the real episode, text and corrections, not the next ones", () => {
    const record = {
      ...createInitialProgress(),
      reader: read(undefined, "new-coworker", 2),
    };
    record.listen = {
      episodes: {
        "work-1": { done: day, lastAt: at },
        "work-2": { done: "2026-12-28", lastAt: at },
      },
    } as unknown as typeof record.listen;
    record.evidence = {
      items: {
        "work-1": {
          b0: { first: { at, ok: false }, last: { at, ok: true } },
          b1: { first: { at, ok: true } },
        },
      },
    } as unknown as typeof record.evidence;
    const done = doneToday(record, day);
    expect(done.episodes).toEqual([
      { id: "work-1", story: "新工作", n: 1, title: "第一天" },
    ]);
    expect(done.texts).toEqual([{ id: "new-coworker", title: "新同事" }]);
    expect(done.corrected).toBe(1);
    expect(doneToday(createInitialProgress(), day)).toEqual({
      words: { fresh: 0, answered: 0, correct: 0 },
      episodes: [],
      texts: [],
      corrected: 0,
    });
  });
});
