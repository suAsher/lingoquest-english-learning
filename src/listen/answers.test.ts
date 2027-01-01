// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  checkFrame,
  checkPattern,
  compareToReference,
  contradiction,
  keywordCoverage,
  needsFix,
} from "./answers";
import { listenCatalog } from "./catalog";
import { loadStory } from "./stories";
import { checkId, episodeId } from "./catalog";
import {
  MAX_CHECK_ATTEMPTS,
  applyListenEvent,
  parseListenState,
  recordCheck,
  removeWordReviews,
} from "./state";
import type { ListenExtras, ListenStory } from "./types";

describe("pattern exercises", () => {
  it("ask for the pattern that was just shown", () => {
    const stories = import.meta.glob<ListenStory>("./data/*.json", {
      eager: true,
      import: "default",
    });
    const words = (text: string) => text.toLowerCase().match(/[a-z']+/g) ?? [];
    // Everything up to the first gap, when that is long enough to be a structure.
    const heads = Object.values(stories).flatMap((story) =>
      story.episodes.flatMap((episode) =>
        episode.patterns.flatMap(({ en, examples }) => {
          const head = words(en.split(/…|\.{3}|\+|\(|\//)[0]);
          return head.length >= 4 && /…|\.{3}/.test(en)
            ? [{ id: `${story.id}-${episode.n}: ${en}`, head, examples }]
            : [];
        }),
      ),
    );
    expect(heads.length).toBeGreaterThan(40);
    const off = heads.filter(({ head, examples }) => {
      const given = new Set(words(examples[1].en));
      return head.filter((word) => given.has(word)).length / head.length < 0.4;
    });
    expect(off.map(({ id }) => id)).toEqual([]);
  });
});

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
    expect(questions).toHaveLength(340);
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

describe("checkPattern", () => {
  // Sentences from the 2026-12-25 experience report.
  const frame = ["i", "was", "wondering", "if"];
  const call = "I was wondering if you could join the call on Thursday.";
  const translate = (text: string) =>
    checkPattern("translate", frame, call, text);

  it("does not call the same day a missing word", () => {
    const check = translate(
      "I was wondering if you could join us for Thursday’s conference call.",
    );
    expect(check.outcome).toBe("self");
    expect(check.message).not.toMatch(/thursday/i);
  });
  it("names a different or missing day, and a changed negation", () => {
    const tuesday = translate(
      "I was wondering if you could join the call on Tuesday.",
    );
    expect(tuesday.outcome).toBe("wrong");
    expect(tuesday.message).toMatch(/Thursday.*Tuesday/);
    expect(
      translate("I was wondering if you could join the call.").message,
    ).toBe("还没说出 Thursday。");
    expect(
      translate("I was wondering if you could not join the call on Thursday.")
        .outcome,
    ).toBe("wrong");
  });
  it("asks for the rest of a half sentence instead of accepting it", () => {
    const sample =
      "I was wondering if you could run tomorrow's meeting for me.";
    for (const text of [
      "I was wondering if",
      "I was wondering if you could",
      "I was wondering if you could run the",
    ])
      expect(checkPattern("situation", frame, sample, text).outcome).toBe(
        "incomplete",
      );
    expect(
      checkPattern(
        "situation",
        frame,
        sample,
        "I was wondering if you could chair the meeting for me.",
      ).outcome,
    ).toBe("self");
    expect(
      checkPattern("situation", frame, sample, "Can you run it?").outcome,
    ).toBe("wrong");
  });
  it("accepts every published reference and never calls one unfinished", async () => {
    let checked = 0;
    for (const item of listenCatalog) {
      const story = await loadStory(item.id);
      for (const episode of story.episodes)
        episode.patterns.forEach((pattern, i) => {
          const drill = story.extras!.episodes.find((e) => e.n === episode.n)!
            .patterns[i];
          for (const [kind, text] of [
            ["translate", pattern.examples[1].en],
            ["situation", drill.situations[0].sample],
            ["situation", drill.situations[1].sample],
          ] as const) {
            checked += 1;
            expect(checkPattern(kind, drill.frame, text, text).outcome).toBe(
              "match",
            );
            const own = checkPattern(kind, drill.frame, `Well ${text}`, text);
            expect([text, own.outcome]).toEqual([text, "self"]);
          }
        });
    }
    expect(checked).toBe(1080);
  });
  it("asks who acts when the learner hands the action to somebody else", () => {
    const tom = translate(
      "I was wondering if you could ask Tom to join the call on Thursday.",
    );
    expect(tom.outcome).toBe("self");
    expect(tom.message).toContain("让 Tom 去做");
    expect(
      translate(
        "I was wondering if you and Ana could join the call on Thursday.",
      ).message,
    ).toContain("多了 Ana");
    expect(
      translate("I was wondering if you could cancel the call on Thursday.")
        .message,
    ).toContain("join");
    const plain = translate(
      "I was wondering if you could join us for Thursday’s conference call.",
    );
    expect(plain.message).not.toMatch(/多了|让/);
  });
  it("compares how many more are asked for, not the words for it", () => {
    const view = ["from", "my", "point", "of", "view"];
    const one = "From my point of view, we need one more tester.";
    const check = (text: string) =>
      checkPattern("translate", view, one, `From my point of view, ${text}`);
    expect(check("we need three more testers.")).toEqual({
      outcome: "wrong",
      message: "数量变了。参考是再要 1 个，你写的是再要 3 个。",
      cause: "number",
    });
    for (const same of [
      "we need another tester.",
      "we need an extra tester.",
      "we need 1 more tester.",
    ])
      expect(check(same).message, same).not.toMatch(/one|more|数量/);
    expect(check("we no longer need another tester.").outcome).toBe("wrong");
    const weeks = "To sum up, we need two more weeks.";
    expect(
      checkPattern(
        "translate",
        ["to", "sum", "up"],
        weeks,
        "To sum up, we need another 2 weeks.",
      ).message,
    ).not.toMatch(/two|数量|核对/);
  });
});

describe("a sentence that says the opposite", () => {
  const frame = ["I'm", "a little"];
  const check = (text: string, reference = "I'm a little cold.") =>
    checkPattern("translate", frame, reference, text);
  it("asks for a change before it is called right", () => {
    const result = check("I'm a little hot.");
    expect(result.outcome).toBe("wrong");
    expect(needsFix(result)).toBe(true);
    expect(result.message).toContain("cold");
    expect(result.message).toContain("hot");
  });
  it("notices another person and another thing", () => {
    const happy = (text: string) =>
      checkPattern(
        "translate",
        ["I'm", "happy to"],
        "I'm happy to help you.",
        text,
      );
    expect(needsFix(happy("I'm happy to help him."))).toBe(true);
    expect(happy("I'm happy to help him.").message).toMatch(/you.*him/);
    expect(needsFix(happy("I'm happy to help you out."))).toBe(false);
    const phone = (text: string) =>
      checkPattern(
        "translate",
        ["How do I"],
        "How do I use the phone here?",
        text,
      );
    expect(phone("How do I use the printer here?").message).toMatch(
      /phone.*printer/,
    );
    expect(needsFix(phone("How do I use the telephone here?"))).toBe(false);
    expect(needsFix(phone("How do I make a call with this phone?"))).toBe(
      false,
    );
  });
  it("never calls a published sentence a contradiction of itself, nor its two situations", () => {
    expect(
      contradiction("She sits next to the window.", "She sits by the window."),
    ).toBeNull();
    expect(
      contradiction(
        "She sits next to the window.",
        "She does not sit next to the window.",
      )?.message,
    ).toContain("相反");
  });
  it("leaves other wordings, synonyms and both words together alone", () => {
    for (const text of ["I'm a little chilly.", "I'm a little cool."])
      expect(needsFix(check(text)), text).toBe(false);
    expect(
      needsFix(check("I'm a little cold, not hot.", "I'm a little cold.")),
    ).toBe(false); // what is ruled out besides does not change the claim
    expect(
      needsFix(
        checkPattern(
          "translate",
          ["I'm"],
          "I'm tired after work.",
          "I'm tired because of work.",
        ),
      ),
    ).toBe(false);
  });
});
