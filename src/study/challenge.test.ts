import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { parseProgress, serializeProgress } from "../learning/storage";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { applyEvidence, type EvidenceState } from "../learning/evidence";
import { addDays, answer, createVocabState, introduce } from "../vocab/engine";
import {
  alone,
  answerChallenge,
  applyChallenge,
  challengePair,
  challengeRecords,
  challengeTasks,
  nextChallenge,
  offerChallenge,
  parseChallengeState,
  weekStart,
  type ChallengeState,
} from "./challenge";
import { checkInvite } from "./invite-check";
import { weekReport } from "./week";

const [a, b, c, d] = challengeTasks;
const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();
const say = (
  state: ChallengeState | undefined,
  item: (typeof challengeTasks)[number],
  text: string,
  day: string,
) => applyChallenge(state, answerChallenge(item, text).event, noon(day));
const right = (item: (typeof challengeTasks)[number]) => item.sample;
const wrongDay = "Could you join the call on Saturday?";
const learner = (more: Partial<Progress>): Progress => ({
  ...createInitialProgress(),
  ...more,
});

describe("tasks", () => {
  it("differ in person and day, and their samples pass their own check only", () => {
    expect(new Set(challengeTasks.map((item) => item.to)).size).toBe(4);
    expect(new Set(challengeTasks.map((item) => item.day)).size).toBe(4);
    for (const item of challengeTasks) {
      expect(checkInvite(item, item.sample).verdict).toBe("pass");
      for (const other of challengeTasks)
        if (other !== item)
          expect(checkInvite(other, item.sample).verdict).toBe("conflict");
    }
  });
});

describe("first answers", () => {
  it("keeps the first result through corrections, resends and a restart", () => {
    let state = say(undefined, a, wrongDay, "2026-12-01");
    expect(state.items[a.id].first).toMatchObject({
      verdict: "conflict",
      miss: ["day"],
    });
    const event = answerChallenge(a, right(a)).event;
    state = applyChallenge(state, event, noon("2026-12-02"));
    expect(applyChallenge(state, event, noon("2026-12-02"))).toBe(state);
    const saved = parseProgress(
      serializeProgress(learner({ challenge: state })),
    ).challenge!;
    expect(saved).toEqual(state);
    expect(saved.items[a.id].tries).toBe(2);
    expect(alone(saved.items[a.id])).toBe(false);
    expect(challengeRecords(saved)[0]).toMatchObject({
      corrected: true,
      text: "日期有误，已订正",
    });
  });

  it("cannot regain a lone result once the hint was open", () => {
    let state = applyChallenge(undefined, { type: "hint", id: a.id });
    state = parseChallengeState(JSON.parse(JSON.stringify(state)));
    state = say(state, a, right(a), "2026-12-01");
    expect(state.items[a.id].first).toMatchObject({
      verdict: "pass",
      hint: true,
    });
    expect(alone(state.items[a.id])).toBe(false);
  });

  it("ignores a hint opened after the first answer", () => {
    const state = say(undefined, a, right(a), "2026-12-01");
    expect(applyChallenge(state, { type: "hint", id: a.id })).toBe(state);
  });

  it("puts an earlier answer from an offline device first", () => {
    let state = say(undefined, a, right(a), "2026-12-05");
    state = say(state, a, wrongDay, "2026-12-01");
    expect(state.items[a.id].first?.verdict).toBe("conflict");
    expect(state.items[a.id].last?.verdict).toBe("pass");
  });

  it("stores no text and drops unknown tasks", () => {
    const state = say(undefined, a, "Could you cancel zebra", "2026-12-01");
    expect(JSON.stringify(state)).not.toContain("zebra");
    expect(
      parseChallengeState({ items: { ...state.items, retired: {} } }),
    ).toEqual(state);
    expect(() => parseChallengeState({ items: { [a.id]: 1 } })).toThrow();
  });
});

describe("schedule", () => {
  it("opens on day 7 and 30, never within a week of the last", () => {
    expect(nextChallenge(undefined)).toEqual({ task: a, opens: null });
    let state = say(undefined, a, right(a), "2026-12-01");
    expect(nextChallenge(state)).toEqual({ task: b, opens: "2026-12-08" });
    state = say(state, b, right(b), "2026-12-28");
    expect(nextChallenge(state)).toEqual({ task: c, opens: "2027-01-04" });
    state = say(state, c, right(c), "2027-01-04");
    expect(nextChallenge(state)?.task).toBe(d);
    state = say(state, d, right(d), "2027-01-11");
    expect(nextChallenge(state)).toBeNull();
  });

  it("brings the spare task forward when one was done with help", () => {
    let state = applyChallenge(undefined, { type: "hint", id: a.id });
    state = say(state, a, right(a), "2026-12-01");
    state = say(state, b, right(b), "2026-12-08");
    expect(nextChallenge(state)).toEqual({ task: d, opens: "2026-12-15" });
  });

  it("is offered once a week, after a first day of practice, and can be passed on", () => {
    // 2026-12-07 is a Monday.
    const today = "2026-12-09";
    expect(weekStart(today)).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(offerChallenge(learner({}), today)).toBeNull();
    const vocab = {
      ...createVocabState(),
      log: { "2026-12-01": { n: 1, r: 0, c: 0 } },
    };
    expect(offerChallenge(learner({ vocab }), today)).toBe(a);
    const skipped = applyChallenge(undefined, {
      type: "skip",
      week: weekStart(today),
    });
    expect(
      offerChallenge(learner({ vocab, challenge: skipped }), today),
    ).toBeNull();
    expect(
      offerChallenge(learner({ vocab, challenge: skipped }), "2026-12-14"),
    ).toBe(a);
    const done = say(undefined, a, right(a), "2026-12-07");
    expect(
      offerChallenge(learner({ vocab, challenge: done }), "2026-12-13"),
    ).toBeNull();
    expect(
      offerChallenge(learner({ vocab, challenge: done }), "2026-12-14"),
    ).toBe(b);
  });
});

