/** The very answers of the report on 0.50.0. */
import { describe, expect, it } from "vitest";
import { conversationVariants } from "../conversation/content/shared";
import {
  conversationScenarios,
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import type { ConversationChoice, Slots } from "../conversation/content-types";
import { createInitialProgress } from "../learning/engine";
import {
  applyEvidence,
  drillResult,
  drillText,
  isCorrected,
  isRemembered,
  parseEvidenceState,
  type EvidenceEvent,
  type EvidenceState,
} from "../learning/evidence";
import { checkPattern, contradiction } from "../listen/answers";
import { shortForm } from "../listen/contractions";
import { checkWhole } from "../listen/spelling";
import { applyListenEvent, listenReviews } from "../listen/state";
import { findPassage } from "../reader/content";
import { applyReaderEvent, currentPassageId } from "../reader/state";
import { scriptReport } from "../scripts/report";
import { scriptSentences, splitScript } from "../scripts/model";
import { checkRoute } from "./directions";
import { growthReport } from "./growth";
import { checkNegotiation } from "./negotiate-check";
import { applyRoute, routeResults } from "./route";
import { nextText } from "./start";
import { talkCheck } from "./talk";
import { talkTyped } from "./talk-typed";
import { wordingsOf } from "./talk-twist";

const ID = "city-9";
const at = (day: number, hour = 12) =>
  new Date(2026, 11, day, hour).toISOString();
type Step = [number, number, boolean | null, object?];
const play = (slot: string, ...steps: Step[]) =>
  steps.reduce<EvidenceState | undefined>(
    (state, [day, hour, ok, more]) =>
      applyEvidence(
        state,
        { type: "answer", id: ID, slot, ok, ...more } as EvidenceEvent,
        at(day, hour),
      ),
    undefined,
  )!;
const report = (evidence: EvidenceState) =>
  growthReport({ ...createInitialProgress(), evidence }, "2026-12-30", "month");

describe("what counts as known", () => {
  it("01: copying the answer just seen is not remembering", () => {
    const state = play(
      "p1",
      [23, 9, false],
      [30, 9, false, { aids: ["answer"] }],
      [30, 10, true],
    );
    const entry = state.items[ID].p1;
    expect(entry.last?.soon).toBe(true);
    expect(isRemembered(entry)).toBe(false);
    const [item] = report(state).items;
    expect(item.state).not.toContain("隔了几天也能独立做对");
    expect(item.trail).toContain("看过答案后答对");
    // On another day, without the answer, it does count.
    const later = play(
      "p1",
      [23, 9, false],
      [28, 9, false, { aids: ["answer"] }],
      [30, 9, true],
    );
    expect(isRemembered(later.items[ID].p1)).toBe(true);
  });
  it("tells the way from help to alone to still alone", () => {
    const state = play(
      "p1",
      [23, 9, false, { aids: ["answer"] }],
      [26, 9, true],
      [30, 9, true],
    );
    const [item] = report(state).items;
    expect(item.trail).toBe(
      "第一次看了参考（12 月 23 日）→ 独立答对（12 月 26 日）→ 最近答对（12 月 30 日）",
    );
    expect(item.state).toBe("隔了 4 天再做，依然能独立做对");
  });
  it("03: put right once stays put right", () => {
    const steps: Step[] = [
      [23, 9, false],
      [23, 10, true],
    ];
    for (const more of [
      [30, 9, null, { self: true }],
      [30, 9, false],
      [30, 9, true, { aids: ["answer"] }],
    ] as Step[]) {
      const state = play("p1", ...steps, more);
      expect(isCorrected(state.items[ID].p1)).toBe(true);
      expect(parseEvidenceState(JSON.parse(JSON.stringify(state)))).toEqual(
        state,
      );
      expect(
        growthReport(
          { ...createInitialProgress(), evidence: state },
          "2026-12-30",
          "all",
        ).corrected,
      ).toBe(1);
      // This week it was only practised again.
      expect(
        growthReport(
          { ...createInitialProgress(), evidence: state },
          "2026-12-30",
          "week",
        ).corrected,
      ).toBe(0);
    }
    const [item] = report(play("p1", ...steps, [30, 9, false])).items;
    expect(item.state).toContain("需要巩固");
  });
  it("03: the summary of a drill still adds up", () => {
    let state = play("d0", [23, 9, false], [23, 10, true], [30, 9, false]);
    for (const slot of ["d1", "d2"])
      state = applyEvidence(
        state,
        { type: "answer", id: ID, slot, ok: slot === "d1" },
        at(30),
      );
    expect(drillText(drillResult(state, ID, "dictation", 3)!)).toBe(
      "第一次答对 1/3，看过答案后答对 1 题，还要练 1 题。其中 1 题最近又没答对，要巩固",
    );
  });
  it("02: a saved word practised early still comes back on its day", () => {
    const word = {
      id: "work-1",
      kind: "word" as const,
      index: 2078,
      label: "nervous",
    };
    const saved = applyListenEvent(undefined, {
      type: "review",
      due: "2026-12-31",
      line: 3,
      ...word,
    });
    const early = applyListenEvent(saved, {
      type: "reviewed",
      day: "2026-12-30",
      ...word,
    });
    expect(listenReviews(early, "2026-12-31")).toHaveLength(1);
    const due = applyListenEvent(early, {
      type: "reviewed",
      day: "2026-12-31",
      ...word,
    });
    expect(listenReviews(due, "9999-12-31")).toHaveLength(0);
  });
  it("18: looking at a text read before changes nothing about the next one", () => {
    const read = (
      state: ReturnType<typeof applyReaderEvent> | undefined,
      id: string,
      day: number,
    ) =>
      (["open", "questions", "quiet"] as const).reduce(
        (now, type) =>
          applyReaderEvent(
            now,
            type === "questions"
              ? {
                  type,
                  id,
                  answered: findPassage(id)!.questions.length,
                  correct: 3,
                  choices: [0, 0, 0],
                }
              : { type, id },
            at(day),
          ),
        state,
      );
    const two = read(
      read(undefined, "asking-the-way", 20),
      "project-update",
      28,
    )!;
    const looked = applyReaderEvent(
      applyReaderEvent(two, { type: "open", id: "asking-the-way" }, at(30)),
      { type: "step", id: "asking-the-way", step: "read" },
      at(30),
    );
    expect(nextText(looked)).toBe(nextText(two));
    expect(currentPassageId(looked)).toBeNull();
  });
});

describe("English that is judged", () => {
  it("05: names what differs around the gaps", () => {
    const desk = checkWhole(
      "Your desk is next to the window.",
      "desk window",
      "Your desk is far from the window.",
    )!;
    expect(desk.message).toContain("原文是 next to，你写的是 far from");
    expect(
      checkWhole(
        "Can you help me with the new app?",
        "help app",
        "Can I help me with the old app?",
      )!.message,
    ).toMatch(/you，你写的是 I；原文是 new，你写的是 old/);
    expect(
      checkWhole(
        "Your desk is next to the window.",
        "desk window",
        "your desk is next to the window",
      ),
    ).toMatchObject({ ok: true, message: "听写正确。" });
  });
  it("06: takes another word for the same thing", () => {
    const typed = (accepted: string[], text: string) =>
      talkTyped(accepted, [], text).outcome;
    expect(
      typed(
        ["I have a booking for two nights."],
        "I have a reservation for two nights.",
      ),
    ).toBe("right");
    expect(
      typed(
        ["I'd prefer a room near the lift, please."],
        "I'd prefer a room near the elevator, please.",
      ),
    ).toBe("right");
    for (const wifi of ["WiFi", "wifi", "Wi Fi"])
      expect(
        typed(
          ["How can I connect to the Wi-Fi?"],
          `How can I connect to the ${wifi}?`,
        ),
      ).toBe("right");
  });
  it("06 and 08: every published reply passes, whatever is asked and settled", () => {
    let replies = 0;
    for (const { id } of conversationScenarios)
      for (const variant of conversationVariants) {
        const seen = new Set<string>();
        const visit = (node: string, slots: Slots) => {
          const key = node + JSON.stringify(slots);
          if (seen.has(key)) return;
          seen.add(key);
          const turn = getConversationTurn(id, variant, node, slots)!;
          for (const choice of turn.choices) {
            const settled = { ...slots, ...choice.updates };
            const others = turn.choices
              .filter((item: ConversationChoice) => item !== choice)
              .flatMap(({ accepted }) => accepted);
            for (const line of choice.accepted) {
              replies += 1;
              const context = {
                scene: id,
                slots: settled,
                partner: turn.partner,
              };
              expect(
                talkTyped(choice.accepted, others, line, context).outcome,
                line,
              ).toBe("right");
              // Asked to say it again, the wording shown a moment ago is one of the answers.
              for (const said of choice.accepted) {
                const again = [
                  ...choice.accepted.filter((item) => item !== said),
                  ...wordingsOf(said),
                ];
                expect(
                  talkTyped(again, others, line, context).outcome,
                  line,
                ).toBe("right");
              }
            }
            if (choice.next) visit(choice.next, settled);
          }
        };
        const start = createConversationContext(id, variant);
        visit(start.nodeId, start.slots);
      }
    expect(replies).toBeGreaterThan(1000);
  });
  const where = "Her seat is next to the window. She likes it.";
  it("07: what is ruled out besides is no contradiction", () => {
    for (const text of [
      "She sits by the window, not by the door.",
      "She sits by the window.",
      "Her seat is not far from the window.",
    ])
      expect(contradiction(where, text), text).toBeNull();
    for (const text of [
      "She sits far away from the window.",
      "She doesn't sit by the window.",
      "Her seat is a long way from the window.",
    ])
      expect(contradiction(where, text), text).not.toBeNull();
    expect(
      contradiction(
        "She sits by the window.",
        "She sits by the door, not by the window.",
      ),
    ).not.toBeNull();
    expect(
      checkPattern(
        "situation",
        ["Could you"],
        "Could you turn off the TV, please?",
        "Could you turn on the TV?",
      ),
    ).toMatchObject({ doubt: true });
  });
  it("08: checks the room, the nights and the times", () => {
    const context = {
      scene: "hotel" as const,
      slots: { room: "306", nights: "three nights", booking: "reserved" },
      partner:
        "Breakfast starts at eight a.m. You are in room 306 for three nights. Check-out is at eleven a.m.",
    };
    const say = (text: string) =>
      talkTyped(
        [
          "Everything is clear. I'll go to my room now.",
          "Thank you. I'll go up to my room.",
        ],
        [],
        text,
        context,
      );
    expect(
      say("I'm in room 305 for two nights. I'll go to my room now.").message,
    ).toBe(
      "晚数不对：是 3 晚，你写的是 2 晚。房号不对：是 306，你写的是 305。",
    );
    expect(say("Breakfast is at seven, so I'll go to my room.").outcome).toBe(
      "fix",
    );
    expect(
      say("Room three oh six for three nights. I'll go to my room."),
    ).toMatchObject({
      outcome: "self",
      message: expect.stringContaining("都说对了"),
    });
  });
  it("08: the desk settles what was in doubt before going on", () => {
    const room = (
      variant: "practice" | "baseline" | "followup",
      slots: Slots,
    ) =>
      getConversationTurn("hotel", variant, "room", {
        booking: "reserved",
        checked: "yes",
        ...slots,
      })!.partner;
    expect(room("baseline", { nights: "three nights" })).toMatch(
      /^You're right, breakfast is included\./,
    );
    expect(
      room("baseline", { nights: "three nights", breakfast: "outside" }),
    ).toMatch(/without breakfast/);
    expect(room("practice", { nights: "two nights" })).toMatch(
      /^You're right, it's two nights\./,
    );
    expect(room("followup", { nights: "one night" })).toMatch(
      /changed your booking to one night/,
    );
  });
  it("10: just can stand in three places", () => {
    const line = "Could I stay just for tonight instead?";
    for (const text of [
      "Could I just stay for tonight instead?",
      "Could I stay for just tonight instead?",
    ])
      expect(talkCheck([line], line, text).right, text).toBe(true);
    expect(
      talkCheck([line], line, "Could I stay for tonight just instead?").right,
    ).toBe(false);
  });
  it("14: tells has from is after a noun, and leaves possession alone", () => {
    expect(shortForm("Everyone's", ["been", "very"])).toMatchObject({
      base: "everyone",
      zh: expect.stringContaining("everyone has"),
    });
    expect(shortForm("team's", ["happy", "with"])?.zh).toContain("team is");
    for (const [word, next] of [
      ["everyone's", "attention"],
      ["tomorrow's", "meeting"],
      ["Lin's", "desk"],
    ])
      expect(shortForm(word, [next])).toBeNull();
  });
  it("19: a changed direction and a forbidden one", () => {
    const route = { steps: ["straight", "right"], gate: 7 };
    expect(checkRoute(route, "Don't turn right.")).toContain("不要右转");
    expect(
      checkRoute(route, "Go straight, don't turn left, then turn right."),
    ).toBeNull();
  });
  it("20: tells a wrong month from a wrong day and from none", () => {
    const say = (text: string) => checkNegotiation("date", text).message;
    expect(say("We could launch on July 17.")).toBe(
      "月份不对。你能做到的是 6 月 17 日，你写的是 7 月 17 日。",
    );
    expect(say("We could launch on the seventeenth of July.")).toContain(
      "月份不对",
    );
    expect(say("We could launch on June 18.")).toContain("6 月 18 日");
    expect(say("We could launch soon after that.")).toBe("还没说是哪一天。");
    expect(
      checkNegotiation("date", "We could launch on June 17.").verdict,
    ).toBe("pass");
  });
});

describe("scripts", () => {
  it("15: compares a sum as a sum", () => {
    const line = "The coffee is $4.50 today.";
    for (const wrong of ["$4 50", "$450", "$4.05"])
      expect(
        scriptReport(line, `The coffee is ${wrong} today.`).figures[0],
        wrong,
      ).toContain("原文是 $4.50");
    for (const right of ["$4.50", "4.50 dollars", "$4.5"])
      expect(
        scriptReport(line, `The coffee is ${right} today.`).same,
        right,
      ).toBe(true);
  });
  it("15: keeps U.S. Army together, and lets the learner join the rest", () => {
    const texts = (text: string, joined?: string[]) =>
      scriptSentences(text, joined).map((item) => item.text);
    expect(texts("She works for the U.S. Army.")).toHaveLength(1);
    expect(texts("She lives in the U.S. She likes it.")).toHaveLength(2);
    expect(texts("One is here. Two is here.", ["One is here."])).toEqual([
      "One is here. Two is here.",
    ]);
    // The saved numbering is what published apps check against.
    expect(splitScript("She works for the U.S. Army.")).toEqual([
      "She works for the U.S.",
      "Army.",
    ]);
  });
});

it("13: lists the first and the latest result of each task", () => {
  const event = (parts: ("pass" | "conflict")[]) => ({
    type: "answer" as const,
    id: "final",
    parts,
  });
  const route = applyRoute(
    applyRoute(undefined, event(["pass", "conflict", "pass"]), at(28)),
    event(["pass", "pass", "pass"]),
    at(30),
  );
  expect(routeResults({ ...createInitialProgress(), route })).toEqual([
    expect.objectContaining({
      id: "final",
      first: { day: "12 月 28 日", text: "说清 2/3 项，没说清：提出日期" },
      last: { day: "12 月 30 日", text: "3 项都说清了" },
      tries: 2,
    }),
  ]);
});
