/**
 * What a sentence affirms and what it rules out. "Orange juice, not water" asks for juice,
 * although it names both. Every check that compares meanings reads it here, so that a word is
 * never taken for the opposite of how it was used.
 */
import { expandedSentence } from "./answer-key";

const NOT =
  /^(?:not|never|no|nobody|nothing|neither|nor|without|nowhere|none|hardly|otherthan)$/;
const DIETS =
  "tree nut|peanut|nut|almond|cashew|walnut|dairy|lactose|milk|cheese|cream|butter|egg|seafood|shellfish|fish|shrimp|prawn|crab|gluten|wheat|soya|soy|sesame|meat|pork|beef|chicken|sugar|salt|alcohol";
const HOW =
  "(?:(?:very |really |quite )?(?:bad|badly|severe|severely|serious|seriously|strong|strongly|mild|slight|terrible|very|really|highly|also) )?";
const DENIES =
  "(?:\\b(?:do|does|did|am|is|are|was|were|have|has)(?: not|n't)|\\bnot|\\bnever|\\bno longer)";
const food = (source: string) => new RegExp(source, "gi");
/**
 * Every way of saying that somebody must not have a food, in one plain way: "can not eat nuts".
 * An allergy names the food without asking for it, and "I'm not allergic to nuts" rules out
 * nothing.
 */
const KEPT_OFF: [RegExp, string][] = [
  [
    food(
      `${DENIES} (?:have |got )?(?:an? |any )?${HOW}(?:(?:${DIETS})s? )?(?:allergy|allergies|allergic|intoleran\\w+)(?: to (?:any |the )?(?:${DIETS})s?)?`,
    ),
    " ",
  ],
  [food("\\blactose[- ]intoleran\\w+"), "can not eat dairy"],
  [
    food(
      `\\b(?:(?:have|has|having|had|with|got|there is|there's) )?(?:an? |any |the |my |his |her |our )?${HOW}(${DIETS})s?[- ](?:allergy|allergies|intolerance)\\b`,
    ),
    "can not eat $1",
  ],
  [
    food(
      `\\b(?:(?:have|has|having|had|with|got) )?(?:an? |any |the |my |his |her |our )?${HOW}(?:allergy|allergies|intolerance|(?:allergic )?reactions?) to (?=(?:any |the |all )?(?:${DIETS}))`,
    ),
    "can not eat ",
  ],
  [food(`\\b${HOW}(?:allergic|intolerant|sensitive) to\\b`), "can not eat"],
  [
    food(`\\b${HOW}(${DIETS})s?[- ](?:allergic|intolerant)\\b`),
    "can not eat $1",
  ],
  [
    food(
      "\\b(?:am |is |are )?(?:unable|not able|not allowed) to (?:eat|have|drink)\\b",
    ),
    "can not eat",
  ],
  [
    food(
      "\\b(?:avoid(?:s|ing)?|(?:stay|keep|steer)(?:ing|s)? (?:away from|clear of|off)|react(?:s|ing)?(?: badly| very badly)? to)\\b(?= (?:any |the |all |eating |food with )?(?:" +
        DIETS +
        "))",
    ),
    "can not eat",
  ],
  [
    food(
      `\\b((?:eating )?(?:${DIETS})s?) (?:makes?|made) (me|him|her|us|them|my \\w+) (?:\\w+ )?(?:sick|ill|unwell)\\b`,
    ),
    "can not eat $1",
  ],
];

/** A new clause begins with one of these. */
const SUBJECT = "(?:i|we|you|he|she|it|they|can|could|please|then|let)";

