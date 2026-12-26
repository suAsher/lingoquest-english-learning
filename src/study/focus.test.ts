import { describe, expect, it } from "vitest";
import { focusItems } from "../../scripts/build-focus-items.mjs";
import { createInitialProgress } from "../learning/engine";
import { applyEvidence } from "../learning/evidence";
import { parseProgress, serializeProgress } from "../learning/storage";
import type { Progress } from "../learning/types";
import { checkPattern } from "../listen/answers";
import { checkDictation, dictationCause } from "../listen/spelling";
import { applyListenEvent } from "../listen/state";
import { createVocabState } from "../vocab/engine";
import { applyFocus, parseFocusState, type FocusState } from "./causes";
import { answerChallenge, applyChallenge, challengeTasks } from "./challenge";
import pool from "./focus-items.json";
import { focusSuggestion, openCauses } from "./focus";
import { suggestion } from "./suggest";

const today = "2026-12-26";
const at = (day: string, minute = 0) =>
  new Date(`${day}T12:${String(minute).padStart(2, "0")}:00`).toISOString();
const wrong = (
  list: [key: string, cause: "time" | "order" | "spelling", day?: string][],
) =>
  list.reduce<FocusState | undefined>(
    (state, [key, cause, day = today], i) =>
      applyFocus(state, { type: "mistake", key, cause }, at(day, i)),
    undefined,
  );
/** Someone who has practised on two earlier days. */
const learner = (more: Partial<Progress> = {}): Progress => ({
  ...createInitialProgress(),
  vocab: {
    ...createVocabState(),
    log: {
      "2026-12-20": { n: 1, r: 0, c: 0 },
      "2026-12-21": { n: 1, r: 0, c: 0 },
    },
  },
  ...more,
});
const twoDays = wrong([
  ["work-1:p1", "time"],
  ["city-2:p4", "time"],
]);

describe("naming a mistake", () => {
  it("only names what the checks are sure about", () => {
    const say = (reference: string, answer: string) =>
      checkPattern("translate", ["we", "meet"], reference, answer).cause;
    expect(say("We meet on Monday.", "We meet on Friday.")).toBe("time");
    expect(say("We meet on Monday.", "We meet at the office.")).toBe("time");
    expect(say("We meet five people.", "We meet six people.")).toBe("number");
    expect(say("We meet on Monday.", "We do not meet on Monday.")).toBe(
      "negation",
    );
    expect(say("We meet on Monday.", "We meet every Monday here.")).toBe(
      undefined,
    );
    // An open situation is the learner's to judge.
    expect(
      checkPattern(
        "situation",
        ["we", "meet"],
        "We meet on Monday.",
        "We meet on Friday.",
      ).cause,
    ).toBeUndefined();
  });
  it("tells a slip of spelling and swapped words from words not heard", () => {
    expect(dictationCause("friendly people", "freindly people")).toBe(
      "spelling",
    );
    expect(dictationCause("friendly people", "people friendly")).toBe("order");
    for (const typed of ["friendly", "friendly house", "friendly people"])
      expect(dictationCause("friendly people", typed)).toBeUndefined();
    expect(checkDictation("friendly people", "friendly house").ok).toBe(false);
  });
});

