import type {
  HarborAction,
  HarborState,
  HarborRun,
  HarborEnemy,
  HarborEffect,
  HarborLane,
} from "./types";
import { matchesOrder, matchesAnswer } from "./content";
export const createHarborState = (): HarborState => ({
  sequence: 0,
  run: null,
  history: [],
  practiceDays: [],
});
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const validDay = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d + "T12:00:00Z")) &&
  new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
function start(state: HarborState, day: string): HarborState {
  if (
    !validDay(day) ||
    state.sequence >= 1000000 ||
    (state.run && state.run.phase !== "complete")
  )
    return state;
  const id = state.sequence + 1;
  const variant = (id - 1) % 4;
  return {
    ...state,
    sequence: id,
    run: {
      id,
      day,
      phase: "briefing",
      quantity: variant % 2 === 0 ? 2 : 3,
      gate:
        variant < 2
          ? variant === 0
            ? "left"
            : "right"
          : variant === 2
            ? "right"
            : "left",
      order: "",
      delivery: null,
      repaired: false,
      equipment: null,
      board: ["ranger", "mage", "frost"],
      wave: 1,
      tick: 0,
      hp: 70,
      maxHp: 100,
      enemies: [],
      spawned: 0,
      defeated: 0,
      leaks: 0,
      energy: 3,
      castAt: -10,
      effects: [],
      assisted: [],
      mistakes: 0,
      feedback: "",
      outcome: null,
      answer: "",
      spoken: false,
    },
  };
}
const wrong = (s: HarborState, message: string) => ({
  ...s,
  run: {
    ...s.run!,
    mistakes: Math.min(10000, s.run!.mistakes + 1),
    feedback: message,
  },
});
function battleTick(run: HarborRun): HarborRun {
  const tick = run.tick + 1;
  const total = 5 + run.wave * 2;
  let enemies = run.enemies.map((e) => ({
    ...e,
    position: e.position + (e.slow > 0 ? 8 : e.kind === "swift" ? 42 : 24),
    hp: Math.max(0, e.hp - (e.burn > 0 ? 3 : 0)),
    slow: Math.max(0, e.slow - 1),
    burn: Math.max(0, e.burn - 1),
  }));
  let spawned = run.spawned;
  const effects: HarborEffect[] = [];
  if (tick % 3 === 0 && spawned < total) {
    const kind =
      run.wave === 3 ? "armored" : run.wave === 2 ? "swift" : "slime";
    const maxHp = run.wave === 3 ? 110 : run.wave === 2 ? 48 : 32;
    const lane = (
      run.wave === 3 ? (run.gate === "left" ? 0 : 2) : spawned % 3
    ) as HarborLane;
    enemies = [
      ...enemies,
      {
        id: run.wave * 100 + spawned,
        kind,
        lane,
        hp: maxHp,
        maxHp,
        position: 0,
        slow: 0,
        burn: 0,
      },
    ];
    spawned++;
  }
  const damage = (
    target: HarborEnemy,
    amount: number,
    kind: HarborEffect["kind"],
    source: HarborLane,
  ) => {
    enemies = enemies.map((e) =>
      e.id === target.id
        ? {
            ...e,
            hp: Math.max(
              0,
              e.hp -
                (kind === "arrow" && e.kind === "armored"
                  ? Math.floor(amount / 2)
                  : amount),
            ),
          }
        : e,
    );
    effects.push({
      id: tick * 100 + effects.length,
      lane: target.lane,
      source,
      position: target.position,
      kind,
      damage: Math.min(
        kind === "arrow" && target.kind === "armored"
          ? Math.floor(amount / 2)
          : amount,
        target.hp,
      ),
    });
  };
  run.board.forEach((hero, lane) => {
    if (tick % (hero === "ranger" ? 2 : 3) !== 0) return;
    const living = enemies.filter((e) => e.hp > 0);
    const target = living
      .filter((e) => e.lane === lane)
      .sort((a, b) => b.position - a.position)[0];
    if (!target) return;
    if (hero === "ranger") {
      const targets =
        run.equipment === "multishot"
          ? living.filter(
              (e, i, a) => a.findIndex((t) => t.lane === e.lane) === i,
            )
          : [target];
      targets.forEach((e) =>
        damage(
          e,
          run.equipment === "multishot" ? 10 : 17,
          "arrow",
          lane as HarborLane,
        ),
      );
    } else if (hero === "mage") {
      const targets = living.filter(
        (e) =>
          e.lane === target.lane &&
          Math.abs(e.position - target.position) < 160,
      );
      targets.forEach((e) => damage(e, 13, "fire", lane as HarborLane));
      if (run.equipment === "burn")
        enemies = enemies.map((e) =>
          targets.some((t) => t.id === e.id) ? { ...e, burn: 6 } : e,
        );
    } else {
      const targets = run.equipment === "chain" ? living : [target];
      targets.forEach((e) =>
        damage(e, run.equipment === "chain" ? 4 : 7, "ice", lane as HarborLane),
      );
      enemies = enemies.map((e) =>
        targets.some((t) => t.id === e.id)
          ? { ...e, slow: run.equipment === "chain" ? 5 : 3 }
          : e,
      );
    }
  });
  const dead = enemies.filter((e) => e.hp <= 0).length;
  const escaped = enemies.filter((e) => e.hp > 0 && e.position >= 1000);
  escaped.forEach((e) =>
    effects.push({
      id: tick * 100 + effects.length,
      lane: e.lane,
      position: e.position,
      kind: "leak",
      source: null,
      damage: 12,
    }),
  );
  enemies = enemies.filter((e) => e.hp > 0 && e.position < 1000);
  const hp = Math.max(0, run.hp - escaped.length * 12);
  const finished = spawned === total && enemies.length === 0;
  const outcome =
    hp === 0 ? "defeat" : finished && run.wave === 3 ? "victory" : null;
  return {
    ...run,
    tick,
    hp,
    enemies,
    spawned: finished && !outcome ? 0 : spawned,
    wave: finished && !outcome ? run.wave + 1 : run.wave,
    defeated: run.defeated + dead,
    leaks: run.leaks + escaped.length,
    energy: Math.min(6, run.energy + (tick % 10 === 0 ? 1 : 0)),
    effects,
    outcome,
    phase: outcome ? "debrief" : "battle",
    feedback: outcome
      ? outcome === "victory"
        ? "灯塔守住了！你送来的维修包让防线恢复了。"
        : "防线失守了。回看漏怪的路线，调整阵容再试一次。"
      : finished
        ? "下一批敌人从海雾中出现。"
        : run.feedback,
  };
}
export function applyHarborAction(
  state: HarborState,
  action: HarborAction,
  day = today(),
): HarborState {
  if (action.type === "start") return start(state, day);
  const r = state.run;
  if (!r || action.runId !== r.id) return state;
  const set = (changes: Partial<HarborRun>): HarborState => ({
    ...state,
    run: { ...r, ...changes },
  });
  switch (action.type) {
    case "retry":
      if (
        r.phase !== "debrief" ||
        r.outcome !== "defeat" ||
        !r.equipment ||
        state.sequence >= 1000000
      )
        return state;
      return {
        ...state,
        sequence: state.sequence + 1,
        run: {
          ...r,
          id: state.sequence + 1,
          phase: "equipment",
          equipment: null,
          wave: 1,
          tick: 0,
          hp: 100,
          enemies: [],
          spawned: 0,
          defeated: 0,
          leaks: 0,
          energy: 3,
          castAt: -10,
          effects: [],
          outcome: null,
          answer: "",
          spoken: false,
          feedback: "维修包和交付记录保留。调整装备与站位，再试一次。",
          battleAttempts: [
            ...(r.battleAttempts ?? []),
            {
              equipment: r.equipment,
              outcome: r.outcome,
              hp: r.hp,
              leaks: r.leaks,
            },
          ].slice(-20),
        },
      };
    case "hint":
      return r.assisted.includes(r.phase)
        ? state
        : set({ assisted: [...r.assisted, r.phase] });
    case "briefing":
      if (r.phase !== "briefing") return state;
      return action.quantity === r.quantity && action.gate === r.gate
        ? set({ phase: "order", feedback: "" })
        : wrong(state, "再听一次：注意数量，以及 left / right。选错可以修正。");
    case "order":
      if (
        r.phase !== "order" ||
        typeof action.value !== "string" ||
        action.value.length > 500
      )
        return state;
      return matchesOrder(action.value, r.quantity)
        ? set({ order: action.value.trim(), phase: "delivery", feedback: "" })
        : wrong(
            state,
            "暂未匹配这章的练习句。请核对数量和 repair kits；其他说法也可能正确，可以查看参考。",
          );
    case "deliver":
      if (r.phase !== "delivery") return state;
      return action.gate === r.gate
        ? set({
            delivery: action.gate,
            repaired: true,
            hp: 100,
            phase: "equipment",
            feedback: "维修包送达，受损的防线恢复了30点生命。",
          })
        : wrong(
            state,
            "这道门暂时不需要维修包。听听伙伴说的是哪一边，再送一次。",
          );
    case "equip":
      return r.phase === "equipment" &&
        ["multishot", "burn", "chain"].includes(action.equipment)
        ? set({
            equipment: action.equipment,
            phase: "battle",
            feedback: "先点一名英雄，再点另一名英雄换位。留意每波敌情。",
          })
        : state;
    case "move":
      if (
        r.phase !== "battle" ||
        !Number.isInteger(action.from) ||
        !Number.isInteger(action.to) ||
        action.from < 0 ||
        action.from > 2 ||
        action.to < 0 ||
        action.to > 2
      )
        return state;
      return set({
        board: r.board.map((h, i) =>
          i === action.from
            ? r.board[action.to]
            : i === action.to
              ? r.board[action.from]
              : h,
        ),
      });
    case "tick":
      return r.phase === "battle" && action.tick === r.tick
        ? { ...state, run: battleTick(r) }
        : state;
    case "cast": {
      if (
        r.phase !== "battle" ||
        r.energy < 2 ||
        r.tick - r.castAt < 4 ||
        ![0, 1, 2].includes(action.lane)
      )
        return state;
      const targets = r.enemies.filter((e) => e.lane === action.lane);
      if (!targets.length) return state;
      const dead = targets.filter((e) => e.hp <= 30).length;
      return set({
        energy: r.energy - 2,
        castAt: r.tick,
        defeated: r.defeated + dead,
        enemies: r.enemies
          .map((e) =>
            e.lane === action.lane ? { ...e, hp: Math.max(0, e.hp - 30) } : e,
          )
          .filter((e) => e.hp > 0),
        effects: targets.map((e, i) => ({
          id: r.tick * 1000 + i,
          lane: e.lane,
          position: e.position,
          kind: "strike",
          source: null,
          damage: Math.min(30, e.hp),
        })),
        feedback: "集中火力命中所选路线。",
      });
    }
    case "answer":
      if (
        r.phase !== "debrief" ||
        typeof action.value !== "string" ||
        action.value.length > 500
      )
        return state;
      return matchesAnswer(action.value, r)
        ? set({
            answer: action.value.trim(),
            feedback: "回应已记录。你可以换成自己的信息再说一次。",
          })
        : wrong(
            state,
            "这章核对的是数量和交付地点。可查看参考；未匹配不代表你的英语错误。",
          );
    case "spoken":
      return r.phase === "debrief" && typeof action.value === "boolean"
        ? set({ spoken: action.value })
        : state;
    case "finish":
      if (!validDay(day)) return state;
      if (r.phase !== "debrief" || !r.answer || !r.equipment || !r.outcome)
        return state;
      return {
        ...state,
        run: { ...r, phase: "complete" },
        practiceDays: [
          ...new Set([
            ...(state.practiceDays ?? state.history.map((h) => h.day)),
            day,
          ]),
        ].sort(),
        history: [
          ...state.history,
          {
            runId: r.id,
            day,
            quantity: r.quantity,
            gate: r.gate,
            equipment: r.equipment,
            outcome: r.outcome,
            hp: r.hp,
            assisted: r.assisted.length > 0,
            spoken: r.spoken,
          },
        ].slice(-50),
      };
  }
}
