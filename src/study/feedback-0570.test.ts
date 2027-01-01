import { describe, expect, it } from "vitest";
import { getConversationTurn } from "../conversation/content";
import {
  checkPattern,
  keywordCoverage,
  needsFix,
  patternTitle,
  retellLength,
  settingText,
} from "../listen/answers";
import { basesOf, isFormOf, sameLexeme } from "../listen/forms";
import { lineMeanings, wordCard } from "../listen/senses";
import { endingReason } from "../listen/spelling";
import { tokenize } from "../reader/text";
import { scriptReport } from "../scripts/report";
import { dueGroups } from "./today";
import { talkTyped } from "./talk-typed";
import { checkUse } from "./use";

/** What the 0.57.0 report found, with the sentences of the report and their opposites. */
function order(
  variant: "baseline" | "followup",
  id: string,
  text: string,
): string {
  const slots = {
    people: variant === "baseline" ? "three" : "four",
    seating: "inside",
  };
  const turn = getConversationTurn("restaurant", variant, "menu", slots)!;
  const choice = turn.choices.find((item) => item.id === id)!;
  const others = turn.choices
    .filter((item) => item !== choice)
    .flatMap((item) => item.accepted);
  return talkTyped(choice.accepted, others, text, {
    scene: "restaurant",
    slots: { ...slots, ...choice.updates },
    updates: choice.updates,
    partner: turn.partner,
  }).outcome;
}
describe("1: an allergy names a food without asking for it", () => {
  const rice = "the vegetable rice";
  it.each([
    `I have a nut allergy. Is ${rice} nut-free?`,
    `I have an allergy to nuts. Is ${rice} nut-free?`,
    `I have a nut allergy. Please don't add nuts to ${rice}.`,
    `I'm allergic to nuts. Is ${rice} nut-free?`,
    `I'm allergic to nuts. Please don't add nuts to ${rice}.`,
    `I cannot eat nuts. Can I have ${rice} without nuts?`,
    `I'm unable to eat nuts. I'd like ${rice}, no nuts, please.`,
    `I have a severe nut allergy. Does ${rice} contain any nuts?`,
    `My friend has a nut allergy. Could you make ${rice} without nuts?`,
    `Nuts make me sick. Is ${rice} safe for me?`,
  ])("%s", (text) =>
    expect(order("baseline", "first-meal", text)).not.toBe("fix"),
  );
  it.each([
    "I have a dairy allergy. Is the tomato soup dairy-free?",
    "I'm lactose intolerant. Is there any dairy in the tomato soup?",
    "I have an allergy to dairy. Please make the tomato soup without dairy.",
  ])("%s", (text) =>
    expect(order("followup", "second-meal", text)).not.toBe("fix"),
  );
  it.each([
    `I'm allergic to nuts. Please add nuts to ${rice}.`,
    `I have a nut allergy. Please add nuts to ${rice}.`,
    `I have a nut allergy. I'd like ${rice} with nuts.`,
    `I have a nut allergy. Can I have extra nuts in ${rice}?`,
    `I don't have a nut allergy. Please add nuts to ${rice}.`,
  ])("still wrong: %s", (text) =>
    expect(order("baseline", "first-meal", text)).toBe("fix"),
  );
  it("still wrong: I have a dairy allergy. Please add cheese to the tomato soup.", () =>
    expect(
      order(
        "followup",
        "second-meal",
        "I have a dairy allergy. Please add cheese to the tomato soup.",
      ),
    ).toBe("fix"));
});

