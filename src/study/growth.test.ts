import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import {
  applyEvidence,
  type Aid,
  type EvidenceState,
} from "../learning/evidence";
import type { Progress } from "../learning/types";
import { applyListenEvent } from "../listen/state";
import { applyReaderEvent } from "../reader/state";
import {
  answer,
  createVocabState,
  introduce,
  markKnown,
  wordStage,
} from "../vocab/engine";
import { growthNext, growthReport } from "./growth";

const today = "2026-12-26";
const at = (day: string, minute = 0) =>
  new Date(`${day}T12:${String(minute).padStart(2, "0")}:00`).toISOString();
type Step = [
  id: string,
  slot: string,
  day: string,
  ok: boolean | null,
  more?: { aids?: Aid[]; self?: boolean; again?: boolean },
];
const evidence = (...steps: Step[]) =>
  steps.reduce<EvidenceState | undefined>(
    (state, [id, slot, day, ok, more], i) =>
      applyEvidence(
        state,
        { type: "answer", id, slot, ok, ...more },
        at(day, i),
      ),
    undefined,
  );
const learner = (more: Partial<Progress>): Progress => ({
  ...createInitialProgress(),
  ...more,
});

describe("the growth report", () => {
  it("asks a new learner for one practice and claims nothing", () => {
    const report = growthReport(learner({}), today, "all");
    expect(report.empty).toBe(true);
    expect(report.headline).toBe("先完成一次练习，这里就会有第一条记录。");
    expect(report.items).toEqual([]);
  });
  it("keeps 0/2 as the first result after both questions are corrected", () => {
    const report = growthReport(
      learner({
        evidence: evidence(
          ["my-morning", "q0", "2026-12-25", false],
          ["my-morning", "q1", "2026-12-25", false],
          ["my-morning", "q1", today, true],
          ["my-morning", "q0", today, true],
        ),
      }),
      today,
      "week",
    );
    expect(report.groups.read.text).toBe(
      "共练习 2 题。独立作答 2 题，第一次答对 0 题。第一次没独立答对的，现在：隔天独立答对 2 题",
    );
    expect(report.corrected).toBe(2);
    expect(report.days).toBe(2);
    expect(report.headline).toBe("这 7 天学了 2 天，订正了 2 道题。");
    expect(report.items[0]).toMatchObject({
      title: "《我的早晨》",
      result: "第一次没答对，已订正（隔天独立答对）",
      passage: "my-morning",
    });
  });
  it("separates help, the learner's own verdict and repeats from first results", () => {
    const report = growthReport(
      learner({
        evidence: evidence(
          ["career-2", "b0", today, true, { aids: ["early"] }],
          ["career-2", "b1", today, true],
          ["career-2", "p0", today, false, { aids: ["answer"] }],
          ["career-2", "p0", today, true],
          ["career-2", "p1", today, null, { self: true }],
          ["career-2", "p2", today, true],
          ["career-1", "b0", today, true, { again: true }],
        ),
      }),
      today,
      "week",
    );
    expect(report.groups.listen.text).toBe(
      "共练习 3 题。独立作答 1 题，第一次答对 1 题。提前选择 1 题，以前练过 1 题",
    );
    expect(report.groups.write.text).toBe(
      "共练习 3 题。独立作答 1 题，第一次答对 1 题。先看参考 1 题，自己判断 1 题。第一次没独立答对的，现在：看过答案后答对 1 题",
    );
    expect(report.corrected).toBe(0);
    const results = Object.fromEntries(
      report.items.map((item) => [item.key, item.result]),
    );
    expect(results).toEqual({
      "career-2:b0": "没听到就先选了，答对",
      "career-2:b1": "第一次答对",
      "career-2:p0": "先看了参考，重做时答对",
      "career-2:p1": "第一次自己判断会了",
      "career-2:p2": "第一次答对",
      "career-1:b0": "再练时答对",
    });
  });
  it("shows the first and the latest try, and where the question stands", () => {
    const state = evidence(
      ["career-1", "p1", "2026-12-20", null, { self: false }],
      ["career-1", "p1", today, true],
      ["career-1", "p2", today, null, { self: false }],
    );
    const report = growthReport(learner({ evidence: state }), today, "week");
    const item = (slot: string) =>
      report.items.find(({ key }) => key === `career-1:${slot}`)!;
    expect(item("p1")).toMatchObject({
      result: "第一次自己判断还要练，已订正（隔天独立答对）",
      state: "隔了 6 天也能独立做对",
      corrected: true,
    });
    expect(item("p1").trail).toMatch(/^第一次还要练（12 月 20 日）→ 最近答对/);
    // A single try has nothing to compare with.
    expect(item("p2")).toMatchObject({ result: "第一次自己判断还要练" });
    expect(item("p2").trail).toBeUndefined();
    expect(report.corrected).toBe(1);
  });
  it("counts only the chosen period, and today's correction of an older mistake", () => {
    const progress = learner({
      evidence: evidence(
        ["career-2", "b0", "2026-11-20", false],
        ["career-2", "b1", "2026-12-10", true],
        ["career-2", "b0", today, true],
      ),
    });
    const week = growthReport(progress, today, "week");
    expect([week.days, week.corrected, week.items.length]).toEqual([1, 1, 1]);
    // The first try was long ago, so it is not a first result of this week.
    expect(week.groups.listen.text).toBe(
      "共练习 1 题。以前练过 1 题。第一次没独立答对的，现在：隔天独立答对 1 题",
    );
    const month = growthReport(progress, today, "month");
    expect(month.groups.listen.text).toBe(
      "共练习 2 题。独立作答 1 题，第一次答对 1 题。以前练过 1 题。第一次没独立答对的，现在：隔天独立答对 1 题",
    );
    expect(growthReport(progress, today, "all").groups.listen.text).toBe(
      "共练习 2 题。独立作答 2 题，第一次答对 1 题。第一次没独立答对的，现在：隔天独立答对 1 题",
    );
    const quiet = growthReport(progress, "2027-02-20", "week");
    expect(quiet.empty).toBe(false);
    expect(quiet.headline).toContain("从上次停下的地方接着来");
  });
  it("shows results from before single questions were recorded as they are", () => {
    const listen = applyListenEvent(undefined, {
      type: "blind",
      id: "work-1",
      plays: 1,
      answered: 2,
      correct: 1,
    });
    const reader = applyReaderEvent(undefined, {
      type: "questions",
      id: "my-morning",
      answered: 2,
      correct: 2,
    });
    const progress = learner({
      listen,
      reader,
      evidence: evidence(["work-1", "b1", today, true, { again: true }]),
    });
    expect(growthReport(progress, today, "all").older).toEqual([
      "听力 1 集，第一次盲听答对 1/2 题",
      "阅读 1 篇，理解题答对 2/2 题",
    ]);
    expect(growthReport(progress, today, "week").older).toEqual([]);
  });
  it("suggests one step: mistakes first, then what is due, then the course", () => {
    const wrong = applyReaderEvent(undefined, {
      type: "questions",
      id: "my-morning",
      answered: 2,
      correct: 0,
      choices: [0, 0],
    });
    const due = applyListenEvent(undefined, {
      type: "review",
      id: "work-1",
      kind: "blind",
      index: 0,
      label: "Lin 第一天的心情怎么样？",
      due: today,
    });
    expect(growthNext(learner({ reader: wrong, listen: due }), today)).toEqual(
      expect.objectContaining({ target: { type: "reader", id: "my-morning" } }),
    );
    const next = growthNext(learner({ listen: due }), today);
    expect(next.text).toBe("今天该重练：Lin 第一天的心情怎么样？");
    // Nothing is due, but today's new words come first, as many as the learner chose.
    expect(growthNext(learner({}), today, 5)).toMatchObject({
      text: "没有到期的内容，今天还可以学 5 个新词",
      target: { type: "vocab" },
    });
    const vocab = {
      ...createVocabState(),
      log: { [today]: { n: 5, r: 0, c: 0 } },
    };
    expect(growthNext(learner({ vocab }), today, 5).target).toEqual({
      type: "listen",
      id: "work-1",
    });
  });
});