describe("two attempts side by side", () => {
  const pair = (first: string, second: string, hints: string[] = []) => {
    let state: ChallengeState | undefined;
    for (const id of hints) state = applyChallenge(state, { type: "hint", id });
    state = say(state, a, first, "2026-12-01");
    state = say(state, b, second, "2026-12-11");
    return challengePair(state)!;
  };
  it("names what changed only when both were alone and judged", () => {
    expect(pair(wrongDay, right(b))).toMatchObject({
      days: 10,
      comparable: true,
      headline: "上次日期有误，这次五项都说对了。",
    });
    expect(pair(right(a), right(b)).headline).toBe("两次都独立做到了。");
    expect(pair(right(a), wrongDay).headline).toContain("再练一下就好");
    expect(pair(right(a), right(b), [a.id])).toMatchObject({
      comparable: false,
      headline: "上次看了提示，这次独立提交。",
    });
    expect(
      pair("Are you free for the call on Tuesday?", right(b)),
    ).toMatchObject({ comparable: false });
  });
  it("needs two different tasks", () => {
    let state = say(undefined, a, wrongDay, "2026-12-01");
    state = say(state, a, right(a), "2026-12-11");
    expect(challengePair(state)).toBeNull();
  });
});

describe("weekReport", () => {
  const tries = (day: string, rights: number, wrongs: number, from = 0) =>
    Array.from({ length: rights + wrongs }, (_, i) => ({
      slot: `d${from + i}`,
      ok: i < rights,
      day,
    }));
  const record = (
    id: string,
    list: ReturnType<typeof tries>,
    start?: EvidenceState,
  ) =>
    list.reduce<EvidenceState | undefined>(
      (state, { slot, ok, day }, i) =>
        applyEvidence(
          state,
          { type: "answer", id, slot, ok },
          new Date(Date.parse(noon(day)) + i * 1000).toISOString(),
        ),
      start,
    );

  it("counts Monday to Sunday and lists what it counted", () => {
    let challenge = say(undefined, a, wrongDay, "2026-12-01");
    challenge = say(challenge, b, right(b), "2026-12-09");
    const vocab = {
      ...createVocabState(),
      cards: {
        10: { s: 5, d: addDays("2026-12-08", 15), l: 0 },
        11: { s: 5, d: addDays("2026-12-06", 15), l: 0 },
        12: { s: 4, d: addDays("2026-12-08", 7), l: 0 },
      },
    };
    const progress = learner({ challenge, vocab });
    const last = weekReport(progress, "2026-12-16", "last");
    expect([last.from, last.to]).toEqual(["2026-12-07", "2026-12-13"]);
    expect(last.solid).toEqual([10]);
    expect(last.scenes.map(({ id }) => id)).toEqual([b.id]);
    expect(last.days).toBe(1);
    expect(last.pair?.headline).toContain("上次日期有误");
    const now = weekReport(progress, "2026-12-16", "this");
    expect([now.from, now.to]).toEqual(["2026-12-14", "2026-12-16"]);
    expect(now.days).toBe(0);
    expect(now.headline).toContain("重新开始");
    expect(now.pair).toBeNull();
    expect(getLearningDays(progress)).toContain("2026-12-09");
  });

  it("starts with what was done, also in a light week", () => {
    let vocab = introduce(createVocabState(), 1, "2026-12-08");
    vocab = answer(vocab, 1, true, "2026-12-08");
    const evidence = applyEvidence(
      record("career-1", [{ slot: "p1", ok: true, day: "2026-12-09" }]),
      { type: "answer", id: "career-1", slot: "p2", ok: false },
      noon("2026-12-09"),
    );
    const report = weekReport(
      learner({ vocab, evidence }),
      "2026-12-16",
      "last",
    );
    const effort = Object.fromEntries(
      report.effort.map(({ label, text }) => [label, text]),
    );
    expect(effort["单词"]).toBe("新学 1 个，一共作答 1 次");
    expect(effort["题目"]).toBe("做了 2 道");
    expect(effort["句型"]).toBe("练了 1 个");
    // Writing its patterns is not hearing the episode.
    expect(effort["听过的场景"]).toBeUndefined();
    expect(report.ahead).toEqual(["1 个词到了复习时间"]);
    expect(report.later).toBe("独立做到的新情景、订正的题、稳定掌握的词");
  });
  it("compares two weeks only with five first tries in each", () => {
    const evidence = record(
      "career-2",
      tries("2026-12-09", 3, 2),
      record("career-1", tries("2026-12-02", 2, 3)),
    );
    expect(
      weekReport(learner({ evidence }), "2026-12-16", "last").changes,
    ).toEqual(["听写、句型和开口第一次独立答对：前一周 2/5，上周 3/5"]);
    const fewer = record(
      "career-2",
      tries("2026-12-09", 3, 1),
      record("career-1", tries("2026-12-02", 2, 3)),
    );
    expect(
      weekReport(learner({ evidence: fewer }), "2026-12-16", "last").changes,
    ).toEqual([]);
  });
});