describe("2: what a “not” denies, not that there is one", () => {
  const late = ["sorry", "i'm", "late"];
  const train = (text: string) =>
    checkPattern(
      "translate",
      late,
      "Sorry I'm late. I missed the train.",
      `Sorry I'm late. ${text}`,
    );
  it.each(["I didn't catch the train.", "I couldn't catch the train."])(
    "A: %s",
    (text) => expect(train(text).outcome).toBe("match"),
  );
  it("B: another wording is compared, not blocked", () => {
    for (const text of [
      "I missed my train.",
      "I just missed the train, and the next one didn't come for an hour.",
    ]) {
      expect(train(text).outcome).toBe("self");
      expect(needsFix(train(text))).toBe(false);
    }
  });
  it("C: the opposite is named and has to be changed", () => {
    for (const text of ["I caught the train.", "I didn't miss the train."])
      expect(train(text).outcome, text).toBe("wrong");
    expect(needsFix(train("I missed the bus."))).toBe(true);
  });
  const jam = settingText(
    "You asked a friend to dinner, but you were late because of traffic. You want to say sorry.",
    "你约朋友吃饭，路上堵车迟到了。",
  );
  const traffic = (text: string) =>
    checkPattern(
      "situation",
      late,
      "Sorry I'm late. There was a lot of traffic.",
      `Sorry I'm late. ${text}`,
      jam,
    );
  it("a situation may be told with a “not”", () => {
    expect(needsFix(traffic("The traffic wasn't moving."))).toBe(false);
    expect(needsFix(traffic("There wasn't any traffic."))).toBe(true);
    const thanks = checkPattern(
      "situation",
      ["i", "learned", "a", "lot", "from"],
      "I learned a lot from my old boss.",
      "Thank you. I learned a lot from you, and I'll never forget it.",
      settingText(
        "You want to thank your old boss and say he taught you a lot.",
        "你想感谢以前的老板，说他教了你很多。",
      ),
    );
    expect(needsFix(thanks)).toBe(false);
  });
});

describe("7: fair to other wordings", () => {
  const translate = (frame: string, reference: string, text: string) =>
    checkPattern("translate", frame.split(" "), reference, text);
  it.each([
    ["we need", "We need another two weeks.", "We need two more weeks."],
    [
      "let me check",
      "Let me check the numbers.",
      "Let me check these numbers.",
    ],
    ["i learned a lot", "I learned a lot.", "I learnt a lot."],
  ])("%s", (frame, reference, text) =>
    expect(translate(frame, reference, text).outcome).toBe("match"),
  );
  it("still sees another number", () => {
    expect(
      translate(
        "we need",
        "We need another two weeks.",
        "We need another three weeks.",
      ).outcome,
    ).toBe("wrong");
  });
  it("says what is right before what differs", () => {
    const { message } = checkPattern(
      "situation",
      ["walk", "you", "through"],
      "Let me walk you through how expenses work here.",
      "I'd like to walk you through the reimbursement process.",
      settingText(
        "You are about to explain the expenses process to a new colleague. You start like this.",
        "你要给新同事讲解报销流程，开场时这样说。",
      ),
    );
    expect(message).toMatch(/^句型用上了，题目里的事也说到了/);
    expect(message).not.toContain("expenses");
  });
});

describe("6: the saved word in another form", () => {
  it.each([
    ["bookings", "I made a booking online."],
    ["booking", "I made two bookings online."],
    ["went", "They have gone home."],
    ["taught", "She teaches English."],
    ["children", "I saw a child."],
    ["bigger", "This is the biggest bag."],
    ["turn off", "I turned the light off."],
    ["show her around", "Show her around."],
  ])("%s: %s", (term, text) => expect(checkUse(term, text, "").ok).toBe(true));
  it.each([
    ["new", "I read the news."],
    ["under", "I understand you."],
    ["tired", "I tried it."],
    ["bookings", "I booked a room."],
    ["show her around", "Show around."],
    ["number", "My hands are numb."],
  ])("not %s: %s", (term, text) =>
    expect(checkUse(term, text, "").ok).toBe(false),
  );
  it("knows a word by its forms, never by its letters", () => {
    expect(basesOf("went")).toContain("go");
    expect(isFormOf("better", "good")).toBe(true);
    expect(sameLexeme("rose", "risen")).toBe(true);
    expect(sameLexeme("number", "numb")).toBe(false);
  });
});

