import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyEvidence } from "../learning/evidence";
import type { Progress } from "../learning/types";
import { checkPattern } from "../listen/answers";
import { episodeId, listenCatalog } from "../listen/catalog";
import { applyListenEvent } from "../listen/state";
import { loadStory } from "../listen/stories";
import { answer, createVocabState, introduce } from "../vocab/engine";
import { loadWords } from "../vocab/words";
import {
  openShort,
  patternIndex,
  planShort,
  savedShort,
  sentenceChoice,
  shortNote,
  wordChoice,
} from "./short";

const today = "2026-12-26";
const learner = (more: Partial<Progress> = {}): Progress => ({
  ...createInitialProgress(),
  ...more,
});
const due = learner({ vocab: introduce(createVocabState(), 9, today) });
const wrote = (progress: Progress, id: string, pattern: number, at: string) =>
  learner({
    ...progress,
    evidence: applyEvidence(
      progress.evidence,
      { type: "answer", id, slot: `p${patternIndex(pattern)}`, ok: true },
      at,
    ),
  });

describe("what a set holds", () => {
  it("starts with a due word, or a new sentence when none is due", () => {
    expect(planShort(due, today, "work-1")).toEqual({
      day: today,
      word: 9,
      id: "work-1",
      pattern: 0,
      step: 1,
    });
    expect(planShort(learner(), today, "trip-1")).toMatchObject({
      word: null,
      id: "trip-1",
    });
    expect(shortNote(due, today, null)).toContain("复习 1 个词");
    expect(shortNote(learner(), today, null)).toContain("看懂 1 句话");
  });

  it("takes patterns in turn, from heard episodes first, and skips finished drills", () => {
    let progress = wrote(learner(), "work-1", 0, "2026-12-26T01:00:00Z");
    expect(planShort(progress, today, "work-1")).toMatchObject({
      id: "work-1",
      pattern: 1,
    });
    const listen = applyListenEvent(undefined, {
      type: "blind",
      id: "trip-2",
      plays: 1,
      answered: 2,
      correct: 1,
    });
    progress = learner({ ...progress, listen });
    expect(planShort(progress, today, "work-1").id).toBe("trip-2");
    const drilled = applyListenEvent(listen, {
      type: "pattern",
      id: "trip-2",
      items: 9,
      firstTry: 5,
    });
    expect(planShort(learner({ listen: drilled }), today, "work-1").id).toBe(
      "work-1",
    );
  });

  it("returns to the oldest sentence when all have been written", () => {
    let progress = learner();
    let minute = 0;
    for (const story of listenCatalog)
      for (const { n } of story.episodes)
        for (const pattern of [0, 1, 2])
          progress = wrote(
            progress,
            episodeId(story.id, n),
            pattern,
            new Date(Date.UTC(2026, 10, 1, 0, minute++)).toISOString(),
          );
    const first = episodeId(listenCatalog[0].id, 1);
    expect(planShort(progress, today, null)).toMatchObject({
      id: first,
      pattern: 0,
    });
  });
});

describe("pausing", () => {
  const set = planShort(due, today, "work-1");
  it("goes on with today's open set", () => {
    const paused = { ...set, step: 2 as const };
    expect(openShort(due, today, "trip-1", paused)).toEqual(paused);
    expect(openShort(due, today, "trip-1", set)).toEqual(set);
    expect(shortNote(due, today, paused)).toContain("还差");
  });
  it("replaces a word reviewed elsewhere, a finished set and one from yesterday", () => {
    const reviewed = learner({ vocab: answer(due.vocab!, 9, true, today) });
    expect(openShort(reviewed, today, "work-1", set).word).toBeNull();
    const finished = { ...set, step: 3 as const };
    expect(openShort(due, today, "work-1", finished).step).toBe(1);
    expect(shortNote(due, today, finished)).toContain("已完成");
    expect(savedShort(JSON.stringify(set), "2026-12-27")).toBeNull();
  });
  it("ignores damaged data", () => {
    for (const raw of [
      "",
      "{",
      "null",
      "[]",
      '"x"',
      JSON.stringify({ ...set, id: "gone-1" }),
      JSON.stringify({ ...set, pattern: 9 }),
      JSON.stringify({ ...set, step: "2" }),
    ])
      expect(savedShort(raw, today)).toBeNull();
    expect(savedShort(JSON.stringify(set), today)).toEqual(set);
  });
});

describe("the questions", () => {
  it("can be asked for every word, silently and with one right option", async () => {
    const words = await loadWords();
    for (let rank = 1; rank <= words.length; rank += 1)
      for (const stage of [0, 3]) {
        const choice = wordChoice(rank, stage, words, 7);
        const labels = choice.options.map(({ text }) => text);
        if (
          labels.length !== 4 ||
          new Set(labels).size !== 4 ||
          !choice.text.some(({ hit }) => hit) ||
          choice.options.filter(({ id }) => id === choice.answer).length !== 1
        )
          throw new Error(`${words[rank - 1].word} at stage ${stage}`);
      }
  });

  it("have a pattern sentence for every episode that passes its own check", async () => {
    for (const { id, episodes } of listenCatalog) {
      const story = await loadStory(id);
      for (const { n } of episodes) {
        const { patterns } = story.episodes.find((item) => item.n === n)!;
        const drills = story.extras!.episodes.find((item) => item.n === n)!;
        for (const pattern of [0, 1, 2]) {
          const target = patterns[pattern].examples[1];
          expect(target.en).not.toBe(patterns[pattern].examples[0].en);
          expect(
            checkPattern(
              "translate",
              drills.patterns[pattern].frame,
              target.en,
              target.en,
            ).outcome,
          ).toBe("match");
          const choice = sentenceChoice(story, n, pattern, 3);
          expect(new Set(choice.options.map(({ text }) => text)).size).toBe(3);
          expect(choice.answer).toBe(pattern);
        }
      }
    }
  });
});
