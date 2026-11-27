import { describe, expect, it } from "vitest";
import { practiceUnits } from "./content";
import {
  applyPracticeAction as act,
  createPracticeState,
  getDuePractice,
  getSessionStep,
  getRecommendedUnit,
  getPracticeSummary,
} from "./engine";
import { parsePracticeState } from "./state";
import type { PracticeAction, PracticeState } from "./types";

const day = "2026-10-30";
const start = (mode: "full" | "quick" = "quick") =>
  act(
    createPracticeState(),
    { type: "start", unitId: practiceUnits[0].id, mode, modality: "write" },
    day,
  );
const stepAction = (
  state: PracticeState,
  action: Record<string, unknown>,
  date = day,
) =>
  act(
    state,
    {
      sessionId: state.active!.id,
      stepId: getSessionStep(state.active!)!.id,
      ...action,
    } as PracticeAction,
    date,
  );
describe("practice evidence and sessions", () => {
  it("promotes the first independent success after guided practice and avoids same-day streak inflation", () => {
    const unit = practiceUnits[0];
    let s = act(
      createPracticeState(),
      { type: "start", unitId: unit.id, mode: "full", modality: "speak" },
      day,
    );
    while (!s.active!.complete) {
      const step = getSessionStep(s.active!)!;
      s = stepAction(
        s,
        step.kind === "listen"
          ? { type: "submit", value: unit.listen.answer }
          : { type: "submit", assessment: "met" },
      );
      s = stepAction(s, { type: "next" });
    }
    const phrase = unit.challenge.find((t) =>
      unit.guided.some((g) => g.phraseId === t.phraseId),
    )!.phraseId;
    const key = `speak:${phrase}`;
    expect(s.reviews[key]).toMatchObject({ streak: 1, due: "2026-10-31" });
    s = act(s, { type: "start", mode: "review", reviewKey: key }, day);
    s = stepAction(s, { type: "submit", assessment: "met" });
    expect(s.reviews[key].streak).toBe(1);
    s = stepAction(s, { type: "next" });
    s = act(s, { type: "start", mode: "review", reviewKey: key }, "2026-10-31");
    s = stepAction(s, { type: "submit", assessment: "met" }, "2026-10-31");
    expect(s.attempts.at(-1)?.retained).toBe(true);
    expect(parsePracticeState(s)).toEqual(s);
  });
  it("gives prompted review a next-day exit without upgrading independent evidence", () => {
    const unit = practiceUnits[0];
    let s = start("full");
    while (!s.active!.complete) {
      const step = getSessionStep(s.active!)!;
      s = stepAction(s, {
        type: "submit",
        value:
          step.kind === "listen" ? unit.listen.answer : step.turn!.accepted[0],
      });
      s = stepAction(s, { type: "next" });
    }
    const phrase = unit.guided.find(
      (t) => !unit.challenge.some((c) => c.phraseId === t.phraseId),
    )!.phraseId;
    const key = `write:${phrase}`;
    expect(s.reviews[key].due).toBe(day);
    s = act(s, { type: "start", mode: "review", reviewKey: key }, day);
    expect(s.active!.hintLevel).toBe(2);
    s = stepAction(s, {
      type: "submit",
      value: getSessionStep(s.active!)!.turn!.accepted[0],
    });
    expect(s.reviews[key]).toMatchObject({ streak: 0, due: "2026-10-31" });
    expect(s.attempts.at(-1)).toMatchObject({ hints: 2, retained: false });
  });
  it("caps same-day failed retries and schedules another opportunity tomorrow", () => {
    let s = stepAction(start(), { type: "modality", value: "speak" });
    for (let i = 0; i < 3; i++) {
      s = stepAction(s, { type: "submit", assessment: "retry" });
      if (i < 2) s = stepAction(s, { type: "retry" });
    }
    const review = Object.values(s.reviews)[0];
    expect(review).toMatchObject({ streak: 0, due: "2026-10-31" });
    expect(parsePracticeState(s)).toEqual(s);
  });
  it("honors an explicitly selected quick unit while default quick still chooses due work", () => {
    let s = start();
    s = stepAction(s, {
      type: "submit",
      value: getSessionStep(s.active!)!.turn!.accepted[0],
    });
    s = stepAction(s, { type: "next" });
    const due = getDuePractice(s, day)[0];
    expect(due).toBeTruthy();
    const selected = act(
      s,
      { type: "start", mode: "quick", unitId: practiceUnits[1].id },
      day,
    );
    expect(selected.active?.unitId).toBe(practiceUnits[1].id);
    expect(getSessionStep(selected.active!)?.kind).toBe("challenge");
    expect(act(s, { type: "start", mode: "quick" }, day).active?.unitId).toBe(
      due.unitId,
    );
    expect(
      act(
        s,
        {
          type: "start",
          mode: "review",
          unitId: practiceUnits[1].id,
          reviewKey: due.key,
        },
        day,
      ),
    ).toBe(s);
    expect(
      act(s, { type: "start", mode: "full", reviewKey: due.key }, day),
    ).toBe(s);
  });
  it("can revisit every due expression on the same day without revealing held-out transfer", () => {
    for (const unit of practiceUnits) {
      let s = act(
        createPracticeState(),
        { type: "start", mode: "full", unitId: unit.id, modality: "write" },
        day,
      );
      while (!s.active!.complete) {
        const step = getSessionStep(s.active!)!;
        s = stepAction(s, {
          type: "submit",
          value:
            step.kind === "listen"
              ? unit.listen.answer
              : step.turn!.accepted[0],
        });
        s = stepAction(s, { type: "next" });
      }
      for (const review of getDuePractice(s, day)) {
        const next = act(
          s,
          { type: "start", mode: "review", reviewKey: review.key },
          day,
        );
        expect(next).not.toBe(s);
        expect(getSessionStep(next.active!)?.kind).not.toBe("transfer");
        expect(getSessionStep(next.active!)?.phraseId).toBe(review.phraseId);
        if (getSessionStep(next.active!)?.kind === "guided")
          expect(next.active?.hintLevel).toBe(2);
        expect(parsePracticeState(next)).toEqual(next);
      }
    }
  });
  it("keeps answer exposure on a listening retry instead of marking it independent", () => {
    let s = start("full");
    const unit = practiceUnits[0];
    s = stepAction(s, {
      type: "submit",
      value: unit.listen.options.find((x) => x !== unit.listen.answer)!,
    });
    s = stepAction(s, { type: "retry" });
    s = stepAction(s, { type: "submit", value: unit.listen.answer });
    expect(s.attempts.at(-1)).toMatchObject({
      modality: "listen",
      hints: 2,
      success: true,
    });
    expect(
      Object.values(s.reviews).find((r) => r.modality === "listen")?.streak,
    ).toBe(0);
    expect(parsePracticeState(s)).toEqual(s);
  });
  it("opens a useful task, preserves an active run and rejects stale actions", () => {
    const s = start();
    expect(getSessionStep(s.active!)!.kind).toBe("challenge");
    expect(act(s, { type: "start", unitId: practiceUnits[1].id }, day)).toBe(s);
    expect(
      act(s, { type: "draft", sessionId: 99, stepId: "bad", value: "x" }, day),
    ).toBe(s);
  });
  it("records typed text as writing only and does not award speaking", () => {
    let s = start();
    const answer = getSessionStep(s.active!)!.turn!.accepted[0];
    s = stepAction(s, { type: "submit", value: answer });
    expect(s.attempts[0]).toMatchObject({
      modality: "write",
      hints: 0,
      source: "answer",
      success: true,
      retained: false,
    });
    expect(getPracticeSummary(s).spoken).toBe(0);
    expect(
      Object.values(s.reviews).find((r) => r.modality === "write")?.attempts,
    ).toBe(1);
    expect(
      Object.values(s.reviews).find((r) => r.modality === "speak")?.attempts,
    ).toBe(0);
  });
  it("preserves prompt use when retrying and accepts normalized alternatives", () => {
    let s = start();
    s = stepAction(s, { type: "hint", level: 2 });
    s = stepAction(s, {
      type: "submit",
      value: getSessionStep(s.active!)!.turn!.accepted[1].toUpperCase(),
    });
    expect(s.attempts[0].success).toBe(true);
    expect(s.attempts[0].hints).toBe(2);
    s = stepAction(s, { type: "retry" });
    expect(s.active!.hintLevel).toBe(2);
  });
  it("allows unmatched natural language without a false wrong-answer claim", () => {
    let s = stepAction(start(), {
      type: "submit",
      value: "Another perfectly possible way of saying it.",
    });
    expect(s.active!.feedback).toMatchObject({
      source: "unverified",
      success: null,
      needsAssessment: true,
    });
    expect(stepAction(s, { type: "next" })).toBe(s);
    s = stepAction(s, { type: "assess", assessment: "met" });
    expect(s.attempts.at(-1)).toMatchObject({
      source: "self",
      success: true,
      hints: 2,
    });
    s = stepAction(s, { type: "next" });
    expect(s.active!.complete).toBe(true);
  });
  it("requires an explicit self-check for speech and labels it honestly", () => {
    let s = stepAction(start(), { type: "modality", value: "speak" });
    expect(stepAction(s, { type: "submit" })).toBe(s);
    s = stepAction(s, { type: "submit", assessment: "met" });
    expect(s.attempts[0]).toMatchObject({
      modality: "speak",
      source: "self",
      success: true,
      hints: 0,
    });
  });
  it("subtitles distinguish reading from listening and failure remains due", () => {
    let s = start("full");
    s = stepAction(s, { type: "subtitles" });
    s = stepAction(s, {
      type: "submit",
      value: practiceUnits[0].listen.options.find(
        (x) => x !== practiceUnits[0].listen.answer,
      )!,
    });
    expect(s.attempts[0]).toMatchObject({
      modality: "read",
      success: false,
      hints: 2,
    });
    expect(getDuePractice(s, day)).toHaveLength(1);
  });
  it("uses held-out tasks only after a previous-day attempt and keeps review directional", () => {
    let s = start();
    s = stepAction(s, {
      type: "submit",
      value: getSessionStep(s.active!)!.turn!.accepted[0],
    });
    s = stepAction(s, { type: "next" });
    const card = Object.values(s.reviews).find((r) => r.modality === "write")!;
    expect(
      getDuePractice(s, day).every(
        (r) => r.modality === "speak" && r.attempts === 0,
      ),
    ).toBe(true);
    s = act(
      s,
      { type: "start", mode: "review", reviewKey: card.key },
      "2026-10-31",
    );
    expect(getSessionStep(s.active!)!.kind).toBe("transfer");
    s = stepAction(
      s,
      { type: "submit", value: getSessionStep(s.active!)!.turn!.accepted[0] },
      "2026-10-31",
    );
    expect(s.attempts.at(-1)).toMatchObject({
      retained: true,
      modality: "write",
    });
  });
  it("viewing content creates exposure only", () => {
    const s = act(
      createPracticeState(),
      { type: "expose", phraseId: practiceUnits[0].expressions[0].phraseId },
      day,
    );
    expect(Object.keys(s.exposures)).toHaveLength(1);
    expect(s.attempts).toEqual([]);
    expect(s.reviews).toEqual({});
  });
  it("round-trips every legal step and keeps completion on completion date", () => {
    let s = start("full");
    const unit = practiceUnits[0];
    while (!s.active!.complete) {
      const current = getSessionStep(s.active!)!;
      s = stepAction(s, { type: "draft", value: "draft" });
      expect(parsePracticeState(s)).toEqual(s);
      s = stepAction(
        s,
        {
          type: "submit",
          value:
            current.kind === "listen"
              ? unit.listen.answer
              : current.turn!.accepted[0],
        },
        "2026-10-31",
      );
      expect(parsePracticeState(s)).toEqual(s);
      s = stepAction(s, { type: "next" }, "2026-10-31");
      expect(parsePracticeState(s)).toEqual(s);
    }
    expect(s.completed[unit.id]).toBe("2026-10-31");
    expect(s.practiceDays).toEqual(["2026-10-31"]);
    expect(getRecommendedUnit(s).id).toBe(practiceUnits[1].id);
  });
  it("rejects malformed dates, injected task data and impossible speech claims", () => {
    const s = start();
    expect(act(s, { type: "expose", phraseId: "unknown" }, day)).toBe(s);
    expect(
      act(
        s,
        { type: "expose", phraseId: practiceUnits[0].expressions[0].phraseId },
        "2026-02-30",
      ),
    ).toBe(s);
    expect(() =>
      parsePracticeState({ ...s, active: { ...s.active, steps: [] } }),
    ).toThrow();
    expect(() =>
      parsePracticeState({
        ...s,
        attempts: [{ id: 1, modality: "speak", source: "answer" }],
      }),
    ).toThrow();
    expect(() =>
      parsePracticeState(JSON.parse('{"__proto__":{},"sequence":0}')),
    ).toThrow();
  });
});
