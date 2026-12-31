import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import {
  applyEvidence,
  type Aid,
  type EvidenceState,
} from "../learning/evidence";
import type { Progress } from "../learning/types";
import { recordCheck } from "../listen/state";
import { addDays, answer, createVocabState, introduce } from "../vocab/engine";
import { progressMoment, type TalkPair } from "./moment";

const today = "2026-12-28";
const at = (day: string) => `${day}T04:00:00.000Z`;
const learner = (more: Partial<Progress>): Progress => ({
  ...createInitialProgress(),
  ...more,
});
type Step = [
  day: string,
  ok: boolean | null,
  more?: { aids?: Aid[]; self?: boolean },
];
const tries = (slot: string, ...steps: Step[]) =>
  learner({
    evidence: steps.reduce<EvidenceState | undefined>(
      (state, [day, ok, more]) =>
        applyEvidence(
          state,
          { type: "answer", id: "career-1", slot, ok, ...more },
          at(day),
        ),
      undefined,
    ),
  });

describe("the change shown on Today", () => {
  it("compares two results of the same question", () => {
    expect(
      progressMoment(
        tries("p1", ["2026-12-25", false, { aids: ["answer"] }], [today, true]),
        today,
      ),
    ).toMatch(/句型 · 第 2 题，3 天前要看参考，今天自己写对了。$/);
    expect(
      progressMoment(
        tries("b0", ["2026-12-26", false], ["2026-12-27", true]),
        today,
      ),
    ).toMatch(/前天没听懂，昨天听懂了。$/);
  });
  it("says nothing without a change, or when it is a week old", () => {
    for (const progress of [
      learner({}),
      tries("p1", [today, true]),
      tries("p1", ["2026-12-25", false], [today, false]),
      tries("p1", ["2026-12-25", false], [today, true, { aids: ["answer"] }]),
      tries("p1", ["2026-12-10", false], ["2026-12-20", true]),
    ])
      expect(progressMoment(progress, today)).toBe("");
  });
  it("counts words that were wrong before", () => {
    let vocab = introduce(createVocabState(), 1, "2026-12-26");
    vocab = answer(vocab, 1, false, "2026-12-26");
    vocab = answer(vocab, 1, true, "2026-12-27");
    expect(progressMoment(learner({ vocab }), today)).toBe(
      "以前答错过的 1 个词，昨天答对了。",
    );
    // Right again before the interval ends is not possible, and a new mistake hides it.
    vocab = answer(vocab, 1, false, addDays("2026-12-27", 2));
    expect(progressMoment(learner({ vocab }), "2026-12-29")).toBe("");
  });
  it("knows stage checks and dialogues done twice", () => {
    let listen = recordCheck(
      undefined,
      "career-c5",
      { plays: 2, correct: 2, total: 4 },
      at("2026-12-20"),
    );
    listen = recordCheck(
      listen,
      "career-c5",
      { plays: 1, correct: 4, total: 4 },
      at(today),
    );
    expect(progressMoment(learner({ listen }), today)).toMatch(
      /第一次答对 2\/4，今天答对 4\/4/,
    );
    const pair = (alone: number, day = today): TalkPair => ({
      title: "把一杯饮料点清楚",
      first: { day: "2026-12-26", alone: 2, rounds: 5 },
      last: { day, alone, rounds: 5 },
    });
    expect(progressMoment(learner({}), today, [pair(4)])).toBe(
      "“把一杯饮料点清楚”这段对话，前天独立完成 2/5 句，今天独立完成 4/5 句。",
    );
    expect(progressMoment(learner({}), today, [pair(2)])).toBe("");
  });
  it("stays the same all day and shows another one tomorrow", () => {
    const progress = learner({
      evidence: ["p1", "p4", "p7"].reduce<EvidenceState | undefined>(
        (state, slot) =>
          [false, true].reduce<EvidenceState | undefined>(
            (now, ok) =>
              applyEvidence(
                now,
                { type: "answer", id: "career-1", slot, ok },
                at(ok ? today : "2026-12-24"),
              ),
            state,
          ),
        undefined,
      ),
    });
    const line = progressMoment(progress, today);
    expect(progressMoment(progress, today)).toBe(line);
    expect(progressMoment(progress, addDays(today, 1))).not.toBe(line);
  });
});
