import type { HarborState } from "./types";
const invalid = () => {
  throw new Error("海港章节存档格式无效，原记录未被修改。");
};
const rec = (v: unknown): v is Record<string, unknown> =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.keys(v).every(
    (k) => !["__proto__", "constructor", "prototype"].includes(k),
  );
const num = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const str = (v: unknown, max = 500) => typeof v === "string" && v.length <= max;
const one = (v: unknown, a: unknown[]) => a.includes(v);
const date = (v: unknown) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v + "T12:00:00Z")) &&
  new Date(v + "T12:00:00Z").toISOString().slice(0, 10) === v;
const phase = [
  "briefing",
  "order",
  "delivery",
  "equipment",
  "battle",
  "debrief",
  "complete",
];
const equipment = ["multishot", "burn", "chain"];
export function parseHarborState(value: unknown): HarborState {
  if (
    !rec(value) ||
    !num(value.sequence, 0, 1000000) ||
    !Array.isArray(value.history) ||
    value.history.length > 50
  )
    return invalid();
  if (
    value.practiceDays !== undefined &&
    (!Array.isArray(value.practiceDays) ||
      value.practiceDays.length > 20000 ||
      new Set(value.practiceDays).size !== value.practiceDays.length ||
      !value.practiceDays.every(date))
  )
    return invalid();
  const ids = new Set<number>();
  for (const h of value.history) {
    if (
      !rec(h) ||
      !num(h.runId, 1, value.sequence as number) ||
      ids.has(h.runId as number) ||
      !date(h.day) ||
      (Array.isArray(value.practiceDays) &&
        !value.practiceDays.includes(h.day)) ||
      !one(h.quantity, [2, 3]) ||
      !one(h.gate, ["left", "right"]) ||
      !one(h.equipment, equipment) ||
      !one(h.outcome, ["victory", "defeat"]) ||
      !num(h.hp, 0, 100) ||
      typeof h.assisted !== "boolean" ||
      typeof h.spoken !== "boolean" ||
      (h.outcome === "defeat" && h.hp !== 0) ||
      (h.outcome === "victory" && h.hp === 0)
    )
      return invalid();
    ids.add(h.runId as number);
  }
  if ((value.sequence === 0) !== (value.run === null)) return invalid();
  if (value.run !== null) {
    const r = value.run;
    if (
      !rec(r) ||
      r.id !== value.sequence ||
      !num(r.id, 1, 1000000) ||
      !date(r.day) ||
      !one(r.phase, phase) ||
      !one(r.quantity, [2, 3]) ||
      !one(r.gate, ["left", "right"]) ||
      !str(r.order) ||
      !one(r.delivery, [null, "left", "right"]) ||
      typeof r.repaired !== "boolean" ||
      !one(r.equipment, [null, ...equipment]) ||
      !Array.isArray(r.board) ||
      r.board.length !== 3 ||
      new Set(r.board).size !== 3 ||
      !r.board.every((h) => one(h, ["ranger", "mage", "frost"])) ||
      !num(r.wave, 1, 3) ||
      !num(r.tick, 0, 100000) ||
      !num(r.hp, 0, 100) ||
      r.maxHp !== 100 ||
      !num(r.spawned, 0, 11) ||
      !num(r.defeated, 0, 100) ||
      !num(r.leaks, 0, 100) ||
      !num(r.energy, 0, 6) ||
      !num(r.castAt, -10, r.tick as number) ||
      !num(r.mistakes, 0, 10000) ||
      !str(r.feedback) ||
      !str(r.answer) ||
      typeof r.spoken !== "boolean" ||
      !one(r.outcome, [null, "victory", "defeat"]) ||
      !Array.isArray(r.assisted) ||
      r.assisted.length > 7 ||
      new Set(r.assisted).size !== r.assisted.length ||
      !r.assisted.every((p) => one(p, phase))
    )
      return invalid();
    if (
      !Array.isArray(r.enemies) ||
      r.enemies.length > 11 ||
      new Set(r.enemies.map((e) => (rec(e) ? e.id : null))).size !==
        r.enemies.length
    )
      return invalid();
    for (const e of r.enemies) {
      if (
        !rec(e) ||
        !num(e.id, 100, 310) ||
        !one(e.lane, [0, 1, 2]) ||
        !one(e.kind, ["slime", "swift", "armored"]) ||
        !num(e.hp, 1, 110) ||
        !num(e.maxHp, 32, 110) ||
        (e.hp as number) > (e.maxHp as number) ||
        !num(e.position, 0, 999) ||
        !num(e.slow, 0, 5) ||
        !num(e.burn, 0, 6)
      )
        return invalid();
    }
    if (!Array.isArray(r.effects) || r.effects.length > 100) return invalid();
    for (const e of r.effects) {
      if (
        !rec(e) ||
        !num(e.id, 0, 100000000) ||
        !one(e.lane, [0, 1, 2]) ||
        !one(e.kind, ["arrow", "fire", "ice", "strike", "leak"]) ||
        !num(e.position, 0, 1100) ||
        !one(e.source, [null, 0, 1, 2]) ||
        !num(e.damage, 0, 110)
      )
        return invalid();
    }
    if (
      r.battleAttempts !== undefined &&
      (!Array.isArray(r.battleAttempts) ||
        r.battleAttempts.length > 20 ||
        !r.battleAttempts.every(
          (a) =>
            rec(a) &&
            one(a.equipment, equipment) &&
            one(a.outcome, ["victory", "defeat"]) &&
            num(a.hp, 0, 100) &&
            num(a.leaks, 0, 100) &&
            (a.outcome !== "defeat" || a.hp === 0),
        ))
    )
      return invalid();
    const step = phase.indexOf(r.phase as string);
    const previousSpawns = r.wave === 1 ? 0 : r.wave === 2 ? 7 : 16;
    if (
      (r.spawned as number) > 5 + (r.wave as number) * 2 ||
      (r.enemies as unknown[]).length > (r.spawned as number) ||
      (r.defeated as number) + (r.leaks as number) >
        previousSpawns + (r.spawned as number)
    )
      return invalid();
    for (const e of r.enemies as Record<string, unknown>[]) {
      if (
        Math.floor((e.id as number) / 100) !== r.wave ||
        e.kind !==
          (r.wave === 1 ? "slime" : r.wave === 2 ? "swift" : "armored") ||
        e.maxHp !== (r.wave === 1 ? 32 : r.wave === 2 ? 48 : 110)
      )
        return invalid();
    }
    if (
      (step < 4 &&
        (r.tick !== 0 ||
          r.wave !== 1 ||
          r.spawned !== 0 ||
          (r.enemies as unknown[]).length !== 0 ||
          r.defeated !== 0 ||
          r.leaks !== 0)) ||
      (r.outcome === "victory" &&
        ((r.enemies as unknown[]).length !== 0 || r.spawned !== 11))
    )
      return invalid();
    if (
      (step >= 2 && !r.order) ||
      (step >= 3 && (!r.repaired || r.delivery !== r.gate)) ||
      (step >= 4 && !r.equipment) ||
      (step < 5 && r.outcome !== null) ||
      (step >= 5 && !r.outcome) ||
      (r.outcome === "defeat" && r.hp !== 0) ||
      (r.outcome === "victory" && (r.hp === 0 || r.wave !== 3)) ||
      (r.phase === "complete" && (!r.answer || !ids.has(r.id as number))) ||
      (r.phase !== "complete" && ids.has(r.id as number))
    )
      return invalid();
  }
  return structuredClone(value) as unknown as HarborState;
}
