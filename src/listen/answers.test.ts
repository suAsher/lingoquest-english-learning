// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkFrame, compareToReference, keywordCoverage } from "./answers";
import { checkId, episodeId } from "./catalog";
import {
  MAX_CHECK_ATTEMPTS,
  applyListenEvent,
  parseListenState,
  recordCheck,
  removeWordReviews,
} from "./state";
import type { ListenExtras, ListenStory } from "./types";

describe("listening questions", () => {
  it("cannot be answered by picking the longest option", () => {
    const stories = import.meta.glob<ListenStory>("./data/*.json", {
      eager: true,
      import: "default",
    });
    const extras = import.meta.glob<ListenExtras>("./extras/*.json", {
      eager: true,
      import: "default",
    });
    const questions = [
      ...Object.values(stories).flatMap((story) => story.episodes),
      ...Object.values(extras).flatMap((extra) => extra.checks),
    ].flatMap((part) => part.questions);
    expect(questions).toHaveLength(312);
    for (const key of ["options", "optionsEn"] as const) {
      const longest = questions.filter((question) => {
        const lengths = (question[key] ?? []).map((option) => option.length);
        const [answer] = lengths.splice(question.answer, 1);
        return answer > Math.max(...lengths);
      });
      // Three options, so chance is one in three.
      expect(longest.length / questions.length, key).toBeLessThan(0.4);
    }
  });
});

describe("compareToReference", () => {
  it("expands contractions but keeps negation, roles, word order and amounts", () => {
    expect(
      compareToReference("I'm a little cold.", "I am a little cold.").verdict,
    ).toBe("match");
    expect(
      compareToReference("They won't come.", "They will not come.").verdict,
    ).toBe("match");
    expect(
      compareToReference("I'm happy to help you.", "I'm not happy to help you.")
        .verdict,
    ).toBe("differs");
    expect(
      compareToReference(
        "Let me show you the way.",
        "Let me not show you the way.",
      ).verdict,
    ).toBe("differs");
    expect(compareToReference("You can come.", "You can't come.").verdict).toBe(
      "differs",
    );
    expect(compareToReference("You help me.", "Me help you.").verdict).not.toBe(
      "match",
    );
    expect(
      compareToReference("I need tickets.", "I need five tickets.").verdict,
    ).not.toBe("match");
    expect(compareToReference("", "").verdict).not.toBe("match");
  });

  it("checks the ordered frame with a completion and consistent polarity", () => {
    const answer = (text: string) =>
      checkFrame(["i'm", "happy", "to"], "I'm happy to help.", text);
    expect(answer("I am happy to show you around.").matched).toBe(true);
    expect(answer("I'm not happy to help.").negated).toBe(true);
    expect(answer("Happy I am to help.").matched).toBe(false);
    expect(answer("I'm happy to").matched).toBe(false);
  });

  it("matches regardless of case, punctuation and curly apostrophes", () => {
    expect(
      compareToReference("Let me show you the way.", "let me show you the way")
        .verdict,
    ).toBe("match");
    expect(
      compareToReference("I’m a little tired.", "I'm a little tired").verdict,
    ).toBe("match");
  });

  it("reports which reference words are missing", () => {
    const result = compareToReference(
      "Could you open the window, please?",
      "can you open the window",
    );
    expect(result.verdict).toBe("close");
    expect(result.missing).toEqual(["could", "please"]);
    expect(result.extra).toEqual(["can"]);
  });

  it("does not call a different sentence close", () => {
    expect(
      compareToReference("Let me show you the way.", "I like tea").verdict,
    ).toBe("differs");
    expect(compareToReference("Let me help.", "").verdict).toBe("differs");
  });
});

describe("keywordCoverage", () => {
  it("counts keywords and accepts inflected forms when a lemma check is given", () => {
    expect(keywordCoverage(["nervous", "first"], "She was nervous.")).toEqual({
      hit: ["nervous"],
      missed: ["first"],
    });
    const same = (a: string, b: string) =>
      a === b || (a === "went" && b === "go");
    expect(keywordCoverage(["go"], "They went home", same).hit).toEqual(["go"]);
  });
});

describe("drill and check records", () => {
  const id = episodeId("work", 1);
  const check = checkId("work", 4);

  it("removes a word reminder across episodes without granting credit or disturbing other tasks", () => {
    const retry = {
      type: "review",
      kind: "word",
      index: 2078,
      label: "nervous",
      due: "2026-12-01",
    } as const;
    let state = applyListenEvent(undefined, { ...retry, id });
    state = applyListenEvent(state, { ...retry, id: "trip-1" });
    state = applyListenEvent(state, {
      ...retry,
      id,
      kind: "blind",
      index: 0,
      label: "question",
    });
    const updated = removeWordReviews(state, 2078)!;
    expect(updated.episodes[id].reviews?.map((item) => item.kind)).toEqual([
      "blind",
    ]);
    expect(updated.episodes["trip-1"].reviews).toBeUndefined();
    expect(updated.episodes[id].lastAt).toBe(state.episodes[id].lastAt);
    expect(updated.episodes[id].reviewDays).toBeUndefined();
    expect(state.episodes[id].reviews).toHaveLength(2);
    expect(removeWordReviews(updated, 2078)).toBe(updated);
  });

  it("stores pattern and speaking results and reads pre-0.21 records", () => {
    let state = applyListenEvent(undefined, { type: "open", id });
    state = applyListenEvent(state, {
      type: "pattern",
      id,
      items: 9,
      firstTry: 6,
    });
    state = applyListenEvent(state, {
      type: "speak",
      id,
      answers: 3,
      keywordHits: 9,
      keywordTotal: 12,
      selfOk: 2,
    });
    expect(parseListenState(JSON.parse(JSON.stringify(state)))).toEqual(state);

    const old = JSON.parse(JSON.stringify(state));
    delete old.episodes[id].pattern;
    delete old.episodes[id].speak;
    old.episodes[id].step = "shadow";
    const parsed = parseListenState(old).episodes[id];
    expect(parsed).toMatchObject({ step: "speak", pattern: null, speak: null });
  });

  it("keeps the first check attempts and stops after the limit", () => {
    let state = recordCheck(undefined, check, {
      plays: 2,
      correct: 3,
      total: 4,
    });
    for (let i = 0; i < MAX_CHECK_ATTEMPTS + 2; i++)
      state = recordCheck(state, check, { plays: 1, correct: 4, total: 4 });
    expect(state.checks![check]).toHaveLength(MAX_CHECK_ATTEMPTS);
    expect(state.checks![check][0]).toMatchObject({ correct: 3, total: 4 });
    expect(parseListenState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(
      recordCheck(undefined, "work-c9", { plays: 1, correct: 1, total: 4 })
        .checks,
    ).toBeUndefined();
  });

  it("rejects impossible speaking and check records", () => {
    const state = applyListenEvent(undefined, { type: "open", id });
    const bad = JSON.parse(JSON.stringify(state));
    bad.episodes[id].speak = {
      answers: 1,
      keywordHits: 5,
      keywordTotal: 2,
      selfOk: 0,
    };
    expect(() => parseListenState(bad)).toThrow();
    const worse = JSON.parse(JSON.stringify(state));
    worse.checks = {
      [check]: [
        { at: "2026-12-01T00:00:00.000Z", plays: 1, correct: 5, total: 4 },
      ],
    };
    expect(() => parseListenState(worse)).toThrow();
  });
});
