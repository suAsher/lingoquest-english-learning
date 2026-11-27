import { describe, expect, it } from "vitest";
import { practiceUnits } from "./content";
import {
  applyPracticeAction as apply,
  createPracticeState,
  getSessionStep,
  getDuePractice,
  getPracticeSummary,
} from "./engine";
import { parsePracticeState } from "./state";
import type { PracticeAction, PracticeState } from "./types";
const day = "2026-10-30";
function action(s: PracticeState, a: Record<string, unknown>, date = day) {
  return apply(
    s,
    {
      sessionId: s.active!.id,
      stepId: getSessionStep(s.active!)!.id,
      ...a,
    } as PracticeAction,
    date,
  );
}
function started(
  mode: "full" | "quick" = "quick",
  unitId = practiceUnits[0].id,
) {
  return apply(
    createPracticeState(),
    { type: "start", mode, unitId, modality: "write" },
    day,
  );
}
function answered() {
  const s = started();
  return action(s, {
    type: "submit",
    value: getSessionStep(s.active!)!.turn!.accepted[0],
  });
}
describe("practice invariants and untrusted backups", () => {
  it("rejects a first-day imported retained claim with no previous independent evidence", () => {
    let s = answered();
    s = action(s, { type: "next" });
    const key = Object.values(s.reviews).find(
      (r) => r.modality === "write",
    )!.key;
    s = apply(
      s,
      { type: "start", mode: "review", reviewKey: key },
      "2026-10-31",
    );
    s = action(
      s,
      { type: "submit", value: getSessionStep(s.active!)!.turn!.accepted[0] },
      "2026-10-31",
    );
    expect(s.attempts.at(-1)?.retained).toBe(true);
    const only = { ...s.attempts.at(-1)!, id: 1, sessionId: 1 };
    const invalid = {
      ...s,
      sequence: 1,
      attemptSequence: 1,
      active: { ...s.active, id: 1 },
      attempts: [only],
      completed: {},
      reviews: { [key]: { ...s.reviews[key], streak: 1, attempts: 1 } },
      practiceDays: ["2026-10-31"],
    };
    expect(() => parsePracticeState(invalid)).toThrow();
  });
  it("rejects missing live session data once a session has been started", () => {
    expect(() => parsePracticeState({ ...started(), active: null })).toThrow();
  });
  it("keeps legitimate retained evidence readable after its earlier attempt rolls out of the bounded history", () => {
    let s = action(started(), { type: "modality", value: "speak" });
    s = action(s, { type: "submit", assessment: "met" });
    s = action(s, { type: "next" });
    const key = Object.keys(s.reviews)[0];
    s = apply(
      s,
      { type: "start", mode: "review", reviewKey: key },
      "2026-10-31",
    );
    s = action(s, { type: "submit", assessment: "met" }, "2026-10-31");
    s = action(s, { type: "next" }, "2026-10-31");
    s = apply(
      s,
      {
        type: "start",
        mode: "quick",
        unitId: practiceUnits[1].id,
        modality: "speak",
      },
      "2026-10-31",
    );
    for (let i = 0; i < 499; i++) {
      s = action(s, { type: "submit", assessment: "met" }, "2026-10-31");
      if (i < 498) s = action(s, { type: "retry" }, "2026-10-31");
    }
    expect(s.attempts[0]).toMatchObject({ id: 2, retained: true });
    expect(parsePracticeState(s)).toEqual(s);
    expect(() =>
      parsePracticeState({ ...s, practiceDays: ["2026-10-31"] }),
    ).toThrow();
  });
  it("keeps a canonical serialized property order for conflict comparisons", () => {
    for (const s of [createPracticeState(), started(), answered()])
      expect(JSON.stringify(parsePracticeState(s))).toBe(JSON.stringify(s));
  });
  it("round-trips every unit, direction, assessment and completion", () => {
    for (const unit of practiceUnits) {
      for (const modality of ["write", "speak"] as const) {
        let s = started("full", unit.id);
        while (!s.active!.complete) {
          const step = getSessionStep(s.active!)!;
          if (step.kind === "listen")
            s = action(s, { type: "submit", value: unit.listen.answer });
          else {
            s = action(s, { type: "modality", value: modality });
            s = action(s, { type: "hint", level: 1 });
            s = action(s, {
              type: "submit",
              value: step.turn!.accepted[1],
              assessment: "retry",
            });
          }
          expect(parsePracticeState(s)).toEqual(s);
          s = action(s, { type: "next" });
          expect(parsePracticeState(s)).toEqual(s);
        }
      }
    }
  });
  it("cannot certify a first spoken response as cross-day retained", () => {
    let s = answered();
    s = action(s, { type: "next" });
    const pending = getDuePractice(s, day).find((r) => r.modality === "speak")!;
    expect(pending.attempts).toBe(0);
    s = apply(
      s,
      { type: "start", mode: "review", reviewKey: pending.key },
      "2026-10-31",
    );
    s = action(s, { type: "submit", assessment: "met" }, "2026-10-31");
    expect(s.attempts.at(-1)).toMatchObject({
      modality: "speak",
      retained: false,
    });
  });
  it("finishes a pending same-day speaking task without inventing prior speech", () => {
    let s = answered();
    s = action(s, { type: "next" });
    const pending = getDuePractice(s, day).find((r) => r.modality === "speak")!;
    s = apply(
      s,
      { type: "start", mode: "review", reviewKey: pending.key },
      day,
    );
    s = action(s, { type: "submit", assessment: "met" });
    expect(s.reviews[pending.key].due).toBe("2026-10-31");
  });
  it("records unsure speech as unverified self-report and keeps the task due", () => {
    let s = action(started(), { type: "modality", value: "speak" });
    s = action(s, { type: "submit", assessment: "unsure" });
    expect(s.attempts.at(-1)?.success).toBeNull();
    expect(getPracticeSummary(s).independent).toBe(0);
    expect(getDuePractice(s, day)).toHaveLength(1);
    expect(parsePracticeState(s)).toEqual(s);
  });
  it("requires earlier independent use before labelling a later response retained", () => {
    let s = action(started(), { type: "hint", level: 2 });
    s = action(s, {
      type: "submit",
      value: getSessionStep(s.active!)!.turn!.accepted[0],
    });
    s = action(s, { type: "next" });
    const key = Object.values(s.reviews).find(
      (r) => r.modality === "write",
    )!.key;
    s = apply(
      s,
      { type: "start", mode: "review", reviewKey: key },
      "2026-10-31",
    );
    s = action(
      s,
      { type: "submit", value: getSessionStep(s.active!)!.turn!.accepted[0] },
      "2026-10-31",
    );
    expect(s.attempts.at(-1)?.retained).toBe(false);
    expect(s.reviews[key].streak).toBe(1);
  });
  it("replays the original listening question without falsely claiming a new-context result", () => {
    let s = started("full");
    s = action(s, { type: "submit", value: practiceUnits[0].listen.answer });
    while (!s.active!.complete) {
      if (!s.active!.feedback) {
        s = action(s, {
          type: "submit",
          value: getSessionStep(s.active!)!.turn!.accepted[0],
        });
      }
      s = action(s, { type: "next" });
    }
    const key = Object.values(s.reviews).find(
      (r) => r.modality === "listen",
    )!.key;
    s = apply(
      s,
      { type: "start", mode: "review", reviewKey: key },
      "2026-10-31",
    );
    expect(getSessionStep(s.active!)!.kind).toBe("listen");
    s = action(
      s,
      { type: "submit", value: practiceUnits[0].listen.answer },
      "2026-10-31",
    );
    expect(s.attempts.at(-1)?.retained).toBe(false);
  });
  it.each([
    { sequence: -1 },
    { attemptSequence: 1 },
    { practiceDays: ["2026-02-30"] },
    { exposures: { unknown: day } },
    { completed: { unknown: day } },
    { practiceDays: [day, day] },
    { reviews: { bad: {} } },
    { attempts: [{}] },
    { active: {} },
  ])("rejects invalid top-level data %j", (patch) =>
    expect(() =>
      parsePracticeState({ ...createPracticeState(), ...patch }),
    ).toThrow(),
  );
  it.each([
    { modality: "speak", source: "answer" },
    { kind: "transfer" },
    { day: "bad" },
    { id: -1 },
    { sessionId: 99 },
    { phraseId: "unknown" },
    { contentVersion: 2 },
    { retained: true },
    { response: "not the verified answer" },
    { source: "self", hints: 0 },
    { hints: 9 },
    { success: false },
  ])("rejects impossible attempt evidence %j", (patch) => {
    const s = answered();
    expect(() =>
      parsePracticeState({ ...s, attempts: [{ ...s.attempts[0], ...patch }] }),
    ).toThrow();
  });
  it.each([
    { index: 9 },
    { steps: [] },
    { complete: true },
    { hintLevel: 7 },
    { subtitles: true },
    { day: "2026-10-32" },
    { unitId: "unknown" },
    {
      feedback: {
        source: "answer",
        success: true,
        message: "invented",
        needsAssessment: false,
      },
    },
  ])("rejects invalid active sessions %j", (patch) => {
    const s = started();
    expect(() =>
      parsePracticeState({ ...s, active: { ...s.active, ...patch } }),
    ).toThrow();
  });
  it("rejects injected content and changed review identity", () => {
    let s = started();
    const step = getSessionStep(s.active!)!;
    expect(() =>
      parsePracticeState({
        ...s,
        active: {
          ...s.active,
          steps: [{ ...step, turn: { ...step.turn, accepted: ["anything"] } }],
        },
      }),
    ).toThrow();
    s = answered();
    const key = Object.keys(s.reviews)[0];
    expect(() =>
      parsePracticeState({
        ...s,
        reviews: { ...s.reviews, [key]: { ...s.reviews[key], key: "other" } },
      }),
    ).toThrow();
  });
  it("bounds retained history while preserving calendar evidence", () => {
    let s = answered();
    for (let n = 0; n < 510; n++) {
      s = action(s, { type: "retry" });
      s = action(s, {
        type: "submit",
        value: getSessionStep(s.active!)!.turn!.accepted[0],
      });
    }
    expect(s.attempts).toHaveLength(500);
    expect(s.practiceDays).toEqual([day]);
    expect(parsePracticeState(s)).toEqual(s);
  });
  it("ignores empty, oversized, unsupported, stale, duplicate and backwards-day actions", () => {
    const s = started();
    for (const a of [
      { type: "submit", value: "" },
      { type: "draft", value: "x".repeat(501) },
      { type: "hint", level: 9 },
      { type: "modality", value: "other" },
      { type: "next" },
      { type: "retry" },
      { type: "assess", assessment: "met" },
      { type: "subtitles" },
    ])
      expect(action(s, a)).toBe(s);
    expect(action(s, { type: "draft", value: "x" }, "2026-10-29")).toBe(s);
    const a = answered();
    expect(action(a, { type: "submit", value: "x" })).toBe(a);
    expect(action(a, { type: "draft", value: "x" })).toBe(a);
    expect(
      apply(createPracticeState(), { type: "start", unitId: "missing" }, day),
    ).toEqual(createPracticeState());
    expect(
      apply(createPracticeState(), { type: "start", mode: "review" }, day),
    ).toEqual(createPracticeState());
    expect(
      apply(
        createPracticeState(),
        { type: "start", reviewKey: "missing" },
        day,
      ),
    ).toEqual(createPracticeState());
  });
});
