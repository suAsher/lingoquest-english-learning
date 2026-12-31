import { describe, expect, it } from "vitest";
import {
  checkNegotiation,
  NEGOTIATION,
  type NegotiationPart,
} from "./negotiate-check";

const verdict = (part: NegotiationPart, text: string) =>
  checkNegotiation(part, text).verdict;

describe("the reason", () => {
  it.each([
    "The testing isn't finished yet.",
    "I'm sorry, but the testing won't be finished until June 16.",
    "Unfortunately, we can't launch on June 13 because the tests are not done.",
    "We still need a few more days to finish the testing.",
    "Our testing will only be done on 16 June, so we can't go live that early.",
    "Sorry, we haven't finished testing yet.",
    "Hi Fiona. Thanks for your message. We need until the 16th for testing.",
    "We're still testing the app.",
  ])("passes: %s", (text) => expect(verdict("reason", text)).toBe("pass"));
  it.each([
    ["The testing is finished.", "conflict"],
    ["We can launch on June 13.", "conflict"],
    ["I'm sorry, but we can't launch on June 13.", "incomplete"],
    ["Because the testing", "unsure"],
    ["We can't launch because", "incomplete"],
    ["I am on holiday.", "unsure"],
    ["The testing is not finished, but we can launch anyway.", "unsure"],
    ["The testing isn't a problem.", "unsure"],
    ["If the testing is not finished, we can wait.", "unsure"],
    ["测试没做完", "incomplete"],
  ])("%s → %s", (text, expected) =>
    expect(verdict("reason", text)).toBe(expected),
  );
});

describe("the date", () => {
  it.each([
    "We could launch on June 17.",
    "How about June 17th instead?",
    "The earliest we can launch is 17 June.",
    "Could we go live on the 17th?",
    "I'd suggest launching on 6/17.",
    "We can have it ready by June 17 instead of June 13.",
    "What about June 17 if that works for you?",
    "However, we could do it on June 17.",
  ])("passes: %s", (text) => expect(verdict("date", text)).toBe("pass"));
  it.each([
    ["We could launch on June 13.", "conflict"],
    ["We could launch on June 20.", "conflict"],
    ["We could launch a few days later.", "incomplete"],
    ["We can't launch on June 17.", "conflict"],
    ["We can't launch until June 17.", "incomplete"],
    ["June 17 is my birthday.", "unsure"],
    ["We could launch on June 13 or June 17.", "unsure"],
    ["We could launch on", "incomplete"],
  ])("%s → %s", (text, expected) =>
    expect(verdict("date", text)).toBe(expected),
  );
});

describe("asking whether it is acceptable", () => {
  it.each([
    "Would that work for you?",
    "Is that OK with you?",
    "Does June 17 work for your team?",
    "Could you accept this date?",
    "Please let me know if that works for you. Thanks!",
    "What do you think?",
    "How does that sound?",
    "Would you be okay with that?",
  ])("passes: %s", (text) => expect(verdict("accept", text)).toBe("pass"));
  it.each([
    ["You must accept this date.", "incomplete"],
    ["That works for me.", "unsure"],
    ["Is that your phone?", "unsure"],
    ["Would that not work for you?", "unsure"],
    ["Would that work for Tom?", "unsure"],
    ["Would you", "incomplete"],
  ])("%s → %s", (text, expected) =>
    expect(verdict("accept", text)).toBe(expected),
  );
});

it("accepts its own samples, each only for its own part", () => {
  for (const { id, sample } of NEGOTIATION.parts)
    for (const { id: part } of NEGOTIATION.parts)
      expect(verdict(part, sample) === "pass").toBe(part === id);
});
