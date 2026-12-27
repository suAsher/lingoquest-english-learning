import { describe, expect, it } from "vitest";
import {
  MAX_SEGMENT_WORDS,
  glossSpans,
  isSchoolText,
  passageWords,
  readerPassages,
  segmentText,
} from "./content";
import { tokenize, wordCount } from "./text";

const limits = {
  foundation: { min: 60, max: 90, sentence: 12 },
  sentences: { min: 90, max: 120, sentence: 16 },
  connected: { min: 120, max: 160, sentence: 20 },
} as const;
/** School texts are longer and ask four questions. */
const school = { min: 250, max: 340, sentence: 20 };

describe("graded reader content", () => {
  it("ships four short passages per stage and 12 school texts, with unique ids", () => {
    expect(readerPassages).toHaveLength(24);
    expect(new Set(readerPassages.map((p) => p.id)).size).toBe(24);
    const short = readerPassages.filter((p) => !isSchoolText(p.id));
    for (const stage of Object.keys(limits))
      expect(short.filter((p) => p.stage === stage)).toHaveLength(4);
  });

  for (const passage of readerPassages)
    describe(passage.id, () => {
      const limit = isSchoolText(passage.id) ? school : limits[passage.stage];

      it("fits its stage's length and sentence limits", () => {
        const words = passageWords(passage);
        expect(words).toBeGreaterThanOrEqual(limit.min);
        expect(words).toBeLessThanOrEqual(limit.max);
        for (const sentence of passage.sentences) {
          expect(wordCount(sentence.en)).toBeLessThanOrEqual(limit.sentence);
          expect(sentence.zh.trim()).not.toBe("");
        }
      });

      it("has sense groups that rebuild each sentence", () => {
        for (const sentence of passage.sentences) {
          expect(sentence.chunks.join(" ")).toBe(sentence.en);
          expect(sentence.chunks.every((chunk) => wordCount(chunk) > 0)).toBe(
            true,
          );
          // Splitting into chunks never changes the word sequence the checker sees.
          expect(
            sentence.chunks.flatMap((c) => tokenize(c).map((t) => t.text)),
          ).toEqual(tokenize(sentence.en).map((t) => t.text));
        }
      });

      it("only glosses terms that appear in the text", () => {
        for (const entry of passage.glossary) {
          const found = passage.sentences.some(
            (sentence) => glossSpans(sentence.en, [entry]).length > 0,
          );
          expect(found, entry.term).toBe(true);
        }
        const terms = passage.glossary.map((entry) => entry.term);
        expect(passage.preview.length).toBeGreaterThanOrEqual(3);
        expect(passage.preview.length).toBeLessThanOrEqual(6);
        expect(passage.preview.every((term) => terms.includes(term))).toBe(
          true,
        );
      });

      it("splits read-aloud parts that each fit one 30-second check", () => {
        const covered = passage.checkSegments.flat();
        expect(covered).toEqual(passage.sentences.map((_, index) => index));
        for (const segment of passage.checkSegments) {
          const text = segmentText(passage, segment);
          expect(wordCount(text)).toBeLessThanOrEqual(MAX_SEGMENT_WORDS);
          expect(text.length).toBeLessThanOrEqual(500);
        }
      });

      it("has answerable comprehension questions", () => {
        expect(passage.questions).toHaveLength(
          isSchoolText(passage.id) ? 4 : 2,
        );
        for (const question of passage.questions) {
          expect(question.options.length).toBeGreaterThanOrEqual(3);
          expect(question.answer).toBeGreaterThanOrEqual(0);
          expect(question.answer).toBeLessThan(question.options.length);
        }
      });
    });

  it("prefers the longer glossary phrase where terms overlap", () => {
    const spans = glossSpans("I leave home at a quarter to eight.", [
      { term: "eight", zh: "八" },
      { term: "a quarter to eight", zh: "7:45" },
    ]);
    expect(spans).toEqual([
      { start: 4, end: 8, entry: { term: "a quarter to eight", zh: "7:45" } },
    ]);
  });
});
