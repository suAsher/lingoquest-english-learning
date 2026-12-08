// @vitest-environment node
import placementLines from "../../scripts/vocab-content/placement-lines.json";
import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { parseProgressData } from "../learning/validation";
import words from "./data/words.json";
import {
  MAX_BOOK,
  STABLE_STAGE,
  VOCAB_SIZE,
  addDays,
  answer,
  bandStats,
  buildSession,
  createVocabState,
  distractors,
  dueRanks,
  exerciseFor,
  introduce,
  markKnown,
  nextNewRanks,
  toggleBook,
  vocabBands,
} from "./engine";
import {
  PLACEMENT_PER_BAND,
  placementListening,
  placementSentences,
  samplePlacement,
  scorePlacement,
  sentenceTokens,
} from "./placement-model";
import { parseVocabState, recordPlacement } from "./state";
import type { VocabTuple } from "./types";

const data = words as unknown as VocabTuple[];
const today = "2026-12-01";

describe("word data", () => {
  it("holds every NGSL word once, each with a usable example", () => {
    expect(data).toHaveLength(VOCAB_SIZE);
    expect(new Set(data.map((item) => item[0].toLowerCase())).size).toBe(
      VOCAB_SIZE,
    );
    expect(new Set(data.map((item) => item[3].toLowerCase())).size).toBe(
      VOCAB_SIZE,
    );
    for (const [word, ipa, zh, example, form, exampleZh, def] of data) {
      expect(word && ipa && zh && exampleZh && def).toBeTruthy();
      expect(example.split(new RegExp(`\\b${form}\\b`)).length, word).toBe(2);
    }
  });

  it("covers the whole list with contiguous bands", () => {
    expect(vocabBands[0].from).toBe(1);
    expect(vocabBands.at(-1)!.to).toBe(VOCAB_SIZE);
    vocabBands
      .slice(1)
      .forEach((band, index) =>
        expect(band.from).toBe(vocabBands[index].to + 1),
      );
  });

  it("keeps the level-test audio script in step with the test content", () => {
    expect(placementLines).toEqual(placementListening.map((item) => item.text));
  });
});

describe("scheduling", () => {
  it("introduces words in frequency order from the starting rank and wraps", () => {
    // The core list runs straight on into the academic words, then wraps to rank 1.
    expect(nextNewRanks({ ...createVocabState(), startRank: 2808 }, 3)).toEqual([2808, 2809, 2810]);
    const state = { ...createVocabState(), startRank: 3764 };
    expect(nextNewRanks(state, 4)).toEqual([3764, 3765, 3766, 1]);
    expect(nextNewRanks(introduce(state, 3764, today), 3)).toEqual([3765, 3766, 1]);
  });

  it("moves a correct answer up one stage and a wrong one back to tomorrow", () => {
    let state = introduce(createVocabState(), 5, today);
    expect(state.cards[5]).toEqual({ s: 0, d: today, l: 0 });
    state = answer(state, 5, true, today);
    expect(state.cards[5]).toEqual({ s: 1, d: addDays(today, 1), l: 0 });
    state = answer(state, 5, true, addDays(today, 1));
    expect(state.cards[5]).toEqual({ s: 2, d: addDays(today, 3), l: 0 });
    state = answer(state, 5, false, addDays(today, 3));
    expect(state.cards[5]).toEqual({ s: 1, d: addDays(today, 4), l: 1 });
    expect(state.log[today]).toEqual({ n: 1, r: 1, c: 1 });
  });

  it("never passes the stable stage and keeps checking it every 60 days", () => {
    let state = createVocabState();
    state = { ...state, cards: { 9: { s: STABLE_STAGE, d: today, l: 0 } } };
    state = answer(state, 9, true, today);
    expect(state.cards[9]).toEqual({
      s: STABLE_STAGE,
      d: addDays(today, 60),
      l: 0,
    });
  });

  it("confirms 'already known' with one later check instead of trusting it", () => {
    const state = markKnown(createVocabState(), 12, today);
    expect(state.cards[12]).toEqual({ s: 6, d: addDays(today, 14), l: 0 });
    expect(dueRanks(state, today)).toEqual([]);
    expect(dueRanks(state, addDays(today, 14))).toEqual([12]);
    expect(state.log[today]).toBeUndefined();
  });

  it("puts due reviews first and holds back new words on a heavy day", () => {
    let state = createVocabState();
    for (let rank = 1; rank <= 30; rank++)
      state = {
        ...state,
        cards: { ...state.cards, [rank]: { s: 2, d: today, l: 0 } },
      };
    const short = buildSession(state, today, 5);
    expect(short.reviews).toHaveLength(20);
    expect(short.fresh).toEqual([]);
    expect(short.remainingDue).toBe(10);
    const long = buildSession(state, today, 20);
    expect(long.reviews).toHaveLength(30);
    expect(long.fresh).toHaveLength(12);
    expect(long.fresh[0]).toBe(31);
  });

  it("stops offering new words once today's quota is used", () => {
    let state = createVocabState();
    for (let rank = 1; rank <= 8; rank++) state = introduce(state, rank, today);
    for (let rank = 1; rank <= 8; rank++)
      state = answer(state, rank, true, today);
    expect(buildSession(state, today, 10).fresh).toEqual([]);
    expect(buildSession(state, today, 20).fresh).toHaveLength(4);
  });

  it("varies the exercise for later stages", () => {
    expect(exerciseFor(10, 1)).toBe("sight");
    expect(exerciseFor(10, 2)).toBe("sound");
    expect(exerciseFor(10, 3)).toBe("cloze");
    expect(exerciseFor(10, 4)).toBe("recall");
    expect(new Set([5, 6, 7].map((stage) => exerciseFor(10, stage))).size).toBe(
      3,
    );
  });

  it("offers distractors that never repeat the answer's gloss", () => {
    for (const rank of [1, 37, 500, 1500, 2809]) {
      const keyOf = (item: number) => data[item - 1][2];
      const picks = distractors(rank, 42, keyOf);
      expect(picks).toHaveLength(3);
      expect(new Set([rank, ...picks]).size).toBe(4);
      expect(new Set([keyOf(rank), ...picks.map(keyOf)]).size).toBe(4);
      expect(distractors(rank, 42, keyOf)).toEqual(picks);
    }
  });

  it("counts band progress and caps the word book", () => {
    let state = createVocabState();
    state = {
      ...state,
      cards: {
        1: { s: 5, d: today, l: 0 },
        2: { s: 2, d: today, l: 0 },
        400: { s: 7, d: today, l: 0 },
      },
    };
    const stats = bandStats(state);
    expect(stats[0]).toMatchObject({ learning: 1, solid: 1, total: 300 });
    expect(stats[1]).toMatchObject({ learning: 0, solid: 1, total: 700 });
    for (let rank = 1; rank <= MAX_BOOK + 5; rank++)
      state = toggleBook(state, rank);
    expect(state.book).toHaveLength(MAX_BOOK);
    expect(toggleBook(state, 1).book).not.toContain(1);
  });
});

