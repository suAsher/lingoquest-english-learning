import { describe, expect, it } from "vitest";
import { answerKey } from "./answer-key";

const same = (a: string, b: string) => expect(answerKey(a)).toBe(answerKey(b));

describe("answer key", () => {
  it("accepts natural requests for water while preserving the object and speaker", () => {
    const model = "Could I have some water, please?";
    same(model, "May I have a glass of water, please?");
    same(model, "Can I get some water?");
    same(model, "Could I please get a cup of water?");
    for (const other of [
      "May I have some juice?",
      "May I not have water?",
      "Can you have some water?",
      "Can I get two glasses of water?",
    ])
      expect(answerKey(other)).not.toBe(answerKey(model));
  });
  it("treats contractions, please and quantity words as the same sentence", () => {
    same(
      "I would like orange juice, please.",
      "I'd like orange juice, please.",
    );
    same(
      "Could I have a glass of water, please?",
      "Could I have some water, please?",
    );
    same("Could I have some water?", "could i have water please");
    same("I can't come today.", "I cannot come today");
    same("It's on the left.", "It is on the left");
    same("We’re ready.", "we are ready");
  });
  it("still tells different sentences apart", () => {
    expect(answerKey("I would like tea")).not.toBe(
      answerKey("I would like coffee"),
    );
    expect(answerKey("I can come")).not.toBe(answerKey("I can't come"));
    expect(answerKey("I like it")).not.toBe(answerKey("I'd like it"));
  });
});
