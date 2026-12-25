import { describe, expect, it } from "vitest";
import { compareScript } from "./compare";
import { normalizeScriptInput, scriptSentences } from "./model";
import { attemptHistory, sentenceAttempts } from "./practice";

const text = "Hello there. Our meeting starts at 9:30 a.m. in Room 3. Bye.";
const sentences = scriptSentences(text);
const at = "2026-12-25T02:00:00.000Z";
let next = 0;
const newId = () =>
  `00000000-0000-4000-8000-${String((next += 1)).padStart(12, "0")}`;

describe("practice records of a merged sentence", () => {
  it("finds no extra words when the whole sentence is typed", () => {
    const result = compareScript(sentences[1].text, sentences[1].text);
    expect(result.extraWords + result.missingWords + result.changedWords).toBe(
      0,
    );
  });
  it("stores attempts an older validator accepts and shows them as one", () => {
    const result = compareScript(
      sentences[1].text,
      "Our meeting starts at 9:30 a.m. today in Room 4",
    );
    const attempts = sentenceAttempts(sentences[1], "typed", at, result, newId);
    expect(attempts.map((item) => item.index)).toEqual([1, 2]);
    const saved = normalizeScriptInput({
      title: "T",
      text,
      study: { sentenceChecks: [], focusSentences: [], attempts },
    }).study.attempts;
    expect(saved).toEqual(attempts);
    expect(attemptHistory(sentences, saved)).toEqual([
      expect.objectContaining({
        index: 1,
        expectedWords: result.expectedWords,
        matchedWords: result.matchedWords,
        extraWords: result.extraWords,
        changedWords: result.changedWords,
      }),
    ]);
  });
  it("keeps separate attempts apart, newest first", () => {
    const later = "2026-12-25T02:01:00.000Z";
    const saved = [
      ...sentenceAttempts(sentences[1], "self", at, undefined, newId),
      ...sentenceAttempts(sentences[1], "self", later, undefined, newId),
      ...sentenceAttempts(sentences[2], "self", later, undefined, newId),
    ];
    expect(
      attemptHistory(sentences, saved).map((row) => [row.index, row.at]),
    ).toEqual([
      [2, later],
      [1, later],
      [1, at],
    ]);
  });
});
