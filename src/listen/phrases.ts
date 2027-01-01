/**
 * Finds the course glossary terms inside one line of dialogue, so that tapping any word of
 * "look into" or "held everything up" opens the meaning used here before the single word.
 */
import { normalizeWord, tokenize } from "../reader/text";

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

/** Base, then every form that is not regular. */
const IRREGULAR: Record<string, string[]> = Object.fromEntries(
  "be am is are was were been being,beat beaten,become became,begin began begun,bite bit bitten,blow blew blown,break broke broken,bring brought,build built,buy bought,catch caught,choose chose chosen,come came,cut cutting,deal dealt,do does did done,draw drew drawn,drink drank drunk,drive drove driven,eat ate eaten,fall fell fallen,feed fed,feel felt,fight fought,find found,fly flew flown flies,forget forgot forgotten,freeze froze frozen,get got gotten,give gave given,go went gone goes,grow grew grown,hang hung,have has had,hear heard,hide hid hidden,hold held,keep kept,know knew known,lay laid,lead led,leave left,lend lent,lie lay lain lying,lose lost,make made,mean meant,meet met,pay paid,put putting,ride rode ridden,ring rang rung,rise rose risen,run ran,say said,see saw seen,sell sold,send sent,set setting,shake shook shaken,show shown,sing sang sung,sit sat,sleep slept,speak spoke spoken,spend spent,stand stood,steal stole stolen,stick stuck,swim swam swum,take took taken,teach taught,tear tore torn,tell told,think thought,throw threw thrown,understand understood,wake woke woken,wear wore worn,win won,write wrote written"
    .split(",")
    .map((verb) => verb.split(" "))
    .map(([base, ...forms]) => [base, forms]),
);

/** True when `word` is `base` or one of its regular or listed forms. */
export function isFormOf(word: string, base: string): boolean {
  if (word === base || word === `${base}'s`) return true;
  if (IRREGULAR[base]?.includes(word)) return true;
  if (base.length < 3) return false;
  const stems = [base];
  if (base.endsWith("e")) stems.push(base.slice(0, -1));
  if (/[^aeiou]y$/.test(base)) stems.push(`${base.slice(0, -1)}i`);
  if (/[aeiou][bdglmnprt]$/.test(base)) stems.push(base + base.at(-1));
  return stems.some(
    (stem) =>
      word.startsWith(stem) &&
      ["s", "es", "d", "ed", "ing"].includes(word.slice(stem.length)),
  );
}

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
