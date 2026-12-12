import { describe, it, expect } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { getLearningDays } from "../learning/learning-days";
import { parseProgress, serializeProgress } from "../learning/storage";
import { applyReaderEvent, readerToday } from "../reader/state";
import {
  applyStarterEvent,
  starterLesson,
  scenes,
  parseStarterState,
} from "./starter";
import { loadWords } from "../vocab/words";
import { loadStory } from "../listen/stories";
import { findPassage } from "../reader/content";
import { studyToday } from "./today";

const day = "2026-12-12",
  tomorrow = "2026-12-13",
  id = "work";
describe("two-minute lesson and day boundaries", () => {
  it("links to the right words, recordings and passages", async () => {
    const words = await loadWords();
    for (const scene of scenes) {
      const story = await loadStory(scene.id);
      expect(story.episodes[0].lines[scene.line].en).toBe(scene.phrase);
      expect(words[scene.rank - 1].word).toBe(scene.word);
      expect(findPassage(scene.reader)).toBeTruthy();
    }
  });
  it("resumes on the same question then schedules a different role without counting visits", () => {
    const progress = createInitialProgress();
    const entry = applyStarterEvent(undefined, {
      id,
      type: "choose",
      choice: 1,
      day,
    });
    progress.starter = entry;
    expect(getLearningDays(progress)).toEqual([]);
    expect(
      starterLesson(parseProgress(serializeProgress(progress)).starter, day),
    ).toMatchObject({ phase: "answer", choice: 1 });
    const done = applyStarterEvent(entry, { id, type: "finish", day });
    expect(applyStarterEvent(done, { id, type: "recall", day })).toBe(done);
    expect(starterLesson(done, day, id)).toMatchObject({
      phase: "summary",
      due: tomorrow,
    });
    expect(starterLesson(done, tomorrow)).toMatchObject({
      phase: "recall",
      id,
    });
    const recalled = applyStarterEvent(done, {
      id,
      type: "recall",
      day: tomorrow,
    });
    expect(
      getLearningDays(
        parseProgress(serializeProgress({ ...progress, starter: recalled })),
      ),
    ).toEqual([day, tomorrow]);
    expect(starterLesson(recalled, tomorrow).id).not.toBe(id);
    expect(() =>
      parseStarterState({ entries: { work: { choice: 3 } }, days: [] }),
    ).toThrow();
    expect(() =>
      parseStarterState({
        entries: { work: { choice: 2, recalled: day } },
        days: [],
      }),
    ).toThrow();
    expect(() =>
      parseStarterState({ entries: {}, days: ["2026-02-31"] }),
    ).toThrow();
  });
  it("preserves quiet completion across days, even after the last 20 readings rotate", () => {
    const id = "my-morning";
    const at = (number: number) => new Date(2026, 11, number, 12).toISOString();
    let r = applyReaderEvent(undefined, { type: "quiet", id }, at(11));
    expect(r.passages[id].pendingAloud).toBeFalsy();
    r = applyReaderEvent(
      r,
      { type: "questions", id, answered: 2, correct: 1, choices: [1, 0] },
      at(12),
    );
    r = applyReaderEvent(r, { type: "quiet", id }, at(12));
    r = applyReaderEvent(r, { type: "open", id }, at(13));
    const copy = parseProgress(
      serializeProgress({ ...createInitialProgress(), reader: r }),
    );
    expect(copy.reader?.passages[id].checks).toHaveLength(0);
    expect(studyToday(copy, day, 5).finished).toBe(1);
    expect(readerToday(copy.reader, tomorrow)).toMatchObject({
      done: false,
      pending: id,
    });
    expect(getLearningDays(copy)).toEqual([day]);
    for (let n = 13; n < 35; n++)
      r = applyReaderEvent(
        r,
        {
          type: "check",
          id,
          record: {
            source: "self",
            segments: 1,
            words: 5,
            matched: 0,
            omitted: 0,
            uncertain: 0,
            review: 0,
          },
        },
        at(n),
      );
    expect(readerToday(r, tomorrow)).toMatchObject({
      aloud: true,
      pending: null,
    });
    expect(r.passages[id].checks).toHaveLength(20);
    expect(
      getLearningDays(parseProgress(serializeProgress({ ...copy, reader: r }))),
    ).toHaveLength(23);
    expect(() =>
      parseProgress(
        JSON.stringify({
          ...copy,
          reader: {
            passages: { [id]: { ...r.passages[id], choices: [1, 99] } },
          },
        }),
      ),
    ).toThrow();
  });
});
