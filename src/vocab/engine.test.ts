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
  needsContext,
  sameSense,
  dueRanks,
  exerciseFor,
  introduce,
  markKnown,
  moreWords,
  sessionQueue,
  startFrom,
  swapKnown,
  nextNewRanks,
  reviewPreview,
  isSavedAs,
  removeFromBook,
  savedCount,
  savedMeanings,
  saveToBook,
  toggleBook,
  vocabBands,
} from "./engine";
import {
  PLACEMENT_PER_BAND,
  loadDraftAnswers,
  placementLabel,
  placementListening,
  placementSentences,
  readingOnly,
  switchToText,
  samplePlacement,
  scorePlacement,
  sentenceTokens,
  type PlacementDraft,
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
    expect(nextNewRanks({ ...createVocabState(), startRank: 2808 }, 3)).toEqual(
      [2808, 2809, 2810],
    );
    const state = { ...createVocabState(), startRank: 3764 };
    expect(nextNewRanks(state, 4)).toEqual([3764, 3765, 3766, 1]);
    expect(nextNewRanks(introduce(state, 3764, today), 3)).toEqual([
      3765, 3766, 1,
    ]);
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

  it("never passes the stable stage and keeps checking it every 120 days", () => {
    let state = createVocabState();
    state = { ...state, cards: { 9: { s: STABLE_STAGE, d: today, l: 0 } } };
    state = answer(state, 9, true, today);
    expect(state.cards[9]).toEqual({
      s: STABLE_STAGE,
      d: addDays(today, 120),
      l: 0,
    });
  });

  it("confirms 'already known' with one later check instead of trusting it", () => {
    const state = markKnown(createVocabState(), 12, today);
    expect(state.cards[12]).toEqual({
      s: 6,
      d: addDays(today, 14),
      l: 0,
      pending: true,
    });
    expect(dueRanks(state, today)).toEqual([]);
    expect(dueRanks(state, addDays(today, 14))).toEqual([12]);
    expect(state.log[today]).toEqual({ n: 0, k: 1, r: 0, c: 0 });
    expect(parseVocabState(state)).toEqual(state);
    expect(bandStats(state)[0]).toMatchObject({
      learning: 0,
      solid: 0,
      pending: 1,
    });
    const verified = answer(state, 12, true, addDays(today, 14));
    expect(bandStats(verified)[0]).toMatchObject({
      learning: 0,
      solid: 1,
      pending: 0,
    });
    const missed = answer(state, 12, false, addDays(today, 14));
    expect(missed.cards[12]).toEqual({ s: 1, d: addDays(today, 15), l: 1 });
    expect(bandStats(missed)[0]).toMatchObject({
      learning: 1,
      solid: 0,
      pending: 0,
    });
  });

  it("leaves the day's new words to real learning when a word is self-reported", () => {
    let state = markKnown(createVocabState(), 1, today);
    for (let rank = 2; rank <= 5; rank++) {
      state = answer(introduce(state, rank, today), rank, rank !== 2, today);
    }
    expect(buildSession(state, today, 5).fresh).toEqual([6]);
    expect(buildSession(state, today, 10).fresh).toEqual([6, 7, 8, 9, 10, 11]);
    expect(state.log[today]).toEqual({ n: 4, k: 1, r: 4, c: 3 });
    expect(reviewPreview(state, today)).toBe(
      "明天复习 4 个词。12 月 15 日抽查 1 个自己说会的词。",
    );
    // Later checks are counted too, so the line adds up to the number waiting.
    expect(
      reviewPreview(markKnown(state, 7, addDays(today, 2)), today),
    ).toContain("12 月 15 日抽查 1 个自己说会的词，其余 1 个在之后。");
    expect(reviewPreview(state, addDays(today, 1))).toContain(
      "今天还有 4 个词待复习。",
    );
    const parsed = parseProgressData(
      JSON.parse(JSON.stringify({ ...createInitialProgress(), vocab: state })),
    );
    expect(parsed.vocab).toEqual(state);
    expect(() =>
      parseVocabState({
        ...state,
        cards: { 1: { ...state.cards[1], pending: "yes" } },
      }),
    ).toThrow();
    expect(() =>
      parseVocabState({
        ...state,
        log: { [today]: { ...state.log[today], k: -1 } },
      }),
    ).toThrow();
  });

  it("puts due reviews first and serves fewer new words on a heavy day", () => {
    let state = createVocabState();
    for (let rank = 1; rank <= 30; rank++)
      state = {
        ...state,
        cards: { ...state.cards, [rank]: { s: 2, d: today, l: 0 } },
      };
    const short = buildSession(state, today, 5);
    expect(short.reviews).toHaveLength(20);
    expect(short.fresh).toEqual([31, 32]);
    expect(short.remainingDue).toBe(10);
    const long = buildSession(state, today, 20);
    expect(long.reviews).toHaveLength(30);
    expect(long.fresh).toHaveLength(20);
    expect(long.fresh[0]).toBe(31);
  });

  it("pauses new words only for a backlog of more than two rounds", () => {
    const backlog = (count: number) => {
      const state = createVocabState();
      for (let rank = 1; rank <= count; rank++)
        state.cards[rank] = { s: 2, d: today, l: 0 };
      return buildSession(state, today, 10).fresh.length;
    };
    expect([37, 38, 100, 101].map(backlog)).toEqual([10, 4, 4, 0]);
  });

  it("does not reopen a heavy day once its reviews and new words are finished", () => {
    let state = createVocabState();
    for (let rank = 1; rank <= 45; rank++)
      state.cards[rank] = { s: 2, d: today, l: 0 };
    let introduced = 0;
    for (let round = 0; round < 2; round++) {
      const session = buildSession(state, today, 10);
      for (const { rank } of session.reviews)
        state = answer(state, rank, rank % 5 > 0, today);
      for (const rank of session.fresh)
        state = answer(introduce(state, rank, today), rank, true, today);
      introduced += session.fresh.length;
    }
    expect(introduced).toBe(4);
    const after = buildSession(state, today, 10);
    expect([after.reviews, after.fresh]).toEqual([[], []]);
  });

  it("keeps some new words coming on every day of a steady eight months", () => {
    let state = createVocabState();
    let day = today;
    let dry = 0;
    for (let n = 0; n < 240; n++) {
      const session = buildSession(state, day, 10);
      dry += Number(!session.fresh.length);
      session.reviews.forEach(({ rank }, i) => {
        state = answer(state, rank, (i + n) % 10 > 0, day);
      });
      for (const rank of session.fresh)
        state = answer(introduce(state, rank, day), rank, true, day);
      day = addDays(day, 1);
    }
    expect(dry).toBe(0);
  });

  it("checks a starred word tomorrow without marking it learned or offering it twice", () => {
    const tomorrow = addDays(today, 1);
    const state = toggleBook(createVocabState(), 1, today);
    expect(parseVocabState(state)).toEqual(state);
    expect(state.log).toEqual({});
    expect(state.cards).toEqual({});
    expect(reviewPreview(state, today)).toBe(
      "明天复习 1 个词（含 1 个生词本收藏）。",
    );
    const plan = buildSession(state, tomorrow, 5);
    expect(plan.reviews).toEqual([{ rank: 1, kind: "sight", fromBook: true }]);
    expect(plan.fresh).toEqual([2, 3, 4, 5, 6]);
    const reviewed = answer(state, 1, true, tomorrow);
    expect(reviewed.bookDue).toBeUndefined();
    expect(reviewed.book).toEqual([1]);
    expect(reviewed.log[tomorrow]).toEqual({ n: 0, r: 1, c: 1 });
    expect(answer(reviewed, 1, false, tomorrow)).toBe(reviewed);
    expect(toggleBook(state, 1, today)).toEqual(createVocabState());
    expect(() => parseVocabState({ ...state, book: [] })).toThrow();
    expect(() =>
      parseVocabState({ ...state, bookDue: { 1: "invalid" } }),
    ).toThrow();
  });

  it("merges overlapping reviews and keeps early practice separate from verification", () => {
    const tomorrow = addDays(today, 1);
    let state = toggleBook(markKnown(createVocabState(), 1, today), 1, today);
    state = toggleBook(
      answer(introduce(state, 2, today), 2, true, today),
      2,
      today,
    );
    expect(dueRanks(state, tomorrow)).toEqual([1, 2]);
    expect(reviewPreview(state, today)).toBe(
      "明天复习 2 个词（含 2 个生词本收藏）。12 月 15 日抽查 1 个自己说会的词。",
    );
    state = answer(state, 1, true, tomorrow);
    expect(state.cards[1]).toMatchObject({
      pending: true,
      d: addDays(today, 14),
    });
    state = answer(state, 2, true, tomorrow);
    expect(state.cards[2].s).toBe(2);
    expect(dueRanks(state, tomorrow)).toEqual([]);
    expect(state.bookDue).toBeUndefined();
  });

  it("prioritises misses then stars before taking a daily batch, without jumping earlier dates", () => {
    const tomorrow = addDays(today, 1);
    let state = createVocabState();
    for (let rank = 1; rank <= 25; rank++) {
      state = answer(introduce(state, rank, today), rank, rank !== 24, today);
    }
    state = toggleBook(toggleBook(state, 24, today), 25, today);
    state.cards[23] = { s: 2, l: 2, d: tomorrow };
    state.cards[26] = { s: 1, l: 0, d: today };
    const plan = buildSession(state, tomorrow, 5);
    expect(plan.reviews.slice(0, 4).map((item) => item.rank)).toEqual([
      26, 24, 25, 1,
    ]);
    expect(plan.priority).toEqual({ missed: 1, saved: 2, total: 2 });
    expect(plan.reviews[1]).toMatchObject({ missed: true, fromBook: true });
    expect(plan.remainingDue).toBe(6);
  });

  it("stops offering new words once today's quota is used", () => {
    let state = createVocabState();
    for (let rank = 1; rank <= 10; rank++)
      state = answer(introduce(state, rank, today), rank, true, today);
    expect(buildSession(state, today, 10).fresh).toEqual([]);
    expect(buildSession(state, today, 20).fresh).toHaveLength(10);
    // Another helping is there for whoever wants it.
    const more = moreWords(state, 10);
    expect(more.fresh).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(more.reviews).toEqual([]);
  });

  it("gives a known word's place to the next unseen word, up to a daily limit", () => {
    let state = createVocabState();
    let queue = sessionQueue(buildSession(state, today, 5));
    for (const rank of [1, 6, 7]) {
      expect(queue[0].rank).toBe(rank);
      state = markKnown(state, rank, today);
      queue = swapKnown(queue, 0, state, today);
      expect(queue).toHaveLength(10);
    }
    expect(queue.filter((item) => item.rank === 8)).toEqual([
      { rank: 8, kind: "intro" },
      { rank: 8, kind: "sight", fresh: true },
    ]);
    for (let rank = 8; rank < 105; rank++)
      state = markKnown(state, rank, today);
    expect(state.log[today].k).toBe(100);
    expect(swapKnown(queue, 0, state, today)).toHaveLength(8);
    expect(buildSession(state, today, 30).fresh).toEqual([]);
  });

  it("starts new words later without touching the ones already begun", () => {
    const state = introduce(createVocabState(), 1, today);
    const later = startFrom(state, 1001);
    expect(buildSession(later, today, 5).fresh).toEqual([
      1001, 1002, 1003, 1004,
    ]);
    expect(later.cards).toBe(state.cards);
    expect(startFrom(state, 0)).toBe(state);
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

  it("never offers a second gloss that also fits, for any word", () => {
    const gloss = (item: number) => data[item - 1][2] as string;
    expect(sameSense("在…里；在…期间", "在（地点/时间）")).toBe(true);
    expect(sameSense("在…里；在…期间", "一；一个")).toBe(false);
    expect(sameSense("大的", "小的")).toBe(false);
    for (let rank = 1; rank <= data.length; rank++) {
      const picks = distractors(rank, 42, gloss, gloss);
      if (
        picks.length !== 3 ||
        picks.some((p) => sameSense(gloss(rank), gloss(p)))
      )
        throw new Error(
          `${data[rank - 1][0]}: ${picks.map(gloss).join(" / ")}`,
        );
    }
    expect(needsContext("in")).toBe(true);
    expect(needsContext("nervous")).toBe(false);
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
  it("infers the next question from valid answers, ignoring stale cursor values", () => {
    const saved = {
      seed: 14,
      sound: [false, null, true],
      sight: [],
      listening: [],
      sentences: [],
    };
    expect(
      loadDraftAnswers({ ...saved, phase: "result", index: 91 }),
    ).toMatchObject({ phase: "sound", index: 3 });
    expect(loadDraftAnswers({ ...saved, sight: [true] })).toBeNull();
    expect(loadDraftAnswers({ ...saved, sound: [12] })).toBeNull();
    expect(loadDraftAnswers({ ...saved, built: [0] })).toBeNull();
    expect(
      loadDraftAnswers({ ...saved, sound: Array(25).fill(false) }),
    ).toBeNull();
  });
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

describe("the level test without sound", () => {
  const start = { seed: 7, sound: [], sight: [], listening: [], sentences: [] };
  const answered = (draft: PlacementDraft, name: "sight" | "sentences") => ({
    ...draft,
    [name]: Array(name === "sight" ? 24 : 6).fill(true),
  });
  it("asks for words and sentences first and gives a reading result", () => {
    let draft = loadDraftAnswers({ ...start, order: "text" })!;
    expect(draft.phase).toBe("sight");
    draft = loadDraftAnswers(answered(draft, "sight"))!;
    expect([draft.phase, draft.index]).toEqual(["sentences", 0]);
    draft = loadDraftAnswers(answered(draft, "sentences"))!;
    expect(draft.phase).toBe("result");
    expect(readingOnly(draft)).toBe(true);
    expect(placementLabel(draft)).toBe("查看文字部分的结果");
    const result = scorePlacement({
      ...draft,
      sample: samplePlacement(draft.seed),
      at: "2026-12-26T00:00:00.000Z",
    });
    // Untested listening is recorded as no answers, never as wrong ones.
    expect(result.listening).toEqual({ answered: 0, correct: 0 });
    expect(result.seen).toBeGreaterThan(2000);
  });
  it("adds the listening half later and then matches a full test", () => {
    const reading = loadDraftAnswers({
      ...start,
      order: "text",
      audio: true,
      sight: Array(24).fill(true),
      sentences: Array(6).fill(true),
    })!;
    expect([reading.phase, reading.index]).toEqual(["sound", 0]);
    expect(placementLabel(reading)).toBe("补测听力 · 28 题");
    const full = loadDraftAnswers({
      ...reading,
      sound: Array(24).fill(null),
      listening: Array(4).fill(false),
    })!;
    expect(full.phase).toBe("result");
    expect(readingOnly(full)).toBe(false);
    expect(placementLabel(full)).toBe("查看定级结果");
  });
  it("rejects answers out of order in either mode", () => {
    expect(loadDraftAnswers({ ...start, sight: [true] })).toBeNull();
    expect(
      loadDraftAnswers({ ...start, order: "text", sentences: [true] }),
    ).toBeNull();
    expect(
      loadDraftAnswers({ ...start, order: "text", listening: [true] }),
    ).toBeNull();
  });
  it("lets a test already under way put listening off and keeps its answers", () => {
    const old = loadDraftAnswers({ ...start, sound: [true, false] })!;
    expect(placementLabel(old)).toBe("继续定级 · 2/58");
    const text = switchToText(old)!;
    expect([text.phase, text.index]).toEqual(["sight", 0]);
    expect(placementLabel(text)).toBe("继续定级 · 0/30");
    const read = loadDraftAnswers(
      answered(loadDraftAnswers(answered(text, "sight"))!, "sentences"),
    )!;
    expect([read.phase, read.sound]).toEqual(["result", [true, false]]);
    expect(placementLabel(read)).toBe("查看文字部分的结果");
    const later = loadDraftAnswers({ ...read, audio: true })!;
    expect([later.phase, later.index]).toEqual(["sound", 2]);
    expect(placementLabel(later)).toBe("补测听力 · 26 题");
    // Half-way through the four passages, only the sentences are left to read.
    const passages = switchToText(
      loadDraftAnswers({
        ...start,
        sound: Array(24).fill(true),
        sight: Array(24).fill(true),
        listening: [true],
      })!,
    )!;
    expect([passages.phase, passages.listening]).toEqual(["sentences", [true]]);
    expect(switchToText(passages)).toBeNull();
  });
});

describe("words saved with the phrase they belong to", () => {
  const holdUp = { term: "hold up", zh: "拖延，耽误" };
  it("keeps one entry whose meaning is the phrase", () => {
    let state = saveToBook(createVocabState(), 24, holdUp);
    expect(state.book).toEqual([24]);
    expect(isSavedAs(state, 24, holdUp)).toBe(true);
    expect(isSavedAs(state, 24)).toBe(false);
    expect(saveToBook(state, 24, holdUp)).toBe(state);
    expect(parseVocabState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    state = toggleBook(state, 24);
    expect(state).toEqual(createVocabState());
  });
  it("reads records without phrases and rejects damaged ones", () => {
    const plain = toggleBook(createVocabState(), 24);
    expect(parseVocabState(plain)).toEqual(plain);
    expect(isSavedAs(plain, 24)).toBe(true);
    for (const bookAs of [
      { 25: holdUp },
      { 24: { term: "", zh: "x" } },
      { 24: { term: "x".repeat(81), zh: "x" } },
    ])
      expect(() => parseVocabState({ ...plain, bookAs })).toThrow();
  });
});

describe("several meanings of one word", () => {
  const holdUp = { term: "hold up", zh: "拖延，耽误" };
  const holdOn = { term: "hold on", zh: "等一下" };
  it("keeps the word and its phrases as separate entries", () => {
    let state = saveToBook(createVocabState(), 24, holdUp);
    state = saveToBook(state, 24, null, "2026-12-26");
    state = saveToBook(state, 24, holdOn);
    expect(state.book).toEqual([24]);
    expect(savedMeanings(state, 24)).toEqual([holdUp, null, holdOn]);
    expect(savedCount(state)).toBe(3);
    expect(state.bookDue).toEqual({ 24: "2026-12-27" });
    expect(parseVocabState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    // Removing one leaves the others, and the next one becomes the first.
    state = removeFromBook(state, 24, holdUp);
    expect(savedMeanings(state, 24)).toEqual([null, holdOn]);
    expect(state.bookAs).toBeUndefined();
    state = removeFromBook(state, 24);
    expect(savedMeanings(state, 24)).toEqual([holdOn]);
    expect(state.bookDue).toBeUndefined();
    expect(removeFromBook(state, 24, holdOn)).toEqual(createVocabState());
  });
  it("can be read by 0.30, which keeps the first meaning", () => {
    const state = saveToBook(saveToBook(createVocabState(), 24, holdUp), 24);
    const { bookMore, ...old } = state;
    expect(bookMore).toEqual({ 24: [null] });
    expect(parseVocabState(old).bookAs).toEqual({ 24: holdUp });
  });
  it("rejects damaged extra meanings", () => {
    const state = saveToBook(createVocabState(), 24, holdUp);
    for (const bookMore of [{ 25: [null] }, { 24: [] }, { 24: [holdUp] }])
      expect(() => parseVocabState({ ...state, bookMore })).toThrow();
  });
});
