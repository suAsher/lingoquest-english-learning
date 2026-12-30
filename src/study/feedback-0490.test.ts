/** The very sentences of the report on 0.49.0. */
import { describe, expect, it } from "vitest";
import { checkPattern, contradiction } from "../listen/answers";
import { shortForm } from "../listen/contractions";
import { carryStudy } from "../scripts/model";
import { datesInDigits, sentencesIn } from "./answer-key";
import { answerFinal, routeSteps, sentencesShort } from "./route";
import { talkTyped } from "./talk-typed";
import { wordingsOf } from "./talk-twist";

const passes = (texts: string[]) =>
  answerFinal(texts).checks.filter(({ verdict }) => verdict === "pass").length;

describe("dates and sentences", () => {
  it("reads a day in words as in figures", () => {
    expect(
      passes([
        "Testing ends on June sixteenth.",
        "We can launch on June seventeenth.",
        "Is that okay with you?",
      ]),
    ).toBe(3);
    expect(
      passes([
        "Testing ends on Jun. 16.",
        "We could launch on the seventeenth of June.",
        "Is that okay with you?",
      ]),
    ).toBe(3);
    expect(passes(["", "We can launch on June thirteenth.", ""])).toBe(0);
    expect(datesInDigits("May twenty-first and the first version")).toBe(
      "May 21 and the first version",
    );
  });
  it("does not take Dr. for the end of a sentence", () => {
    expect(sentencesIn("Dr. Sam came at 10 a.m. today. He left.")).toHaveLength(
      2,
    );
    const three = routeSteps.find(({ sentences }) => sentences === 3)!;
    expect(
      sentencesShort(
        three,
        "We finished the tests with Dr. Sam. We are writing the report.",
      ),
    ).toBe(1);
  });
});

describe("what is turned round", () => {
  it.each([
    [
      "Her seat is next to the window. She likes it.",
      "She does not sit next to the window.",
    ],
    ["Please turn off the TV.", "Please turn on the TV."],
    ["This is Room 205.", "This is Room 206."],
    ["Can I help you?", "Can I help him?"],
    ["The meeting is on Monday.", "The meeting is on Tuesday."],
  ])("%s ≠ %s", (reference, answer) => {
    expect(contradiction(reference, answer)).not.toBeNull();
  });
  it.each([
    ["Please turn off the TV.", "Could you turn the TV off, please?"],
    [
      "Her seat is next to the window. She likes it.",
      "She sits by the window.",
    ],
    ["I'll see you on Monday at nine.", "See you at 9 on Monday."],
  ])("%s = %s", (reference, answer) => {
    expect(contradiction(reference, answer)).toBeNull();
  });
  it("accepts another word for the same thing", () => {
    expect(
      checkPattern(
        "translate",
        ["How do I"],
        "How do I use the phone here?",
        "How do I use the telephone here?",
      ).outcome,
    ).toBe("match");
  });
  it("names a wrong number in a dialogue", () => {
    expect(
      talkTyped(["I'm in Room 205."], [], "I'm in Room 206.").outcome,
    ).toBe("fix");
  });
  it("knows the other wordings of a published reply", () => {
    const line = "Could I book a room just for tonight?";
    expect(wordingsOf(line)).toContain(
      "I don't have a booking. I'd like a room for one night.",
    );
    expect(wordingsOf("Nobody wrote this.")).toEqual(["Nobody wrote this."]);
  });
});

describe("short forms", () => {
  it.each([
    ["I'd", ["love", "to"], "I would"],
    ["I'd", ["better", "go"], "I had"],
    ["don't", ["know"], "do not"],
    ["It's", ["been", "years"], "it has"],
    ["It's", ["late"], "it is"],
    ["o'clock", [], "点钟"],
  ])("%s before %j", (word, rest, full) => {
    expect(shortForm(word, rest)?.zh).toContain(full);
  });
  it("leaves a name with its possession alone", () => {
    expect(shortForm("Lin's", ["desk"])).toBeNull();
  });
});

it("carries marks along when a sentence only moves", () => {
  const study = { sentenceChecks: [0, 2], focusSentences: [1], attempts: [] };
  const text = "One is here. Two is here. Three is here.";
  expect(
    carryStudy({ text, study }, "New one. Two is here. Three is here."),
  ).toEqual({ sentenceChecks: [2], focusSentences: [1], attempts: [] });
  expect(carryStudy({ text, study }, text)).toBe(study);
});