describe("4: what a word means and how it sounds in its sentence", () => {
  const card = (
    id: string,
    line: string,
    word: string,
    entry: { word: string; ipa: string } | null,
  ) => {
    const at = tokenize(line).findIndex(({ text }) => text === word);
    const meaning = lineMeanings(id, line, []).get(at) ?? null;
    return { zh: meaning?.zh, ...wordCard(line, at, meaning, entry) };
  };
  it("bookings is no book to read", () => {
    const found = card(
      "career-6",
      "Bookings through the app went up.",
      "Bookings",
      { word: "book", ipa: "bʊk" },
    );
    expect(found).toMatchObject({
      zh: "预订（量）",
      ipa: "ˈbʊkɪŋz",
      root: "",
      speaks: false,
    });
  });
  it("close to the office ends in an s, closing a door in a z", () => {
    const entry = { word: "close", ipa: "kloʊz" };
    expect(
      card(
        "business-trip",
        "The hotel was close to the office.",
        "close",
        entry,
      ),
    ).toMatchObject({ ipa: "kloʊs", pos: "形容词" });
    expect(
      card("ideas-9", "Hospitals can't just close on Fridays.", "close", entry),
    ).toMatchObject({ ipa: "kloʊz", speaks: true });
  });
  it("two weeks left are still there, turning left is a side", () => {
    const entry = { word: "left", ipa: "lɛft" };
    expect(
      card(
        "school-bean-experiment",
        "With only two weeks left, we had to choose.",
        "left",
        entry,
      ).zh,
    ).toBe("剩下的");
    expect(
      card("trip-1", "Go straight, then turn left.", "left", entry).zh,
    ).toBeUndefined();
  });
});

describe("5: one count for every page", () => {
  it("names the words among what is due, by kind", () => {
    const [today, tomorrow] = dueGroups(
      {
        reviews: [],
        readingTasks: { mistakes: [], aloud: [] },
        phrases: [],
        words: { today: 8, tomorrow: 10 },
      } as unknown as Parameters<typeof dueGroups>[0],
      "2027-01-01",
    );
    expect([today.total, today.parts[0]]).toEqual([
      8,
      { id: "words", name: "单词复习", count: 8, unit: "个" },
    ]);
    expect([tomorrow.id, tomorrow.total]).toEqual(["tomorrow", 10]);
  });
});

describe("15: figures, titles and endings", () => {
  it.each([
    "Pilot bookings rose 35%.",
    "It rose 35 percent.",
    "thirty-five percent",
    "thirty five percent",
  ])("%s says thirty", (text) =>
    expect(keywordCoverage(["thirty"], text).hit).toEqual(["thirty"]),
  );
  it("3.5% is not thirty-five", () =>
    expect(keywordCoverage(["thirty"], "It rose 3.5%.").hit).toEqual([]));
  it.each([
    "15.5 dollars",
    "fifteen dollars and fifty cents",
    "15 dollars 50 cents",
  ])("$15.50 is %s", (sum) =>
    expect(scriptReport("It costs $15.50.", `It costs ${sum}.`).same).toBe(
      true,
    ),
  );
  it.each([
    ["It costs $15.50.", "It costs $15.05."],
    ["It costs $15.50.", "It costs fifteen dollars and fifteen cents."],
    ["Sales rose 35%.", "Sales rose fifty-three percent."],
    ["We meet at seven thirty.", "We meet at seven thirteen."],
  ])("%s is not: %s", (a, b) => expect(scriptReport(a, b).same).toBe(false));
  it("shows the pattern an example really uses, and accepts the one that was taught", () => {
    const frame = ["is", "anything"];
    const title = "Is anything slowing you down?";
    const sample = "Is anything bothering you today?";
    expect(patternTitle(title, frame, sample)).toBe("Is anything …?");
    expect(patternTitle(title, frame, title)).toBe(title);
    const check = checkPattern(
      "translate",
      frame,
      sample,
      "Is anything slowing you down today?",
      "",
      title,
    );
    expect([check.outcome, needsFix(check)]).toEqual(["self", false]);
    expect(check.message).toMatch(/两种都可以说/);
  });
  it("never asks for a shorter retelling than its own sample", () => {
    expect(retellLength("One. Two. Three.")).toBe("3 到 5 句");
    expect(
      retellLength(
        "Ms. Lee came. She sat. She ate. She left. I slept. We met.",
      ),
    ).toBe("3 到 6 句");
  });
  it("tells a slip of grammar from one of spelling", () => {
    expect(endingReason("works", "work", "He works in a bank.")).toMatch(
      /主语是 he/,
    );
    expect(
      endingReason("tickets", "ticket", "We booked two tickets online."),
    ).toMatch(/不止一个/);
    expect(endingReason("walking", "walk", "I am walking home.")).toMatch(
      /正在做/,
    );
    expect(endingReason("missed", "miss", "I missed the train.")).toMatch(
      /过去式/,
    );
    expect(endingReason("friend", "freind", "My friend is here.")).toBe("");
  });
});