/** Fixed ways of saying it, in plain terms. The first group only looks like a "not". */
function plainly(text: string): string {
  return (
    KEPT_OFF.reduce(
      (said, [from, to]) => said.replace(from, to),
      text.replace(/[’‘`]/g, "'"),
    )
      .replace(/\b([ap])\.\s?m\.?/gi, "$1m")
      .replace(/\bnot (?:very |too |that )?far(?: away)? from\b/gi, "near")
      .replace(
        /\b(?:no (?:thanks|thank you|problem|worries|need)|not only|can(?:'t|not) wait|(?:i'm |i am )?not sure|(?:i )?(?:don't|do not) (?:know|mind|worry)|never mind|why (?:don't|not)|no doubt|(?:don't|do not) forget)\b/gi,
        " ",
      )
      .replace(new RegExp(`\\b(${DIETS})s?[- ]free\\b`, "gi"), "without $1")
      .replace(/\bfree (?:of|from)\b/gi, "without")
      .replace(/\b(?:instead of|rather than)\b/gi, ", otherthan")
      // "with no meat and water to drink", "no nuts and a coffee": what follows "and" is a thing
      // of its own, so the "no" ends before it.
      .replace(
        /\b(no|without) ([a-z]+(?: [a-z]+)?) and (?=(?:[a-z]+ ){1,3}(?:to drink|to go|as (?:a|my) (?:drink|main|side))\b|(?:a|an|some|one|two|my|the|plenty|lots)\b)/gi,
        "$1 $2, ",
      )
      // "not after lunch but before lunch": the first is ruled out, the second is meant.
      .replace(
        new RegExp(
          `\\bnot\\b((?:(?!\\b(?:not|but)\\b)[^,.;!?])+)\\bbut\\b(?! ${SUBJECT}\\b)`,
          "gi",
        ),
        ", otherthan$1,",
      )
  );
}

const BREAK = new RegExp(
  `[,;!?—–]|[.:](?!\\d)| - |\\bbut\\b|\\b(?:because|if|whether|when|though|although|which|who)\\b|\\b(?:and|so)\\b(?= ${SUBJECT}\\b)`,
  "i",
);
/** The parts of a sentence in which one "not" can reach. */
const clausesOf = (text: string): string[] =>
  plainly(text)
    .split(BREAK)
    .map((part) => part.trim())
    .filter((part) => /[a-z0-9]/i.test(part));
const wordsOf = (clause: string) =>
  expandedSentence(clause).split(" ").filter(Boolean);
/** "isn't it?" asks for a nod, it denies nothing. */
const TAG =
  /^(?:is|are|was|were|do|does|did|can|could|will|would|have|has|should) not (?:it|you|he|she|they|we|that|i)$/;
/** ", not by the door": only what it is not. "Not until Friday" is a time of its own. */
const RULED_OUT =
  /^(?:and |or )?(?:not|no|without)\b(?! (?:until|later|yet|really|too|very|i|we|you|he|she|it|they)\b)/;
/** Said as "instead of", "rather than" or "not … but …", wherever it stands. */
const RATHER = /^otherthan\b/;

interface Word {
  word: string;
  yes: boolean;
  /** Ruled out by a part that only says what it is not. */
  sure?: true;
  /** After "no meat and": it can also be meant as wanted. */
  maybe?: true;
}
function read(text: string): Word[] {
  const found: Word[] = [];
  for (const sentence of plainly(text).split(/[.!?](?!\d)/)) {
    const from = found.length;
    for (const clause of clausesOf(sentence)) {
      const words = wordsOf(clause);
      const joined = words.join(" ");
      if (TAG.test(joined)) continue;
      const at = words.findIndex((word) => NOT.test(word));
      const after = at < 0 ? [] : words.slice(at + 1);
      // "I'd love to come, but I can't": the "not" reaches back.
      const nobody =
        !after.length && /^(?:nobody|nothing|none|nowhere)$/.test(words[at]);
      if (at > 0 && !nobody && !after.some((word) => word.length > 2))
        found.push(
          ...found.slice(from).map(({ word }) => ({ word, yes: false })),
        );
      // "no nuts and dairy" rules out both, "no meat and water" probably does not. Nobody can tell.
      const and =
        words[at] === "no" || words[at] === "without"
          ? words.indexOf("and", Math.max(at, 0))
          : -1;
      const sure =
        RATHER.test(joined) || (RULED_OUT.test(joined) && from < found.length);
      words.forEach((word, i) => {
        if (!NOT.test(word))
          found.push({
            word,
            // "I learned a lot from nobody" denies all of it.
            yes: at < 0 || (i < at && !nobody),
            ...(sure ? { sure: true as const } : {}),
            ...(and > at && i > and ? { maybe: true as const } : {}),
          });
      });
    }
  }
  return found;
}

/**
 * The text without the parts that only say what it is not. What is left is the claim itself, and
 * a claim made with "not" stays as it is.
 */
export function claimOf(text: string): string {
  const said = plainly(text)
    .split(/(?<=[.!?])(?!\d)/)
    .map((sentence) => {
      const end = /[.!?]\s*$/.exec(sentence)?.[0].trim() ?? "";
      const clauses = clausesOf(sentence);
      // "No nuts, please." comes first and is the claim itself.
      const kept = clauses.filter((clause, i) => {
        const said = expandedSentence(clause);
        return !RATHER.test(said) && !(i > 0 && RULED_OUT.test(said));
      });
      return (kept.length ? kept : clauses).join(", ") + end;
    })
    .filter((sentence) => /[a-z0-9]/i.test(sentence));
  return said.join(" ");
}

export type Stance = "yes" | "no" | "both" | null;
/** How a sentence stands to a word or a phrase: affirmed, ruled out, or not mentioned. */
export function stanceOf(text: string, phrase: string): Stance {
  const wanted = wordsOf(phrase).filter((word) => !NOT.test(word));
  const words = read(text);
  let yes = false;
  let no = false;
  for (let i = 0; i + wanted.length <= words.length; i += 1)
    if (wanted.every((word, k) => alike(words[i + k].word, word))) {
      if (words[i].yes) yes = true;
      else no = true;
    }
  return yes && no ? "both" : yes ? "yes" : no ? "no" : null;
}
/** Ruled out only by a "no" in front of something else: "no meat and water". */
export function unclear(text: string, phrase: string): boolean {
  const wanted = wordsOf(phrase).filter((word) => !NOT.test(word));
  const said = read(text).filter(({ word }) =>
    wanted.some((item) => alike(word, item)),
  );
  return said.length > 0 && said.every(({ maybe }) => maybe);
}
const alike = (a: string, b: string) =>
  a === b || a === `${b}s` || b === `${a}s`;

/**
 * A word both sentences use, affirmed in one and ruled out in the other. `sure` when the answer
 * rules it out in so many words: "not by the window".
 */
export function turnedWord(
  reference: string,
  answer: string,
  counts: (word: string) => boolean,
  same: (a: string, b: string) => boolean = alike,
): { word: string; sure: boolean } | null {
  const wanted = read(reference);
  const given = read(answer);
  for (const word of new Set(wanted.map((item) => item.word))) {
    if (!counts(word)) continue;
    const here = wanted.filter((item) => same(item.word, word));
    const there = given.filter((item) => same(item.word, word));
    if (!there.length) continue;
    const all = (list: Word[], yes: boolean) =>
      list.every((item) => item.yes === yes);
    if (all(here, true) && all(there, false))
      return { word, sure: there.some((item) => item.sure) };
    if (all(here, false) && all(there, true)) return { word, sure: false };
  }
  return null;
}
/** The words that are affirmed. */
export const affirmed = (text: string): string[] =>
  read(text).flatMap(({ word, yes }) => (yes ? [word] : []));
/** The word a "not" stands before: "finished" in "I haven't finished the report". */
export function deniedFirst(
  text: string,
  counts: (word: string) => boolean,
): string | null {
  for (const clause of clausesOf(text)) {
    const words = wordsOf(clause);
    const at = words.findIndex((word) => NOT.test(word));
    if (at < 0) continue;
    const found = words
      .slice(at + 1)
      .find((word) => !NOT.test(word) && word.length > 2 && counts(word));
    if (found) return found;
  }
  return null;
}
