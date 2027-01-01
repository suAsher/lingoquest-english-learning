/**
 * Finds the course glossary terms inside one line of dialogue, so that tapping any word of
 * "look into" or "held everything up" opens the meaning used here before the single word.
 */
import { normalizeWord, tokenize } from "../reader/text";
import { isFormOf } from "./forms";

export interface PhraseEntry {
  term: string;
  zh: string;
}

/** Slots in a dictionary form: "copy someone on", "get something off the". */
const SLOTS = new Set(["someone", "somebody", "something", "sb", "sth"]);
const MAX_OBJECT = 4;
/** An object may split these from their verb: "push the whole launch back". */
const PARTICLES = new Set(
  "up out off on in down back over away into through".split(" "),
);
const DETERMINERS = new Set(
  "a an the this that my your our his her their".split(" "),
);

export { isFormOf } from "./forms";

type TermPart = { word: string; gap: number };

/** Each word of the term, with how many words may be inserted before it. */
function termParts(term: string): TermPart[] {
  // "put on (an event)" names one sense only, so its words must stay together.
  const note = term.includes("(");
  const words = tokenize(term.replace(/\([^)]*\)/g, " ")).map((token) =>
    normalizeWord(token.text),
  );
  const parts: TermPart[] = [];
  let slot = false;
  for (const word of words) {
    if (words.length > 1 && SLOTS.has(word)) {
      slot = true;
      continue;
    }
    const split = parts.length === 1 && PARTICLES.has(word) && !note;
    parts.push({
      word,
      gap: slot
        ? MAX_OBJECT
        : split
          ? 3
          : words.length > 2 && parts.length
            ? 1
            : 0,
    });
    slot = false;
  }
  return parts;
}

const sameWord = (word: string, base: string) =>
  isFormOf(word, base) || (DETERMINERS.has(base) && DETERMINERS.has(word));

function matchFrom(words: string[], term: TermPart[], start: number) {
  if (!sameWord(words[start], term[0].word)) return null;
  const found = [start];
  for (const { word, gap } of term.slice(1)) {
    const from = found[found.length - 1] + 1;
    const at = words.findIndex(
      (item, index) =>
        index >= from && index <= from + gap && sameWord(item, word),
    );
    if (at < 0) return null;
    found.push(at);
  }
  return found;
}

/** Glossary entry for each token index of the line. Longer and unbroken phrases win. */
export function phraseTokens<T extends PhraseEntry>(
  line: string,
  glossary: readonly T[],
): Map<number, T> {
  const words = tokenize(line).map((token) => normalizeWord(token.text));
  const matches = glossary.flatMap((entry) => {
    const term = termParts(entry.term);
    if (!term.length) return [];
    return words.flatMap((_, start) => {
      const found = matchFrom(words, term, start);
      return found
        ? [
            {
              entry,
              found,
              gap: found[found.length - 1] - start + 1 - term.length,
            },
          ]
        : [];
    });
  });
  matches.sort((a, b) => b.found.length - a.found.length || a.gap - b.gap);
  const result = new Map<number, T>();
  for (const { entry, found } of matches)
    if (found.every((index) => !result.has(index)))
      for (const index of found) result.set(index, entry);
  return result;
}
