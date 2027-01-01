/** The very answers of the report on 0.51.0. */
import { describe, expect, it } from "vitest";
import {
  conversationScenarios,
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import type {
  ScenarioId,
  Slots,
  VariantId,
} from "../conversation/content-types";
import { createInitialProgress } from "../learning/engine";
import {
  applyEvidence,
  drillResult,
  drillText,
  isRemembered,
  parseEvidenceState,
  STANDINGS,
  standingOf,
  type EvidenceEvent,
  type EvidenceState,
} from "../learning/evidence";
import { checkPattern, contradiction } from "../listen/answers";
import { scriptReport } from "../scripts/report";
import { answerChallenge, applyChallenge, challengeTasks } from "./challenge";
import { checkPromise } from "./directions";
import { grammarSlip } from "./grammar";
import { growthReport } from "./growth";
import { checkInvite } from "./invite-check";
import { progressMoment } from "./moment";
import { checkNegotiation } from "./negotiate-check";
import { applyRoute, routeKept, routeResults, routeSteps } from "./route";
import { claimOf, stanceOf } from "./stance";
import { talkTyped } from "./talk-typed";
import { ruleOf } from "./talk-twist";

const ID = "city-9";
const at = (day: number, hour = 12, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
type Step = [string, string, boolean | null, object?];
const play = (...steps: Step[]) =>
  steps.reduce<EvidenceState | undefined>(
    (state, [slot, when, ok, more]) =>
      applyEvidence(
        state,
        { type: "answer", id: ID, slot, ok, ...more } as EvidenceEvent,
        when,
      ),
    undefined,
  )!;
const item = (state: EvidenceState, today = "2026-12-31") =>
  growthReport({ ...createInitialProgress(), evidence: state }, today, "all")
    .items[0];

describe("where a question stands", () => {
  it("01: a reference read on a visit that ended counts as help on the next", () => {
    const peeked = applyEvidence(
      undefined,
      { type: "aid", id: ID, slot: "p5", aid: "answer" },
      at(30, 9),
    );
    const state = applyEvidence(
      peeked,
      { type: "answer", id: ID, slot: "p5", ok: true },
      at(30, 9, 1),
    );
    expect(standingOf(state.items[ID].p5)).toBe("copied");
    expect(
      progressMoment(
        { ...createInitialProgress(), evidence: state },
        "2026-12-30",
      ),
    ).toBe("");
    // Judged on the same visit, the answer stays the learner's own.
    const judged = applyEvidence(
      peeked,
      { type: "answer", id: ID, slot: "p5", ok: null, self: true, own: true },
      at(30, 9, 1),
    );
    expect(standingOf(judged.items[ID].p5)).toBe("self");
  });
  it("06: the numbers of a drill are all of its questions", () => {
    const state = play(
      ["d0", at(30, 9), true],
      ["d1", at(30, 9), false],
      ["d1", at(30, 10), null, { self: true, aids: ["answer"] }],
      ["d2", at(30, 9), false],
      ["d2", at(30, 10), true, { aids: ["hint"] }],
    );
    const result = drillResult(state, ID, "dictation", 3)!;
    expect(Object.values(result.counts).reduce((a, b) => a + b)).toBe(3);
    expect(drillText(result)).toBe(
      "第一次答对 1/3，按提示改对 1 题，后来自己判断会了 1 题",
    );
  });
  it("07: every page takes its words from one list", () => {
    const state = play(["p1", at(30, 9), false], ["p1", at(30, 10), true]);
    expect(STANDINGS[standingOf(state.items[ID].p1)]).toBe("看过答案后答对");
    expect(item(state).result).toBe("第一次没答对，已订正（看过答案后答对）");
  });
  it("10 and 11: says how it was done, and after how long", () => {
    const quarter = play(
      ["p0", at(29, 23, 49), false],
      ["p0", at(30, 0, 5), true],
    );
    expect(isRemembered(quarter.items[ID].p0)).toBe(false);
    expect(item(quarter).state).toBe(
      "没看答案就做对了，但离上次不到 6 小时，过一晚再独立做对一次才算记住",
    );
    const next = play(["p0", at(29, 9), false], ["p0", at(30, 9), true]);
    expect(item(next).state).toBe("第二天也能独立做对");
    expect(
      progressMoment(
        { ...createInitialProgress(), evidence: next },
        "2026-12-30",
      ),
    ).toContain("听完自己排对了");
    const written = play(["p1", at(26, 9), false], ["p1", at(30, 9), true]);
    expect(item(written).state).toBe("隔了 4 天也能独立做对");
    expect(
      progressMoment(
        { ...createInitialProgress(), evidence: written },
        "2026-12-30",
      ),
    ).toContain("自己写对了");
  });
  it("12: tells what was checked before from what was judged now", () => {
    const state = play(
      ["p1", at(28), false],
      ["p1", at(29), true],
      ["p1", at(30), null, { self: true }],
    );
    expect(item(state).result).toContain("已订正");
    expect(item(state).state).toBe(
      "以前核对答对过，这次是你自己判断，没有再核对",
    );
  });
  it("13: keeps that only the gaps were right", () => {
    const state = play(
      ["d0", at(30), true, { loose: true }],
      ["d1", at(30), true],
      ["d2", at(30), true],
    );
    expect(parseEvidenceState(JSON.parse(JSON.stringify(state)))).toEqual(
      state,
    );
    expect(drillText(drillResult(state, ID, "dictation", 3)!)).toBe(
      "第一次答对 3/3。有 1 句空格填对了，整句和原文有差异",
    );
  });
});

/** One answer of a dialogue, judged as on its page. */
function say(
  scene: ScenarioId,
  variant: VariantId,
  node: string,
  slots: Slots,
  choice: string,
  text: string,
) {
  const turn = getConversationTurn(scene, variant, node, slots)!;
  const picked = turn.choices.find(({ id }) => id === choice)!;
  return talkTyped(
    picked.accepted,
    turn.choices
      .filter((other) => other !== picked)
      .flatMap(({ accepted }) => accepted),
    text,
    {
      scene,
      slots: { ...slots, ...picked.updates },
      updates: picked.updates,
      partner: turn.partner,
    },
  );
}
const table = {
  people: "three",
  seating: "inside",
  meal: "vegetable rice",
  diet: "no nuts",
};

describe("what is meant and what is ruled out", () => {
  it.each([
    ["Orange juice, not water, please.", "water", "no"],
    ["Orange juice, not water, please.", "orange juice", "yes"],
    ["I'd like water rather than juice.", "juice", "no"],
    ["Not water but juice.", "water", "no"],
    ["Is the soup dairy-free?", "dairy", "no"],
    ["I'm allergic to nuts.", "nuts", "no"],
    ["I'd love to come, but I can't.", "come", "both"],
    ["It's cold, isn't it?", "cold", "yes"],
    ["No, I'd like water.", "water", "yes"],
    ["Don't forget the tickets.", "tickets", "yes"],
  ])("%s · %s is %s", (text, word, stance) =>
    expect(stanceOf(text, word)).toBe(stance),
  );
  it("keeps a claim that is made with not", () => {
    expect(claimOf("No nuts, please.")).toContain("nuts");
    expect(claimOf("I don't want to sit outside.")).toContain("outside");
    expect(claimOf("By Saturday, not Friday.")).not.toContain("Friday");
  });
  it("03: the drink that was chosen", () => {
    const drink = (choice: string, text: string) =>
      say("restaurant", "baseline", "adjust", table, choice, text).outcome;
    expect(drink("water", "Orange juice, not water, please.")).toBe("fix");
    expect(drink("water", "Water, not orange juice, please.")).toBe("right");
    expect(drink("juice", "Orange juice, not water, please.")).toBe("right");
    expect(drink("juice", "Water, not orange juice, please.")).toBe("fix");
  });
  it("04 and 05: diet, people, seats, dish and drink one by one", () => {
    const order = (text: string) =>
      say(
        "restaurant",
        "baseline",
        "confirm",
        { ...table, drink: "water" },
        "confirm",
        text,
      );
    expect(order("That's correct. No nuts, please.").outcome).not.toBe("fix");
    expect(order("That's correct. With nuts, please.")).toMatchObject({
      outcome: "fix",
      message: expect.stringContaining("忌口说反了"),
    });
    const all = order(
      "Yes, a table for five outside, plain soup and orange juice.",
    ).message;
    for (const part of ["人数", "座位", "菜", "饮料"])
      expect(all).toContain(`${part}不对`);
  });
  it("05: practised again, a sentence has the same rule", () => {
    const { nodeId, slots } = createConversationContext("hotel", "followup");
    const turn = getConversationTurn("hotel", "followup", nodeId, slots)!;
    const rule = ruleOf(turn.partner, turn.choices[0].accepted[0])!;
    const again = (text: string) =>
      talkTyped(rule.accepted, rule.others, text, rule.context);
    expect(
      again("I have a booking for two nights, starting today.").message,
    ).toContain("晚数不对");
    expect(again(turn.choices[0].accepted[0]).outcome).toBe("right");
    for (const { id } of conversationScenarios) {
      const start = createConversationContext(id, "practice");
      const first = getConversationTurn(
        id,
        "practice",
        start.nodeId,
        start.slots,
      )!;
      expect(
        ruleOf(first.partner, first.choices[0].accepted[0]),
        id,
      ).not.toBeNull();
    }
  });
  it("22 and 23: natural ways of asking, and numbers said back", () => {
    const four = { people: "four", seating: "inside" };
    for (const text of [
      "Could you check if the tomato soup is dairy-free?",
      "Does the tomato soup contain any dairy?",
      "I'm allergic to dairy. Can I have the tomato soup?",
    ])
      expect(
        say("restaurant", "followup", "menu", four, "second-meal", text)
          .outcome,
        text,
      ).not.toBe("fix");
    expect(
      say(
        "restaurant",
        "baseline",
        "menu",
        { people: "three", seating: "inside" },
        "first-meal",
        "I can't eat nuts. Does the vegetable rice contain any nuts?",
      ).outcome,
    ).not.toBe("fix");
    const wait = (text: string) =>
      say(
        "restaurant",
        "baseline",
        "wait",
        { people: "three", seating: "outside" },
        "wait",
        text,
      );
    expect(wait("We can wait fifty minutes.").message).toContain(
      "20 分钟，你写的是 50 分钟",
    );
    expect(wait("We can wait twenty minutes.").outcome).not.toBe("fix");
    expect(
      say(
        "hotel",
        "followup",
        "need",
        {},
        "reserved",
        "I have a reservation for four nights starting tonight.",
      ).outcome,
    ).toBe("right");
  });
  it("20 and 21: the window, not the door", () => {
    const seat = "Her seat is next to the window. She likes it.";
    expect(
      contradiction(seat, "She sits by the window, not by the door."),
    ).toBeNull();
    expect(
      contradiction(seat, "She sits by the door, not by the window."),
    ).not.toBeNull();
    expect(
      contradiction(
        "Could we talk before lunch?",
        "Could we talk not after lunch but before lunch?",
      ),
    ).toBeNull();
    expect(
      contradiction(
        "Could we talk before lunch?",
        "Could we talk not before lunch but after lunch?",
      ),
    ).not.toBeNull();
  });
  it("20: two opposite things in one reference are both right", () => {
    const dogs = "A big dog gets two cups of food. A small dog gets one cup.";
    expect(contradiction(dogs, dogs)).toBeNull();
    expect(
      contradiction(
        dogs,
        "The big dog gets two cups of food. The small dog gets one cup.",
      ),
    ).toBeNull();
    expect(
      contradiction(
        "My new phone is on the table. I like it.",
        "My old phone is on the table. I like it.",
      ),
    ).not.toBeNull();
  });
  it("25: the day that is promised", () => {
    const task = { verb: "confirm", by: "friday" };
    expect(
      checkPromise(task, "I'll confirm the scope by Saturday, not Friday."),
    ).toContain("周六");
    expect(
      checkPromise(task, "I'll confirm the scope by Friday, not Saturday."),
    ).toBeNull();
  });
});

describe("tasks and grammar", () => {
  it("09: names the form of the verb", () => {
    expect(grammarSlip("I've never drove a car in the snow.")).toMatchObject({
      wrong: "drove",
      right: "driven",
    });
    expect(grammarSlip("I should have took the bus.")).toMatchObject({
      wrong: "took",
      right: "taken",
    });
    expect(grammarSlip("Did you went home?")).toMatchObject({ right: "go" });
    for (const fine of [
      "I have work to do.",
      "I had a drink.",
      "If you'd told me, I'd have gone.",
      "What did you do?",
    ])
      expect(grammarSlip(fine), fine).toBeNull();
    expect(
      checkPattern(
        "translate",
        ["I've never"],
        "I've never driven a car in the snow.",
        "I've never drove a car in the snow.",
      ),
    ).toMatchObject({
      outcome: "wrong",
      message: expect.stringContaining("driven"),
    });
  });
  it("19: the pattern is used, for something else", () => {
    const sample =
      "Do you have a minute to look at my report before the meeting?";
    const check = (text: string) =>
      checkPattern("situation", ["Do you have a minute to"], sample, text);
    expect(
      check("Do you have a minute to watch TV before dinner?"),
    ).toMatchObject({
      doubt: true,
      message: expect.stringContaining("report"),
    });
    expect(
      check("Do you have a minute to read my report before the meeting?").doubt,
    ).toBeUndefined();
    expect(
      checkPattern(
        "situation",
        ["Could you help me"],
        "Could you help me set up my new phone?",
        "Could you help me with my old phone?",
      ).doubt,
    ).toBe(true);
  });
  it("26: a wrong day is one wrong thing", () => {
    const check = checkInvite(
      { to: "Alex", day: "tuesday" },
      "Hi Alex, could you join the conference call on Wednesday?",
    );
    expect(check.miss).toEqual(["day"]);
    expect(check.right).toEqual(["who", "action", "event", "polite"]);
  });
  it("27: not on that day, and not before it", () => {
    expect(
      checkNegotiation("date", "We can't launch on June 17.").message,
    ).toContain("不能上线");
    expect(
      checkNegotiation("date", "We can't launch until June 17.").message,
    ).toContain("最早要到 6 月 17 日");
    expect(
      checkNegotiation(
        "date",
        "We can't launch on June 13, but we could launch on June 17.",
      ).verdict,
    ).not.toBe("conflict");
  });
  it("28 to 30: every attempt says which it was, and all are in one list", () => {
    const answer = (parts: ("pass" | "conflict")[]) => ({
      type: "answer" as const,
      id: "final",
      parts,
    });
    let route = applyRoute(
      undefined,
      answer(["pass", "conflict", "pass"]),
      at(28),
    );
    const final = routeSteps[routeSteps.length - 1];
    expect(routeKept(final, "x", route.items.final).mark).toBe(
      "第 1 次提交，说清 2/3 项，没说清：提出日期",
    );
    route = applyRoute(route, { type: "answer", id: "first-day" }, at(28));
    route = applyRoute(
      route,
      { type: "self", id: "first-day", ok: false },
      at(28),
    );
    route = applyRoute(route, { type: "answer", id: "first-day" }, at(29));
    const [task] = challengeTasks;
    const challenge = applyChallenge(
      undefined,
      answerChallenge(task, task.sample).event,
      at(30),
    );
    const rows = routeResults({ ...createInitialProgress(), route, challenge });
    expect(rows.map(({ id }) => id)).toEqual([task.id, "first-day", "final"]);
    expect(rows[1].first.text).toBe("自己对照：还要改");
    expect(rows[1].last?.text).toBe("已提交，没有自己对照");
  });
});

describe("scripts", () => {
  const read = (expected: string, actual: string) =>
    scriptReport(expected, actual);
  it("08: a sign belongs to the figure", () => {
    expect(read("It is -12 degrees.", "It is 12 degrees.").lines[0]).toBe(
      "少了负号：原文是 -12，你写的是 12",
    );
    expect(read("It is -12 degrees.", "It is -13 degrees.").lines[0]).toContain(
      "-12，你写的是 -13",
    );
  });
  it.each([
    ["It costs $4.50.", "It costs $4.5."],
    ["It costs $1,200.75.", "It costs $1200.75."],
    ["The U.S. Army.", "The US Army."],
    ["At 4 p.m. today.", "At 4 pm today."],
    ["It's okay. I'll come.", "It is okay. I will come."],
    ["It's been long.", "It has been long."],
    ["I have 3 cats.", "I have three cats."],
  ])("31 and 32: %s = %s", (a, b) => expect(read(a, b).same).toBe(true));
  it("08: a figure is not some other word", () => {
    expect(read("It is -1 degree.", "It is cold degree.").same).toBe(false);
  });
  it("31: morning is not afternoon", () => {
    expect(read("At 4 p.m. today.", "At 4 a.m. today.").lines).toEqual([
      "上午和下午写反了：原文是 4 p.m.，你写的是 4 a.m.",
    ]);
  });
});
