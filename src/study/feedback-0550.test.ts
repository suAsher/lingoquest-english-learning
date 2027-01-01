/** From the report on the trial version 0.55.0: one account of every question, on every page. */
import { describe, expect, it } from "vitest";
import {
  applyEvidence,
  drillResult,
  type EvidenceState,
} from "../learning/evidence";
import { createInitialProgress } from "../learning/engine";
import {
  applyListenEvent,
  followingIn,
  nextEpisodeId,
  nextInStory,
  parseListenState,
} from "../listen/state";
import type { ListenState } from "../listen/types";
import { growthReport } from "./growth";
import { mapReport } from "./map";
import { checkNegotiation } from "./negotiate-check";
import {
  applyStarterEvent,
  parseStarterState,
  starterLesson,
  type StarterState,
} from "./starter";
import { checkUse } from "./use";
import { weekReport } from "./week";

const DAY = "2027-01-01";
const at = (minute: number) => new Date(2027, 0, 1, 10, minute).toISOString();
const learner = (more: object) => ({ ...createInitialProgress(), ...more });

/** Nine patterns of an episode: `copied` of them missed and then written after the answer. */
function patterns(
  state: EvidenceState | undefined,
  id: string,
  copied: number,
  looked: number,
): EvidenceState {
  let next = state;
  let minute = 0;
  const note = (slot: string, ok: boolean, aids: "answer"[] = []) => {
    minute += 1;
    next = applyEvidence(
      next,
      { type: "answer", id, slot, ok, aids },
      at(minute),
    );
  };
  for (let i = 0; i < 9; i += 1) {
    const late = i < copied;
    note(`p${i}`, !late, late && i < looked ? ["answer"] : []);
    if (late) note(`p${i}`, true, ["answer"]);
  }
  return next!;
}

describe("growth and the summaries of the exercises", () => {
  it("count the same questions as written after the answer", () => {
    let evidence = patterns(undefined, "work-10", 2, 1);
    evidence = patterns(evidence, "work-11", 3, 0);
    evidence = patterns(evidence, "work-13", 1, 1);
    const each = ["work-10", "work-11", "work-13"].map(
      (id) => drillResult(evidence, id, "pattern", 9)!.counts.copied,
    );
    expect(each).toEqual([2, 3, 1]);
    for (const range of ["week", "month", "all"] as const) {
      const { write } = growthReport(learner({ evidence }), DAY, range).groups;
      expect(write.rows).toContainEqual({ name: "看过答案后答对", count: 6 });
      expect(write.rows.reduce((sum, { count }) => sum + count, 0)).toBe(27);
      expect(write.own).toBe(21);
    }
  });
  it("name what helped: chosen early is no hint", () => {
    let evidence: EvidenceState | undefined;
    for (const [slot, aid] of [
      ["b0", "early"],
      ["b1", "text"],
    ] as const)
      evidence = applyEvidence(
        evidence,
        { type: "answer", id: "work-6", slot, ok: true, aids: [aid] },
        at(1),
      );
    const { listen } = growthReport(learner({ evidence }), DAY, "week").groups;
    expect(listen.text).toBe(
      "共练习 2 题。还没有独立作答的。提前选择 1 题，借助原文 1 题",
    );
  });
  it("the week names up to three things to firm up", () => {
    let evidence = patterns(undefined, "work-10", 2, 1);
    evidence = patterns(evidence, "work-11", 3, 0);
    const { firm } = weekReport(learner({ evidence }), DAY, "this");
    expect(firm).toHaveLength(2);
    expect(new Set(firm.map(({ title }) => title)).size).toBe(2);
    expect(weekReport(learner({}), DAY, "this").firm).toEqual([]);
  });
});

describe("the next episode", () => {
  const heard = (list: [number, string][]): ListenState => {
    let state: ListenState | undefined;
    for (const [i, [n, day]] of list.entries()) {
      const id = `work-${n}`;
      for (const event of [
        { type: "open", id, course: true },
        { type: "blind", id, plays: 1, answered: 2, correct: 2 },
        { type: "done", id, day },
      ] as const)
        state = applyListenEvent(state, event, at(i));
    }
    return state!;
  };
  it("is the same on every page, whatever the order they were heard in", () => {
    const state = parseListenState(
      JSON.parse(
        JSON.stringify(
          heard([
            [13, DAY],
            [11, DAY],
            [10, DAY],
            [6, DAY],
          ]),
        ),
      ),
    );
    expect(nextInStory(state, "work-6")).toBe("work-7");
    expect(nextEpisodeId(state)).toBe("work-7");
    const place = mapReport(learner({ listen: state })).places.find(
      ({ id }) => id === "work",
    )!;
    expect([place.next, place.gap]).toEqual(["work-7", "work-1"]);
  });
  it("is not moved by practising or hearing an older one again", () => {
    let state = heard([
      [1, "2026-12-30"],
      [2, "2026-12-31"],
    ]);
    state = applyListenEvent(state, { type: "done", id: "work-1", day: DAY });
    expect(followingIn(state, "work")).toBe("work-3");
    const last = heard([
      [2, "2026-12-30"],
      [14, DAY],
    ]);
    // After the last one come those that were left out.
    expect(followingIn(last, "work")).toBe("work-1");
  });
});

it("looking back opens the warm-up finished last, not the last of the list", () => {
  let state: StarterState | undefined;
  for (const id of ["work", "career", "trip"])
    for (const event of [
      { id, type: "choose", choice: 0, day: DAY },
      { id, type: "finish", day: DAY },
    ] as const)
      state = applyStarterEvent(state, event);
  const saved = parseStarterState(JSON.parse(JSON.stringify(state)));
  expect(starterLesson(saved, DAY)).toMatchObject({
    id: "trip",
    phase: "summary",
  });
});

describe("the client's message", () => {
  it.each([
    ["reason", "The testing won't be finished until June 18.", "18 改成 16"],
    ["reason", "The tests will be done by June 13.", "13 改成 16"],
    ["accept", "Would June 13 work for you?", "6 月 13 日行不行"],
    ["accept", "Is June 20 okay?", "原定"],
  ] as const)("%s: %s", (part, text, says) => {
    const { verdict, message } = checkNegotiation(part, text);
    expect(verdict).toBe("conflict");
    expect(message).toContain(says);
  });
  it.each([
    ["reason", "The testing won't be done by June 13."],
    [
      "reason",
      "We can't launch on June 13 because the testing ends on June 16.",
    ],
    ["accept", "Is June 17 okay for you?"],
  ] as const)("%s, right: %s", (part, text) => {
    expect(checkNegotiation(part, text).verdict).toBe("pass");
  });
});

it("a sentence of one's own gets its verb form corrected", () => {
  const check = (text: string) =>
    checkUse("show her around", text, "Let me show her around.");
  expect(check("I showed her around the office yesterday.").ok).toBe(true);
  expect(check("I will showed her around on Monday.").message).toContain(
    "showed 应该是 show",
  );
  expect(check("I'll showing her around tomorrow.").message).toContain(
    "showing 应该是 show",
  );
});
