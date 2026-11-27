import { describe, it, expect } from "vitest";
import { createHarborState, applyHarborAction } from "./engine";
import { parseHarborState } from "./state";
import type { HarborEquipment, HarborState } from "./types";
const day = "2026-10-29";
function ready(equipment: HarborEquipment = "multishot") {
  let s = applyHarborAction(createHarborState(), { type: "start" }, day);
  const id = s.run!.id;
  s = applyHarborAction(
    s,
    { type: "briefing", runId: id, quantity: 2, gate: "left" },
    day,
  );
  s = applyHarborAction(
    s,
    { type: "order", runId: id, value: "I'd like two repair kits, please." },
    day,
  );
  s = applyHarborAction(s, { type: "deliver", runId: id, gate: "left" }, day);
  return applyHarborAction(s, { type: "equip", runId: id, equipment }, day);
}
function fight(s: HarborState) {
  for (let i = 0; i < 400 && s.run!.phase === "battle"; i++) {
    const r = s.run!;
    if (r.wave === 3 && r.board[0] !== "mage")
      s = applyHarborAction(
        s,
        { type: "move", runId: r.id, from: r.board.indexOf("mage"), to: 0 },
        day,
      );
    s = applyHarborAction(s, { type: "tick", runId: r.id, tick: r.tick }, day);
    if (s.run!.enemies.length && s.run!.energy >= 2)
      s = applyHarborAction(
        s,
        { type: "cast", runId: r.id, lane: s.run!.enemies[0].lane },
        day,
      );
  }
  return s;
}
describe("harbor chapter", () => {
  it("validates listening, order and actual gate repair with correction", () => {
    let s = applyHarborAction(createHarborState(), { type: "start" }, day);
    const id = s.run!.id;
    s = applyHarborAction(s, {
      type: "briefing",
      runId: id,
      quantity: 3,
      gate: "right",
    });
    expect(s.run!.phase).toBe("briefing");
    s = applyHarborAction(s, {
      type: "briefing",
      runId: id,
      quantity: 2,
      gate: "left",
    });
    s = applyHarborAction(s, {
      type: "order",
      runId: id,
      value: "three apples",
    });
    expect(s.run!.phase).toBe("order");
    s = applyHarborAction(s, {
      type: "order",
      runId: id,
      value: "Can I have two repair kits, please?",
    });
    s = applyHarborAction(s, { type: "deliver", runId: id, gate: "right" });
    expect(s.run!.repaired).toBe(false);
    s = applyHarborAction(s, { type: "deliver", runId: id, gate: "left" });
    expect(s.run!.hp).toBe(100);
    expect(s.run!.repaired).toBe(true);
  });
  for (const equipment of ["multishot", "burn", "chain"] as const)
    it(`finishes a real 3-wave ${equipment} battle and roundtrips`, () => {
      let s = ready(equipment);
      expect(s.run!.phase).toBe("battle");
      s = fight(s);
      expect(s.run!.phase).toBe("debrief");
      expect(s.run!.wave).toBe(3);
      expect(s.run!.defeated).toBeGreaterThan(0);
      expect(s.run!.outcome).toBe("victory");
      expect(parseHarborState(JSON.parse(JSON.stringify(s)))).toEqual(s);
      s = applyHarborAction(s, {
        type: "answer",
        runId: s.run!.id,
        value: "Two repair kits for the left gate.",
      });
      s = applyHarborAction(s, { type: "finish", runId: s.run!.id }, day);
      expect(s.history).toHaveLength(1);
      expect(
        applyHarborAction(s, { type: "finish", runId: s.run!.id }, day),
      ).toEqual(s);
      const next = applyHarborAction(s, { type: "start" }, "2026-10-30");
      expect(next.run!.quantity).toBe(3);
      expect(next.run!.gate).toBe("right");
    });
  it("rejects stale ticks, invalid moves and wrong run IDs immutably", () => {
    const s = ready();
    const snapshot = JSON.stringify(s);
    expect(applyHarborAction(s, { type: "tick", runId: 999, tick: 0 })).toEqual(
      s,
    );
    expect(
      applyHarborAction(s, { type: "move", runId: s.run!.id, from: -1, to: 0 }),
    ).toEqual(s);
    const tick = applyHarborAction(s, {
      type: "tick",
      runId: s.run!.id,
      tick: 0,
    });
    expect(
      applyHarborAction(tick, { type: "tick", runId: s.run!.id, tick: 0 }),
    ).toEqual(tick);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
  it("rejects corrupt state instead of resetting records", () => {
    expect(() =>
      parseHarborState({ sequence: 0, run: null, history: [] }),
    ).not.toThrow();
    expect(() =>
      parseHarborState({ ...ready(), run: { ...ready().run, hp: 9999 } }),
    ).toThrow();
    expect(() =>
      parseHarborState({ sequence: -1, run: null, history: [] }),
    ).toThrow();
  });
});
it("fixed formation really loses, while responding to armor wins", () => {
  let idle = ready("multishot");
  for (let i = 0; i < 400 && idle.run!.phase === "battle"; i++) {
    idle = applyHarborAction(
      idle,
      { type: "tick", runId: idle.run!.id, tick: idle.run!.tick },
      day,
    );
    expect(() => parseHarborState(idle)).not.toThrow();
  }
  expect(idle.run!.outcome).toBe("defeat");
  expect(idle.run!.leaks).toBeGreaterThan(0);
  expect(fight(ready("multishot")).run!.outcome).toBe("victory");
});
it("records completion day, assistance and speaking without awarding fake scores", () => {
  let s = ready();
  s = applyHarborAction(s, { type: "hint", runId: s.run!.id });
  expect(applyHarborAction(s, { type: "hint", runId: s.run!.id })).toEqual(s);
  s = fight(s);
  s = applyHarborAction(s, {
    type: "answer",
    runId: s.run!.id,
    value: "the left gate",
  });
  expect(s.run!.answer).toBe("");
  s = applyHarborAction(s, {
    type: "answer",
    runId: s.run!.id,
    value: "Two repair kits for the left gate.",
  });
  s = applyHarborAction(s, { type: "spoken", runId: s.run!.id, value: true });
  expect(
    applyHarborAction(s, { type: "finish", runId: s.run!.id }, "not-a-date"),
  ).toEqual(s);
  s = applyHarborAction(s, { type: "finish", runId: s.run!.id }, "2026-10-30");
  expect(s.history[0]).toMatchObject({
    day: "2026-10-30",
    assisted: true,
    spoken: true,
  });
  expect(parseHarborState(s)).toEqual(s);
});
it("rejects actions outside their phase and does not replace unfinished progress", () => {
  const s = ready();
  const id = s.run!.id;
  for (const action of [
    { type: "start" },
    { type: "order", runId: id, value: "x" },
    { type: "briefing", runId: id, quantity: 2, gate: "left" },
    { type: "deliver", runId: id, gate: "left" },
    { type: "equip", runId: id, equipment: "chain" },
    { type: "answer", runId: id, value: "x" },
    { type: "finish", runId: id },
    { type: "spoken", runId: id, value: true },
    { type: "cast", runId: id, lane: 0 },
  ] as const)
    expect(applyHarborAction(s, action)).toEqual(s);
  expect(
    applyHarborAction(createHarborState(), { type: "start" }, "2026-02-30"),
  ).toEqual(createHarborState());
});
it("preserves distinct combat effects and rejects corrupt nested fields", () => {
  const effects = new Set<string>();
  for (const item of ["multishot", "burn", "chain"] as const) {
    let s = ready(item);
    for (let i = 0; i < 20; i++) {
      s = applyHarborAction(s, {
        type: "tick",
        runId: s.run!.id,
        tick: s.run!.tick,
      });
      s.run!.effects.forEach((e) => effects.add(e.kind));
      expect(parseHarborState(s)).toEqual(s);
    }
  }
  expect([...effects]).toEqual(
    expect.arrayContaining(["arrow", "fire", "ice"]),
  );
  const s = ready();
  for (const patch of [
    { board: ["ranger", "ranger", "mage"] },
    { wave: 4 },
    { tick: -1 },
    { phase: "complete" },
    { assisted: ["bad"] },
    { effects: [{ id: 0, lane: 7, kind: "ice", damage: 1 }] },
    {
      enemies: [
        {
          id: 100,
          lane: 0,
          kind: "slime",
          hp: 1000,
          maxHp: 110,
          position: 10,
          slow: 0,
          burn: 0,
        },
      ],
    },
    { repaired: false },
    { order: "" },
  ])
    expect(() =>
      parseHarborState({ ...s, run: { ...s.run, ...patch } }),
    ).toThrow();
});
it("retries an actual defeat without an English gate and keeps failure evidence", () => {
  let s = ready();
  for (let i = 0; i < 400 && s.run!.phase === "battle"; i++)
    s = applyHarborAction(s, {
      type: "tick",
      runId: s.run!.id,
      tick: s.run!.tick,
    });
  expect(s.run!.outcome).toBe("defeat");
  const oldId = s.run!.id;
  s = applyHarborAction(s, { type: "retry", runId: oldId });
  expect(s.run!.phase).toBe("equipment");
  expect(s.run!.hp).toBe(100);
  expect(s.run!.id).toBeGreaterThan(oldId);
  expect(s.run!.order).not.toBe("");
  expect(s.run!.battleAttempts).toHaveLength(1);
  expect(s.history).toHaveLength(0);
  expect(s.practiceDays).toEqual([]);
  expect(parseHarborState(s)).toEqual(s);
  expect(applyHarborAction(s, { type: "tick", runId: oldId, tick: 0 })).toEqual(
    s,
  );
});