describe("level test", () => {
  it("draws distinct words from every band for each part", () => {
    const sample = samplePlacement(7);
    expect(sample.sound).toHaveLength(PLACEMENT_PER_BAND * 4);
    expect(new Set([...sample.sound, ...sample.sight]).size).toBe(
      PLACEMENT_PER_BAND * 8,
    );
    expect(samplePlacement(8)).not.toEqual(sample);
  });

  it("estimates separately by ear and by eye and discounts guessing", () => {
    const sample = samplePlacement(3);
    const all = (value: boolean | null) => sample.sound.map(() => value);
    const base = {
      sample,
      listening: [true, true, null, false],
      sentences: [true, false],
      at: "2026-12-01T00:00:00.000Z",
    };
    const strong = scorePlacement({
      ...base,
      sound: all(null),
      sight: all(true),
    });
    expect(strong.heard).toBe(0);
    expect(strong.seen).toBe(2800);
    expect(strong.startRank).toBe(2001);
    expect(strong.listening).toEqual({ answered: 4, correct: 2 });
    const guessing = scorePlacement({
      ...base,
      sound: all(false),
      sight: all(false),
    });
    expect(guessing.seen).toBe(0);
    expect(guessing.startRank).toBe(1);
    // Knows the first band only.
    const first = scorePlacement({
      ...base,
      sound: all(null),
      sight: sample.sight.map((rank) => (rank <= 300 ? true : null)),
    });
    expect(first.seen).toBe(300);
    expect(first.startRank).toBe(301);
  });

  it("has sentence items whose tokens rebuild the answer", () => {
    for (const item of placementSentences)
      expect(sentenceTokens(item.answer).length).toBeGreaterThanOrEqual(4);
    for (const item of placementListening)
      expect(item.options[item.answer]).toBeTruthy();
  });
});

describe("saved state", () => {
  it("round-trips through the parser and the shared progress validator", () => {
    let state = introduce(createVocabState(), 3, today);
    state = answer(state, 3, true, today);
    state = toggleBook(state, 3);
    state = recordPlacement(
      state,
      scorePlacement({
        sample: samplePlacement(1),
        sound: [],
        sight: [],
        listening: [],
        sentences: [],
        at: "2026-12-01T00:00:00.000Z",
      }),
    );
    expect(parseVocabState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    const progress = { ...createInitialProgress(), vocab: state };
    expect(
      parseProgressData(JSON.parse(JSON.stringify(progress))).vocab,
    ).toEqual(state);
    expect("vocab" in parseProgressData(createInitialProgress())).toBe(false);
  });

  it("rejects out-of-range ranks, stages and impossible logs", () => {
    const good = introduce(createVocabState(), 3, today);
    const broken = (change: (value: Record<string, unknown>) => void) => {
      const copy = JSON.parse(JSON.stringify(good));
      change(copy);
      return () => parseVocabState(copy);
    };
    expect(
      broken(
        (v) =>
          ((v.cards as Record<string, unknown>)["9999"] = {
            s: 1,
            d: today,
            l: 0,
          }),
      ),
    ).toThrow();
    expect(
      broken((v) => ((v.cards as Record<string, { s: number }>)["3"].s = 8)),
    ).toThrow();
    expect(
      broken(
        (v) =>
          ((v.log as Record<string, unknown>)[today] = { n: 1, r: 1, c: 2 }),
      ),
    ).toThrow();
    expect(broken((v) => (v.book = [3, 3]))).toThrow();
    expect(broken((v) => (v.list = "other"))).toThrow();
  });
});
