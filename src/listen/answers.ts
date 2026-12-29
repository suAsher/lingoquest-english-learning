/**
 * Text checks for typed or transcribed answers. They compare words only: they cannot
 * judge grammar, meaning or pronunciation, and the screens say so.
 */
import { expandedSentence } from "../study/answer-key";
import type { ListenEpisode, ListenQuestion } from "./types";

const WORD = /[A-Za-z\d]+(?:['’][A-Za-z\d]+)*/g;

export const answerTokens = (text: string) =>
  (text.match(WORD) ?? []).map((word) => word.toLowerCase().replace(/’/g, "'"));

export type Verdict = "match" | "close" | "differs";

const NEGATION =
  /\b(?:not|never|no|nobody|nothing|neither|nor|without|nowhere|none)\b/g;
export const changedNegation = (a: string, b: string) =>
  (expandedSentence(a).match(NEGATION) ?? []).join(" ") !==
  (expandedSentence(b).match(NEGATION) ?? []).join(" ");

/** The word diff is a hint. Only an ordered match counts as the reference sentence. */
export function compareToReference(
  reference: string,
  answer: string,
): { verdict: Verdict; missing: string[]; extra: string[] } {
  const target = expandedSentence(reference);
  const response = expandedSentence(answer);
  const expected = target ? target.split(" ") : [];
  const given = response ? response.split(" ") : [];
  const pool = [...given];
  const missing: string[] = [];
  for (const word of expected) {
    const at = pool.indexOf(word);
    if (at >= 0) pool.splice(at, 1);
    else missing.push(word);
  }
  const share = expected.length
    ? (expected.length - missing.length) / expected.length
    : 0;
  const verdict: Verdict =
    target && target === response
      ? "match"
      : share >= 0.6 && !changedNegation(target, response)
        ? "close"
        : "differs";
  return { verdict, missing, extra: pool };
}

/** Find the quoted evidence in the authored explanation, independent of punctuation.
 * If the content ever changes, prefer replaying the whole dialogue to guessing. */
export function questionLine(
  episode: Pick<ListenEpisode, "lines">,
  question: ListenQuestion,
): number {
  const phrase = (text: string) => " " + answerTokens(text).join(" ") + " ";
  const quotes = (question.whyZh.match(/[A-Za-z][ A-Za-z0-9’'.,?!$-]+/g) ?? [])
    .filter((part) => answerTokens(part).length >= 2)
    .sort((a, b) => b.length - a.length);
  for (const quote of quotes) {
    const line = episode.lines.findIndex((item) =>
      phrase(item.en).includes(phrase(quote)),
    );
    if (line >= 0) return line;
  }
  return -1;
}

/** Fixed words must occur in order, with an actual completion and no reversed polarity. */
export function checkFrame(frame: string[], sample: string, answer: string) {
  const words = answerTokens(expandedSentence(answer));
  const expected = answerTokens(expandedSentence(frame.join(" ")));
  let cursor = 0;
  const missed = expected.filter((word) => {
    const at = words.indexOf(word, cursor);
    if (at === -1) return true;
    cursor = at + 1;
    return false;
  });
  const negated = changedNegation(sample, answer);
  return {
    matched: !negated && !missed.length && words.length > expected.length,
    negated,
    missed,
  };
}

/** Whether a retelling is still a list of prompt words, or how many sentences it has. */
export function checkRetelling(keywords: readonly string[], answer: string) {
  const prompts = new Set(keywords.flatMap(answerTokens));
  const added = answerTokens(answer).filter((word) => !prompts.has(word));
  const sentences = answer
    .split(/[.!?]+(?:\s|$)|\n+/)
    .filter((part) => answerTokens(part).length > 1).length;
  if (added.length < 3)
    return {
      incomplete: true,
      message: "现在还只是提示词。用完整的句子说说谁、做了什么、结果怎样。",
    };
  return {
    incomplete: false,
    message:
      sentences < 3
        ? `你写了 ${sentences || 1} 句。看看经过和结果有没有说到，可以再补一两句。`
        : "对照故事自查：人物、经过和结果都说清楚了吗？",
  };
}

/** A learner's own preference or experience need not share a single sample word. */
export function isPersonalQuestion(prompt: string) {
  return /\b(?:you|your|yourself|yours)\b/i.test(prompt);
}

/**
 * Which keywords the answer contains. `same` lets inflected forms count ("went" for
 * "go") when a lemma lookup is available.
 */
export function keywordCoverage(
  keywords: readonly string[],
  answer: string,
  same: (a: string, b: string) => boolean = (a, b) => a === b,
): { hit: string[]; missed: string[] } {
  const given = answerTokens(answer);
  const hit: string[] = [],
    missed: string[] = [];
  for (const keyword of keywords)
    (given.some((word) => same(word, keyword.toLowerCase()))
      ? hit
      : missed
    ).push(keyword);
  return { hit, missed };
}

const list = (words: string) => new Set(words.split(" "));
/** Facts a rewording must keep. Everything else is left to the learner's own judgement. */
const FACTS = [
  list("monday tuesday wednesday thursday friday saturday sunday"),
  list(
    "january february april june july august september october november december",
  ),
  list("today tomorrow yesterday tonight"),
  list("morning afternoon evening"),
  list(
    "two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fifty sixty hundred thousand",
  ),
];
const NUMBERS = FACTS[4];
/** A sentence never stops at the first group. The second can end a full one: "I'd like to." */
const NEVER_LAST = list(
  "a an the my your our their and or but if because of than into from i we they",
);
const RARELY_LAST = list("could would should will must might may shall can to");
const SHORT = 3;
const FUNCTION_WORDS = list(
  "a an the this that these those i you he she it we they me him her us them my your our their its to of in on at for with from by and or but if so is am are was were be been do does did have has had will would can could should just really very there here some any not",
);

const DIGITS = [
  "zero one two three four five six seven eight nine ten eleven twelve",
].flatMap((words) => words.split(" "));
/** "3" and "three" are the same number. */
const plain = (word: string) =>
  /^\d+$/.test(word)
    ? (DIGITS[Number(word)] ?? word)
    : word.replace(/'s$|'$/, "");

/** How many more are asked for: "one more tester", "another tester" and "an extra tester" agree. */
function amountMore(words: string[]): string | null {
  const value = (word: string | undefined) => {
    const base = plain(word ?? "");
    return base === "a" || base === "an"
      ? "one"
      : base === "one" || NUMBERS.has(base) || /^\d+$/.test(base)
        ? base
        : null;
  };
  for (const [i, word] of words.entries()) {
    if (word === "another") return value(words[i + 1]) ?? "one";
    if (word === "more" && value(words[i - 1])) return value(words[i - 1]);
    if (word === "extra" || word === "additional")
      return value(words[i - 1]) ?? value(words[i + 1]);
  }
  return null;
}
const digit = (word: string) => {
  const at = DIGITS.indexOf(word);
  return at < 0 ? word : String(at);
};
const MORE = list("one more another extra additional");

const NAME = /\b[A-Z][a-z]+\b/g;
const NOT_NAMES =
  /^(?:I|Mr|Mrs|Ms|Dr|English|Chinese|January|February|March|April|May|June|July|August|September|October|November|December|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?)$/;
/** People named inside a sentence. A capital at its start proves nothing. */
const namesIn = (text: string) =>
  [...text.matchAll(NAME)]
    .filter(
      ({ 0: word, index }) =>
        !NOT_NAMES.test(word) && !/(?:^|[.!?]\s*)$/.test(text.slice(0, index)),
    )
    .map(([word]) => word);
/** "ask Tom to join" hands the action to somebody else. */
const HAND_OVER =
  /\b(?:ask|tell|get|want|invite|remind)(?:s|ed|ing)?\s+(?!me\b|us\b)(\w+)\s+to\s+\w+/i;

/** A question about who acts, when that seems to have changed. */
function whoActs(reference: string, answer: string): string | null {
  const known = new Set(namesIn(reference));
  const added = namesIn(answer).find((name) => !known.has(name));
  const asked = !HAND_OVER.test(reference) && HAND_OVER.exec(answer)?.[1];
  if (asked) return `你写的是让 ${asked} 去做。原来的意思是谁来做这件事？`;
  if (added)
    return `你的句子里多了 ${added}，参考里没有提到。这件事原来是谁来做？`;
  const missing = [...known].find(
    (name) =>
      !namesIn(answer).includes(name) &&
      !new RegExp(`\\b${name}\\b`, "i").test(answer),
  );
  return missing ? `参考里提到了 ${missing}，你的句子里说清是谁了吗？` : null;
}
function factOf(word: string, group: number): string | null {
  const base = plain(word);
  if (FACTS[group].has(base)) return base;
  if (group === 0 && FACTS[0].has(base.replace(/s$/, "")))
    return base.replace(/s$/, "");
  return FACTS[group] === NUMBERS && /^\d+$/.test(base) ? base : null;
}
const factsIn = (words: string[], group: number) => [
  ...new Set(words.flatMap((word) => factOf(word, group) ?? [])),
];
const capital = (word: string) =>
  FACTS[0].has(word) || FACTS[1].has(word)
    ? word[0].toUpperCase() + word.slice(1)
    : word;

/** Words that turn a sentence round. Only clear pairs: anything arguable stays with the learner. */
const OPPOSITES = [
  "hot warm|cold cool",
  "big large huge|small little tiny",
  "long tall|short",
  "high|low",
  "early earlier|late later",
  "fast quick quickly|slow slowly",
  "easy|hard difficult",
  "good great nice|bad terrible awful",
  "better|worse",
  "best|worst",
  "right correct|wrong",
  "left|right",
  "open|closed shut",
  "always|never",
  "more|less fewer",
  "many|few",
  "new|old",
  "young|old",
  "happy glad|sad unhappy upset",
  "full|empty",
  "cheap cheaper|expensive",
  "buy|sell",
  "start begin|finish stop end",
  "love like|hate dislike",
  "same|different",
  "inside|outside",
  "upstairs|downstairs",
  "near|far",
  "safe|dangerous",
  "strong|weak",
  "heavy|light",
  "clean|dirty",
  "noisy loud|quiet",
  "busy|free",
  "remember|forget",
  "win|lose",
  "before|after",
  "with|without",
  "arrive|leave",
].map((pair) => pair.split("|").map((side) => side.split(" ")));

/** A word of the reference and the opposite one written in its place. */
function opposite(
  expected: string[],
  given: string[],
): [string, string] | null {
  const only = (side: string[], here: string[], there: string[]) =>
    side.find((word) => here.includes(word) && !there.includes(word));
  for (const [one, other] of OPPOSITES)
    for (const [from, to] of [
      [one, other],
      [other, one],
    ]) {
      const wanted = only(from, expected, given);
      const written = only(to, given, expected);
      // A synonym of the wanted word in the answer means nothing was turned round.
      if (wanted && written && !from.some((word) => given.includes(word)))
        return [wanted, written];
    }
  return null;
}

const GROUP_CAUSES = ["time", "time", "time", "time", "number"] as const;

export interface PatternCheck {
  /** `self` asks the learner, `incomplete` lets them finish the same sentence. */
  outcome: "match" | "wrong" | "self" | "incomplete";
  message: string;
  /** With "self": something clearly differs, so changing it comes before judging it. */
  doubt?: true;
  /** The kind of mistake, given only with "wrong". */
  cause?: import("../study/causes").Cause;
}

/** The app can name what is off, so the learner is asked to change it first. */
export const needsFix = (check: PatternCheck) =>
  check.outcome === "wrong" || Boolean(check.doubt);

/**
 * Feedback for a sentence built on a pattern. A translation has a fixed meaning, while a
 * situation is open, so a different day is an error in the first and a question in the second.
 */
export function checkPattern(
  kind: "translate" | "situation",
  frame: string[],
  reference: string,
  answer: string,
): PatternCheck {
  const expected = answerTokens(expandedSentence(reference));
  const given = answerTokens(expandedSentence(answer));
  if (expandedSentence(reference) === expandedSentence(answer))
    return { outcome: "match", message: "和例句一致。" };

  const used = checkFrame(frame, reference, answer);
  // Every published reference uses its frame; skip the hint if one ever does not.
  if (
    used.missed.length &&
    !checkFrame(frame, reference, reference).missed.length
  )
    return {
      outcome: "wrong",
      message: `还没用上句型，按顺序用上这些词：${used.missed.join("、")}。`,
    };
  const frameWords = answerTokens(expandedSentence(frame.join(" ")));
  const last = given[given.length - 1];
  const added = given.length - frameWords.length;
  if (
    added <= 0 ||
    NEVER_LAST.has(last) ||
    (RARELY_LAST.has(last) && added <= SHORT)
  )
    return {
      outcome: "incomplete",
      message: "这句话还没说完。想表达什么？接着写完再核对。",
    };
  /** A situation is open, so there the learner decides and no mistake is noted. */
  const differs = (
    message: string,
    cause: NonNullable<PatternCheck["cause"]>,
  ): PatternCheck =>
    kind === "translate"
      ? { outcome: "wrong", message, cause }
      : { outcome: "self", message, doubt: true };
  if (used.negated)
    return differs(
      "肯定和否定与参考不同，检查一下有没有改变原意。",
      "negation",
    );

  for (const group of FACTS.keys()) {
    const wanted = factsIn(expected, group);
    const written = factsIn(given, group);
    const missing = wanted.filter((fact) => !written.includes(fact));
    const other = written.filter((fact) => !wanted.includes(fact));
    if (!missing.length) continue;
    if (other.length)
      return differs(
        `参考里是 ${missing.map(capital).join("、")}，你写的是 ${other.map(capital).join("、")}，请核对。`,
        GROUP_CAUSES[group],
      );
    if (kind === "translate" && group < 2)
      return {
        outcome: "wrong",
        message: `还没说出 ${missing.map(capital).join("、")}。`,
        cause: GROUP_CAUSES[group],
      };
  }
  const wantedMore = amountMore(expected);
  const writtenMore = amountMore(given);
  if (wantedMore && writtenMore && wantedMore !== writtenMore)
    return differs(
      `数量变了。参考是再要 ${digit(wantedMore)} 个，你写的是再要 ${digit(writtenMore)} 个。`,
      "number",
    );
  const turned = opposite(expected, given);
  if (turned && kind === "translate")
    return {
      outcome: "self",
      message: `参考里是 ${turned[0]}，你写的是 ${turned[1]}，意思可能反了。`,
      doubt: true,
    };
  const who = whoActs(reference, answer);
  if (kind === "situation")
    return {
      outcome: "self",
      message: who
        ? `句型用上了。${who}`
        : "句型用上了。意思说完整了吗，符合这个情境吗？",
      ...(who ? { doubt: true as const } : {}),
    };
  if (who)
    return {
      outcome: "self",
      message: `和例句说法不同。${who}`,
      doubt: true,
    };
  const sameAmount = wantedMore !== null && wantedMore === writtenMore;
  const words = new Set(given.map(plain));
  const absent = [
    ...new Set(
      expected.filter(
        (word) =>
          !FUNCTION_WORDS.has(word) &&
          !words.has(plain(word)) &&
          !(sameAmount && MORE.has(word)),
      ),
    ),
  ];
  return {
    outcome: "self",
    message: absent.length
      ? `和例句说法不同。例句还用了 ${absent.slice(0, 4).join("、")}，你的句子也说清这层意思了吗？`
      : "和例句说法不同，但用词都对得上。再看看是谁做、做什么，意思一样吗？",
  };
}