describe("word stages", () => {
  const day = (n: number) =>
    new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
  it("move on with right answers on different due days, not with repeats", () => {
    let state = introduce(createVocabState(), 7, day(0));
    const stage = () => wordStage(state.cards[7]);
    expect(stage()).toBe("new");
    for (let i = 0; i < 5; i++) state = answer(state, 7, true, day(0));
    expect(stage()).toBe("seen");
    for (const [n, expected] of [
      [1, "kept"],
      [3, "kept"],
      [7, "kept"],
      [14, "solid"],
    ] as const) {
      state = answer(state, 7, true, day(n));
      expect([n, stage()]).toEqual([n, expected]);
    }
    state = answer(state, 7, false, state.cards[7].d);
    expect(stage()).toBe("weak");
    state = answer(state, 7, true, state.cards[7].d);
    expect(stage()).toBe("weak");
    state = answer(state, 7, true, state.cards[7].d);
    expect(stage()).toBe("kept");
  });
  it("keeps a word the learner claims to know apart until it is checked", () => {
    let state = markKnown(createVocabState(), 9, day(0));
    expect(wordStage(state.cards[9])).toBe("pending");
    state = answer(state, 9, true, state.cards[9].d);
    expect(wordStage(state.cards[9])).toBe("solid");
    const report = growthReport(learner({ vocab: state }), "2026-12-26", "all");
    expect(report.stages.find((item) => item.id === "solid")?.count).toBe(1);
  });
});