describe("when a suggestion appears", () => {
  it("takes two different questions, and one question counts once", () => {
    const same = wrong([
      ["work-1:p1", "time"],
      ["work-1:p1", "time"],
    ]);
    expect(focusSuggestion(learner({ focus: same }), today)).toBeNull();
    const found = focusSuggestion(learner({ focus: twoDays }), today)!;
    expect(found.text).toBe(
      "最近两周有 2 道题把时间弄错了，换一个日期或时间试试。",
    );
    expect(found.target.type).toBe("challenge");
  });

  it("forgets what is older than two weeks", () => {
    const old = wrong([
      ["work-1:p1", "time", "2026-12-12"],
      ["city-2:p4", "time", "2026-12-13"],
    ]);
    expect(openCauses(learner({ focus: old }), today)).toEqual([]);
    expect(openCauses(learner({ focus: old }), "2026-12-25")).toHaveLength(1);
  });

  it("reads the weekly task's own record and stops after a right answer", () => {
    const [a, b] = challengeTasks;
    let challenge = applyChallenge(
      undefined,
      answerChallenge(a, "Could you join the call on Sunday?").event,
      at("2026-12-18"),
    );
    const focus = wrong([["work-1:p1", "time", "2026-12-19"]]);
    expect(openCauses(learner({ challenge, focus }), today)).toEqual([
      { cause: "time", count: 2 },
    ]);
    challenge = applyChallenge(
      challenge,
      answerChallenge(b, b.sample).event,
      at("2026-12-25"),
    );
    expect(openCauses(learner({ challenge, focus }), today)).toEqual([]);
  });

  it("offers another question, waits when put off, and stays away when switched off", () => {
    const progress = learner({ focus: twoDays });
    const first = focusSuggestion(progress, today, 0)!;
    const second = focusSuggestion(progress, today, 1)!;
    expect(first.others).toBeGreaterThan(5);
    expect(second.target).not.toEqual(first.target);
    const later = applyFocus(twoDays, {
      type: "later",
      cause: "time",
      day: today,
    });
    expect(focusSuggestion(learner({ focus: later }), today)).toBeNull();
    expect(
      focusSuggestion(learner({ focus: later }), "2026-12-27"),
    ).not.toBeNull();
    const off = applyFocus(twoDays, { type: "off", value: true });
    expect(focusSuggestion(learner({ focus: off }), today)).toBeNull();
    expect(applyFocus(off, { type: "off", value: false })).toEqual(twoDays);
  });

  it("lets due work and a second visit come first", () => {
    const listen = applyListenEvent(undefined, {
      type: "review",
      id: "work-1",
      kind: "pattern",
      index: 2,
      label: "x",
      due: today,
    });
    expect(
      focusSuggestion(learner({ focus: twoDays, listen }), today),
    ).toBeNull();
    expect(
      focusSuggestion({ ...createInitialProgress(), focus: twoDays }, today),
    ).toBeNull();
  });

  it("offers dictation only from heard episodes and never a question already answered", () => {
    const focus = wrong([
      ["work-1:d0", "spelling"],
      ["work-2:d1", "spelling"],
    ]);
    expect(focusSuggestion(learner({ focus }), today)).toBeNull();
    const heard = ["work-1", "work-3"].reduce(
      (state, id) =>
        applyListenEvent(state, {
          type: "blind",
          id,
          plays: 1,
          answered: 2,
          correct: 2,
        }),
      undefined as Progress["listen"],
    );
    const evidence = applyEvidence(undefined, {
      type: "answer",
      id: "work-1",
      slot: "d0",
      ok: false,
    });
    expect(
      focusSuggestion(learner({ focus, listen: heard, evidence }), today),
    ).toMatchObject({
      cause: "spelling",
      others: 0,
      target: { review: { id: "work-3", kind: "dictation", index: 0 } },
    });
  });

  it("is the only suggestion on Today", () => {
    expect(suggestion(learner({ focus: twoDays }), today)?.kind).toBe("focus");
    expect(suggestion(learner(), today)?.kind).toBe("challenge");
  });
});

describe("the record", () => {
  it("survives saving, holds no text and stays small", () => {
    const saved = parseProgress(serializeProgress(learner({ focus: twoDays })));
    expect(saved.focus).toEqual(twoDays);
    let state: FocusState | undefined;
    for (let i = 0; i < 400; i += 1)
      state = applyFocus(
        state,
        { type: "mistake", key: `work-1:p${i}`, cause: "time" },
        new Date(Date.parse(at(today)) + i).toISOString(),
      );
    expect(state!.mistakes).toHaveLength(120);
    expect(
      applyFocus(undefined, {
        type: "mistake",
        key: "Could you join?",
        cause: "time",
      }).mistakes,
    ).toEqual([]);
  });
  it("drops later kinds and refuses damage", () => {
    expect(
      parseFocusState({
        mistakes: [{ at: at(today), key: "work-1:p1", cause: "tone" }],
        later: { tone: today },
      }),
    ).toEqual({ mistakes: [] });
    for (const bad of [
      null,
      {},
      { mistakes: [{ at: "x", key: "work-1:p1", cause: "time" }] },
      { mistakes: [{ at: at(today), key: "a b", cause: "time" }] },
      { mistakes: [], later: { time: "soon" } },
    ])
      expect(() => parseFocusState(bad)).toThrow("练习推荐");
  });
});

it("keeps the list of questions in step with the listening data", () => {
  expect(pool).toEqual(focusItems());
});
