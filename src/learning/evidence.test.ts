import { describe, expect, it } from "vitest";
import { createInitialProgress } from "./engine";
import {
  applyEvidence,
  evidenceSlot,
  firstTryAlone,
  newAids,
  parseEvidenceState,
  type EvidenceEvent,
  type EvidenceState,
} from "./evidence";
import { parseProgress, serializeProgress } from "./storage";

const id = "career-2";
const at = (minute: number) =>
  `2026-12-26T10:${String(minute).padStart(2, "0")}:00.000Z`;
const answer = (
  ok: boolean | null,
  more: Partial<Extract<EvidenceEvent, { type: "answer" }>> = {},
): EvidenceEvent => ({ type: "answer", id, slot: "b0", ok, ...more });
const play = (...steps: [EvidenceEvent, number][]) =>
  steps.reduce<EvidenceState | undefined>(
    (state, [event, minute]) => applyEvidence(state, event, at(minute)),
    undefined,
  )!;
const entry = (state: EvidenceState) => state.items[id].b0;

describe("first tries", () => {
  it("keeps the first result when a question is corrected", () => {
    const state = play([answer(false), 1], [answer(true), 5]);
    expect(entry(state)).toEqual({
      first: { at: at(1), ok: false },
      // The answer had just been shown: put right, not remembered.
      last: { at: at(5), ok: true, soon: true },
      tries: 2,
    });
    expect(firstTryAlone(entry(state))).toBe(false);
  });
  it("counts one submission once, however often it is sent", () => {
    const once = play([answer(true), 1]);
    expect(applyEvidence(once, answer(true), at(1))).toBe(once);
    const twice = applyEvidence(once, answer(false), at(2));
    expect(applyEvidence(twice, answer(false), at(2))).toBe(twice);
  });
  it("takes the earlier try when another device comes online late", () => {
    const state = play([answer(true), 9], [answer(false), 3]);
    expect(entry(state).first).toEqual({ at: at(3), ok: false });
    expect(entry(state).last).toEqual({ at: at(9), ok: true });
  });
  it("remembers help seen before leaving, and clears it after the answer", () => {
    const [aid] = newAids(undefined, id, ["b0"], "text");
    let state = play([aid, 1]);
    // Reopening the app reads the same record.
    state = parseEvidenceState(JSON.parse(JSON.stringify(state)));
    expect(newAids(state, id, ["b0"], "text")).toEqual([]);
    state = applyEvidence(state, answer(true, { aids: ["early"] }), at(8));
    expect(entry(state).first).toEqual({
      at: at(8),
      ok: true,
      aids: ["early", "text"],
    });
    expect(firstTryAlone(entry(state))).toBe(false);
    state = applyEvidence(state, answer(true), at(9));
    expect(entry(state).last?.aids).toBeUndefined();
    expect(newAids(state, id, ["b0"], "text")).toEqual([]);
  });
  it("never takes the learner's own verdict for a checked answer", () => {
    const state = play([answer(null, { self: true }), 1]);
    expect(entry(state).first).toEqual({ at: at(1), ok: null, self: true });
    expect(firstTryAlone(entry(state))).toBe(false);
    expect(firstTryAlone(entry(play([answer(true), 1])))).toBe(true);
  });
  it("names questions, with the second situation apart", () => {
    expect(evidenceSlot("blind", 1)).toBe("b1");
    expect(evidenceSlot("pattern", 5, 1)).toBe("p5.1");
    expect(evidenceSlot("reader", 0)).toBe("q0");
  });
});

describe("the saved record", () => {
  it("is part of progress and optional", () => {
    const plain = createInitialProgress();
    expect(parseProgress(serializeProgress(plain)).evidence).toBeUndefined();
    const evidence = play([answer(false), 1], [answer(true), 2]);
    expect(
      parseProgress(serializeProgress({ ...plain, evidence })).evidence,
    ).toEqual(evidence);
  });
  it("drops retired content and rejects damaged entries", () => {
    const first = { at: at(1), ok: true };
    expect(
      parseEvidenceState({
        items: { "gone-1": { b0: { first } }, [id]: { b0: { first } } },
      }).items,
    ).toEqual({ [id]: { b0: { first } } });
    for (const slots of [
      { x9: { first } },
      { b0: { first: { at: "never", ok: true } } },
      { b0: { first: { at: at(1) } } },
      { b0: { last: first } },
      { b0: { first, tries: -1 } },
    ])
      expect(() => parseEvidenceState({ items: { [id]: slots } })).toThrow();
  });
});
