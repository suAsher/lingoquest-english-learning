/**
 * Text checks for typed or transcribed answers. They compare words only: they cannot
 * judge grammar, meaning or pronunciation, and the screens say so.
 */
import { expandedSentence, sentencesIn } from "../study/answer-key";
import { grammarSlip, slipText } from "../study/grammar";
import {
  affirmed,
  claimOf,
  deniedFirst,
  stanceOf,
  turnedWord,
} from "../study/stance";
import { basesOf, isFormOf, sameLexeme } from "./forms";
import { answerTokens } from "./lines";

export { answerTokens, questionLine, quotedLines } from "./lines";

export type Verdict = "match" | "close" | "differs";

const NEGATION =
  /\b(?:not|never|no|nobody|nothing|neither|nor|without|nowhere|none)\b/g;
export const changedNegation = (a: string, b: string) => {
  const words = (text: string) =>
    (expandedSentence(claimOf(text)).match(NEGATION) ?? []).join(" ");
  return words(a) !== words(b);
};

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

/**
 * Two verbs of which one is the other with a "not": who did not catch a train missed it. A "not"
 * before one of them is read as the other one, so that the form of a sentence decides nothing.
 */
const COUNTER = [
  ["catch", "miss"],
  ["remember", "forget"],
  ["pass", "fail"],
  ["win", "lose"],
  ["accept", "refuse"],
  ["agree", "disagree"],
  ["move", "stop"],
  ["continue", "stop"],
  ["like", "dislike"],
  ["allow", "forbid"],
] as const;
const counterOf = (word: string): string | null => {
  for (const [one, other] of COUNTER) {
    if (isFormOf(word, one)) return other;
    if (isFormOf(word, other)) return one;
  }
  return null;
};
/** "I didn't catch the train" as "i miss the train". Other sentences stay as they are. */
export function straightened(text: string): string {
  return sentencesIn(text)
    .map((part) =>
      expandedSentence(part).replace(
        /\b(?:(?:do|does|did|can|could|will|would|have|has|had|am|is|are|was|were) )?(?:not|never)(?: (?:manage|able) to)? (\w+)\b/g,
        (whole, verb: string) => counterOf(verb) ?? whole,
      ),
    )
    .join(". ");
}
/** Between a "not" and what it denies: "no longer need", "not really like". */
const HOW_MUCH = new Set(
  "longer yet really any very much even quite actually ever all always".split(
    " ",
  ),
);
/**
 * Whether an answer denies what the reference says, or says what it denies. What counts is the
 * word the "not" stands before, never that there is a "not": "the traffic wasn't moving" denies
 * no traffic, and "I'll never forget it" only adds something.
 */
export function turnedOver(
  reference: string,
  answer: string,
): "surely" | "perhaps" | null {
  const parts = (text: string) =>
    sentencesIn(claimOf(straightened(text))).filter(Boolean);
  const wanted = parts(reference);
  const own = parts(answer);
  const words = (text: string) => answerTokens(expandedSentence(text));
  const bare = (text: string) =>
    words(text)
      .filter((word) => !/^(?:not|never|no)$/.test(word))
      .join(" ");
  let found: "perhaps" | null = null;
  for (const [here, there] of [
    [own, wanted],
    [wanted, own],
  ])
    for (const denying of here) {
      const verb = deniedFirst(
        denying,
        (word) => !FUNCTION_WORDS.has(word) && !HOW_MUCH.has(word),
      );
      for (const other of there) {
        if (!changedNegation(denying, other)) continue;
        // "I can't." for "I can.": nothing but the "not" is left to compare.
        if (bare(denying) === bare(other)) return "surely";
        if (!verb || !affirmed(other).some((word) => sameLexeme(word, verb)))
          continue;
        // Another sentence denies it too: both halves are there.
        if (there.some((item) => stanceOf(item, verb) === "no")) continue;
        if (overlap(words(denying), words(other)) >= 0.5) return "surely";
        found = "perhaps";
      }
    }
  return found;
}

/** Fixed words must occur in order, with an actual completion and no reversed polarity. */
export function checkFrame(frame: string[], sample: string, answer: string) {
  const words = answerTokens(expandedSentence(answer));
  const expected = answerTokens(expandedSentence(frame.join(" ")));
  let cursor = 0;
  const missed = expected.filter((word) => {
    // "learnt" is "learned", however it is spelled.
    const at = words.findIndex(
      (own, i) => i >= cursor && usual(own) === usual(word),
    );
    if (at === -1) return true;
    cursor = at + 1;
    return false;
  });
  const negated = turnedOver(sample, answer) === "surely";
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
  const sentences = sentencesIn(answer).filter(
    (part) => answerTokens(part).length > 1,
  ).length;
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

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const ROUND = "twenty thirty forty fifty sixty seventy eighty ninety".split(
  " ",
);
/** "35%" as it is said: "35 thirty five percent". The figure itself stays. */
export const figuresSaid = (text: string) =>
  text
    .replace(/(\d)\s?%/g, "$1 percent")
    .replace(/\bper cent\b/gi, "percent")
    .replace(/(?<![\d.,:])\d{1,2}(?![\d:]|[.,]\d)/g, (figure) => {
      const n = Number(figure);
      const said =
        n < 20
          ? ONES[n]
          : [ROUND[Math.floor(n / 10) - 2], n % 10 ? ONES[n % 10] : ""]
              .join(" ")
              .trim();
      return `${figure} ${said}`;
    });

/** How long a retelling is asked to be: never shorter than the sample that is shown after it. */
export function retellLength(sample: string): string {
  const sentences = sentencesIn(
    sample.replace(/\b(Mr|Mrs|Ms|Dr)\./g, "$1"),
  ).length;
  return `3 到 ${Math.max(5, sentences)} 句`;
}
/**
 * The pattern as it is used in one example. "Is anything slowing you down?" is no help for "Is
 * anything bothering you today?": there only the words both share are the pattern.
 */
export function patternTitle(
  title: string,
  frame: readonly string[],
  example: string,
): string {
  const own = answerTokens(title).filter(
    (word) => !FUNCTION_WORDS.has(word) && !MILD.has(word),
  );
  const used = answerTokens(example);
  if (
    !/^[A-Z][^…+]*[.!?]$/.test(title) ||
    own.every((word) => used.some((item) => sameLexeme(item, word)))
  )
    return title;
  const shared = answerTokens(frame.join(" ")).join(" ");
  return `${shared[0].toUpperCase()}${shared.slice(1)} …${title.endsWith("?") ? "?" : ""}`;
}

/**
 * Which keywords the answer contains. `same` lets inflected forms count ("went" for
 * "go") when a lemma lookup is available.
 */
export function keywordCoverage(
  keywords: readonly string[],
  answer: string,
  same: (a: string, b: string) => boolean = () => false,
): { hit: string[]; missed: string[] } {
  const given = answerTokens(figuresSaid(answer));
  const hit: string[] = [],
    missed: string[] = [];
  for (const keyword of keywords)
    (given.some(
      (word) =>
        same(word, keyword.toLowerCase()) ||
        sameLexeme(word, keyword.toLowerCase()),
    )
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
const GROUP_CAUSES = ["time", "time", "time", "time", "number"] as const;
const NUMBERS = FACTS[4];
/** A sentence never stops at the first group. The second can end a full one: "I'd like to." */
const NEVER_LAST = list(
  "a an the my your our their and or but if because of than into from i we they",
);
const RARELY_LAST = list("could would should will must might may shall can to");
const SHORT = 3;
/** Said in passing: leaving them out does not change what a sentence is about. */
const MILD = list(
  "please thank thanks sorry really maybe today now again also more some time minute moment bit little good nice great sure want need like get got let make know think going before after during until while when where what how look see take put",
);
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
  "bigger larger heavier|smaller lighter",
  "longer|shorter",
  "higher|lower",
  "faster quicker sooner|slower",
  "easier|harder",
  "warmer hotter|colder cooler",
  "stronger|weaker",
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
  "borrow|lend",
  "push|pull",
  "above|below",
  "winter|summer",
  "north|south",
  "east|west",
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

/** Who a sentence is about or for. "you" and "your" are one person, "him" and "her" are two. */
const PERSONS: Record<string, string> = Object.fromEntries(
  [
    "i me my mine myself",
    "you your yours yourself",
    "he him his himself",
    "she her hers herself",
    "they them their theirs",
    "we us our ours",
  ].flatMap((group) =>
    group.split(" ").map((word, _, all) => [word, all[0]] as const),
  ),
);
const OTHERS = list("he she they");
/**
 * Somebody of the reference is gone and somebody else stands there instead. "I", "we" and "you"
 * change places in ordinary rewordings ("works for me", "let's"), so one of the two has to be
 * a third person.
 */
function otherPerson(
  expected: string,
  answer: string,
): [string, string] | null {
  const people = (text: string) =>
    new Map(
      answerTokens(
        expandedSentence(text.replace(/\bthank you\b/gi, "")),
      ).flatMap((word) => {
        const own = word.replace(/['’].*$/, "");
        return PERSONS[own] ? [[PERSONS[own], own] as const] : [];
      }),
    );
  const wanted = people(expected);
  const written = people(answer);
  const gone = [...wanted].filter(([who]) => !written.has(who));
  const added = [...written].filter(([who]) => !wanted.has(who));
  for (const [from, was] of gone)
    for (const [to, now] of added)
      if (OTHERS.has(from) || OTHERS.has(to)) return [was, now];
  return null;
}

const BEFORE_NOUN = list(
  "a an the this that these those my your his her its our their some any another",
);
/** Words between "the" and its noun. */
const DESCRIBES = list(
  "first next last new old big small good nice other same right wrong large hot cold",
);
const NOT_NOUN = list(
  "is are was were be been am do does did have has had will would can could should may might must to of in on at by for from with about into and or but so than as if when because here there now today tomorrow tonight please too also just only very really not near close next instead more most little few lot bit thank thanks correct fine sure one",
);
/** "Turn off the TV" and "turn on the TV": the small word decides. */
const SWITCH =
  /\b(?:turn|switch|put)(?:s|ed|ing)?\b(?: \w+){0,3}? (on|off|up|down)\b/;
function switched(expected: string, answer: string): [string, string] | null {
  const wanted = SWITCH.exec(expandedSentence(expected))?.[1];
  const written = SWITCH.exec(expandedSentence(answer))?.[1];
  const pairs = [
    ["on", "off"],
    ["up", "down"],
  ];
  return wanted &&
    written &&
    pairs.some((pair) => pair.includes(wanted) && pair.includes(written)) &&
    wanted !== written
    ? [wanted, written]
    : null;
}

/** "I caught the train" where it was missed. */
function countered(reference: string, answer: string): [string, string] | null {
  const said = (text: string) => affirmed(straightened(text));
  const given = said(answer);
  for (const wanted of said(reference)) {
    const other = counterOf(wanted);
    if (!other || given.some((word) => sameLexeme(word, wanted))) continue;
    const written = given.find((word) => isFormOf(word, other));
    if (written)
      // As it was put: "not miss", where "catch" was read out of it.
      return [
        wanted,
        answerTokens(expandedSentence(answer)).some((word) => word === written)
          ? written
          : `not ${wanted}`,
      ];
  }
  return null;
}

const NEAR =
  /\b(?:near|nearby|beside|next to|close to|not far(?: away)? from|by (?:the|a|my|your|his|her|our|their))\b/;
const FAR =
  /\b(?:far(?: away)? from|(?:a )?long way (?:away )?from|away from)\b/;
/** Where something is, in the words both sentences use for it. */
function distance(expected: string, answer: string): [string, string] | null {
  const place = (text: string) => {
    const said = expandedSentence(text);
    const near = NEAR.exec(said)?.[0];
    // "not far from" is near, "not near" is a matter of "not".
    const far = FAR.exec(said.replace(/\bnot far(?: away)? from\b/g, ""))?.[0];
    return near && !far
      ? ([near, 1] as const)
      : far && !near
        ? ([far, 0] as const)
        : null;
  };
  const wanted = place(expected);
  const written = place(answer);
  return wanted && written && wanted[1] !== written[1]
    ? [wanted[0], written[0]]
    : null;
}
/** One small or plain word that turns the whole sentence round. */
function turnedRound(
  reference: string,
  answer: string,
): [string, string] | null {
  const words = (text: string) => answerTokens(expandedSentence(text));
  const found =
    switched(reference, answer) ??
    distance(reference, answer) ??
    opposite(affirmed(reference), affirmed(answer)) ??
    countered(reference, answer);
  if (!found) return null;
  // "my new phone" and "my old phone": the same thing with the opposite said of it.
  const beside = (text: string, word: string) =>
    words(text)[words(text).indexOf(word) + 1];
  const thing = beside(reference, found[0]);
  if (
    thing &&
    !FUNCTION_WORDS.has(thing) &&
    oneThing(thing, beside(answer, found[1]) ?? "")
  )
    return found;
  const about = found.flatMap((text) => text.split(" ")).concat("away", "next");
  const rest = (text: string) =>
    words(text).filter((word) => !about.includes(word));
  return overlap(rest(reference), rest(answer)) >= 0.5 ? found : null;
}

/** One word for another without any change of meaning, whatever the sentence. */
const SYNONYMS = [
  "phone telephone",
  "film movie",
  "shop store",
  "flat apartment",
  "lift elevator",
  "photo picture photograph",
  "near by beside",
  "begin start",
  "big large",
  "quick fast",
  "ok okay",
  "hi hello",
  "taxi cab",
  "colleague coworker",
  "bathroom restroom toilet",
  "tv television",
  "bike bicycle",
  "fridge refrigerator",
  "mother mum mom mummy mommy",
  "father dad daddy",
  "grandmother grandma granny",
  "grandfather grandpa",
  "maybe perhaps",
  "booking reservation",
  "book reserve",
  "booked reserved",
  "luggage baggage",
  "holiday vacation",
  "autumn fall",
  "grey gray",
  "rubbish trash garbage",
  "sofa couch",
  "colour color",
  "favourite favorite",
  "centre center",
  "email mail",
  "favour favor",
  "neighbour neighbor",
  "flavour flavor",
  "theatre theater",
  "metre meter",
  "programme program",
  "organise organize",
  "organised organized",
  "realise realize",
  "realised realized",
  "apologise apologize",
  "travelling traveling",
  "travelled traveled",
  "cancelled canceled",
  "practise practice",
  "plane airplane aeroplane",
  "football soccer",
  "trousers pants",
  "goodbye bye",
  "children kids",
  "learned learnt",
  "burned burnt",
  "dreamed dreamt",
  "spelled spelt",
  "smelled smelt",
  "leaned leant",
  "yes yeah yep",
].map((group) => group.split(" "));
export const usual = (word: string) => {
  const set = SYNONYMS.find((group) => group.includes(word));
  return set ? set[0] : word;
};
/** Whole expressions that say the same, and the short forms of speech. */
const SAID_SHORT: [RegExp, string][] = [
  [/\bnext to\b/g, "near"],
  [/\bthanks\b(?! to\b)/g, "thank you"],
  [/\banother (\w+) (\w+s)\b/g, "$1 more $2"],
  [
    /\b(two|three|four|five|six|seven|eight|nine|ten|\d+) (\w+s) more\b/g,
    "$1 more $2",
  ],
  [/\bwanna\b/g, "want to"],
  [/\bgonna\b/g, "going to"],
  [/\b(?:(?:have|has) got to|(?:have |has )?gotta)\b/g, "have to"],
  // Only after "ask for": nobody "does some help".
  [
    /\bask(s|ed|ing)? for (?:(?:a|some|any|your|a little|a bit of) )?(?:favou?r|help|hand)\b/g,
    "ask$1 for help",
  ],
];
/** The sentence with every such word replaced by one of them, and "next to" as "near". */
const canonical = (text: string) =>
  answerTokens(
    SAID_SHORT.reduce(
      (said, [from, to]) => said.replace(from, to),
      expandedSentence(text),
    ),
  )
    .map(usual)
    .join(" ");

/** Different words for one thing, as learners mix them. */
const SAME_THING = [
  "phone telephone mobile smartphone",
  "film movie",
  "shop store",
  "flat apartment",
  "lift elevator",
  "holiday vacation trip",
  "job work position",
  "meeting call",
  "photo picture",
  "bus coach",
  "test exam",
  "mail email message",
  "bill check",
  "doctor physician",
  "rubbish trash garbage",
  "colleague coworker teammate",
  "road street",
  "problem issue trouble",
  "bag suitcase luggage baggage",
  "form paper document",
  "toilet bathroom restroom washroom",
  "computer laptop pc",
  "tv television",
  "seat sit",
  "taxi cab car",
  "child kid",
  "boss manager",
  "sofa couch",
  "idea plan suggestion",
  "booking reservation",
  "money cash",
  "shop store market",
  "help favour hand",
  "partner spouse",
  "expense reimbursement claim cost",
  "number figure",
  "assistant clerk",
  "street road avenue",
  "garden yard",
  "gift present",
  "error mistake",
  "answer reply response",
  "goal aim target",
  "chance opportunity",
  "city town",
  "client customer",
  "cafe coffee shop",
  "drink beverage",
  "light lamp",
  "ship boat",
  "cinema theatre theater",
  "coat jacket",
].map(list);
const oneThing = (a: string, b: string) => {
  const base = (word: string) => plain(word).replace(/(?:ings?|ed|es|s)$/, "");
  return (
    base(a) === base(b) ||
    sameLexeme(plain(a), plain(b)) ||
    usual(base(a)) === usual(base(b)) ||
    SAME_THING.some((set) =>
      [a, b].every((word) =>
        [...set].some(
          (item) => base(item) === base(word) || isFormOf(plain(word), item),
        ),
      ),
    )
  );
};
/**
 * Everyday things of one kind. Two of a line cannot stand for each other, so a phone that became
 * a printer is pointed out. Two words that are in no line together may mean the same: nobody can
 * list every synonym, so there the learner compares.
 */
const ONE_KIND = [
  "mother father brother sister son daughter wife husband uncle aunt cousin grandmother grandfather parent baby",
  "friend boss manager doctor teacher student client guest neighbour nurse driver waiter colleague",
  "phone printer computer tablet camera tv fridge lift radio lamp light heater oven fan",
  "car bus train taxi bike plane ship boat subway ferry tram",
  "station airport library hospital school office hotel restaurant bank museum park market shop cafe cinema theatre gym church bakery pharmacy",
  "kitchen bathroom bedroom garden balcony garage hall",
  "door window wall floor roof table chair bed sofa desk shelf",
  "key wallet passport ticket phone umbrella bag coat hat shoe shirt jacket dress scarf glove watch ring",
  "coffee tea milk water juice beer wine soup salad bread rice pizza cake egg cheese meat fish chicken apple banana orange",
  "breakfast lunch dinner",
  "music football basketball tennis homework shopping",
  "report email letter contract invoice budget design slide schedule form book newspaper magazine",
  "dog cat bird horse fish rabbit",
  "head hand arm leg foot back tooth ear eye stomach throat knee",
  "room flat house",
  "dish laundry homework housework cooking shopping",
  "money time",
].map(list);
const otherKind = (a: string, b: string) => {
  const names = (word: string) => {
    const base = plain(word);
    return [base, base.replace(/s$/, ""), base.replace(/es$/, "")].map(usual);
  };
  return ONE_KIND.some((kind) => {
    const members = [...kind].map(usual);
    return [a, b].every((word) =>
      names(word).some((name) => members.includes(name)),
    );
  });
};
/** The things a sentence names after "the", "my", "a" …: the last word of each short group. */
function things(text: string): string[] {
  return text.split(/[.!?;,]+(?:\s|$)/).flatMap((part) => {
    const words = answerTokens(expandedSentence(part));
    return words.flatMap((word, start) => {
      if (!BEFORE_NOUN.has(word)) return [];
      const group: string[] = [];
      for (const next of words.slice(start + 1, start + 5)) {
        if (
          NOT_NOUN.has(next) ||
          BEFORE_NOUN.has(next) ||
          PERSONS[next] ||
          next.length < 3
        )
          break;
        if (!DESCRIBES.has(next)) group.push(next);
      }
      return group.length ? [group[group.length - 1]] : [];
    });
  });
}
const contentOf = (words: string[]) => [
  ...new Set(
    words.filter((word) => !FUNCTION_WORDS.has(word) && !NEGATIVE.test(word)),
  ),
];
/** How much two sentences have in common, apart from small words: 1 means the same words. */
function overlap(a: string[], b: string[]): number {
  const [one, two] = [contentOf(a), contentOf(b)];
  const [few, many] = one.length <= two.length ? [one, two] : [two, one];
  if (!many.length) return 0;
  const shared = few.filter((word) =>
    many.some((item) => oneThing(item, word)),
  );
  return shared.length / many.length;
}
const NEGATIVE = /^(?:no|not|never|none|nothing|nobody|cannot)$|n't$/;

/** After "the" or "a" these name no thing that could be another one. */
const NO_THING = list(
  "matter way same most kind lot help hand idea reason time day week month year morning afternoon evening night moment minute second hour while favour favor chance rest thing things stuff",
);
/** Things that are named without "the" or "a": "watch TV", "buy milk". */
const BARE_THINGS = list(
  "tv television dinner lunch breakfast music football basketball money coffee tea milk homework shopping",
);
/** The things an answer names that the reference does not. */
const newThings = (reference: string, answer: string) => {
  const said = answerTokens(expandedSentence(reference));
  const bare = answerTokens(expandedSentence(answer)).filter((word) =>
    BARE_THINGS.has(word),
  );
  return [...new Set([...things(answer), ...bare])].filter(
    (word) => !NO_THING.has(word) && !said.some((item) => oneThing(item, word)),
  );
};
/** "the phone" became "the printer". */
function otherThing(
  reference: string,
  answer: string,
): [string, string] | null {
  const said = (text: string) => answerTokens(expandedSentence(text));
  const missing = (from: string, to: string) =>
    things(from).find((word) => !said(to).some((item) => oneThing(item, word)));
  const gone = missing(reference, answer);
  const added = missing(answer, reference);
  return gone && added ? [gone, added] : null;
}

const opposed = ([wanted, written]: [string, string]) =>
  `参考里是 ${wanted}，你写的是 ${written}，意思可能反了。`;
/**
 * What an answer clearly turns round, for every exercise with a sentence to compare with. Only
 * plain contradictions: another wording is never one. Null when there is nothing to point at.
 */
export function contradiction(
  whole: string,
  written: string,
): {
  message: string;
  cause?: PatternCheck["cause"];
  /** It may be the same thing by another name. Only the learner can tell. */
  perhaps?: true;
} | null {
  const reversed = {
    message: "肯定和否定与参考相反，检查一下有没有说反。",
    cause: "negation" as const,
  };
  // "Didn't catch" is "missed" from here on.
  const evenly = (text: string) =>
    COUNTER.some((pair) =>
      answerTokens(text).some((word) =>
        pair.some((verb) => isFormOf(word, verb)),
      ),
    )
      ? straightened(text)
      : text;
  const own0 = answerTokens(expandedSentence(written));
  whole = evenly(whole);
  written = evenly(written);
  // A word that was only read out of "didn't …" is not shown as if it had been written.
  const asPut = (turned: [string, string]) =>
    own0.includes(turned[1].split(" ").at(-1)!)
      ? { message: opposed(turned) }
      : reversed;
  const ruledOut = turnedWord(
    whole,
    written,
    (word) => !FUNCTION_WORDS.has(word) && word.length > 2,
    oneThing,
  );
  // "by the door, not by the window" where the window was meant.
  if (ruledOut?.sure) return reversed;
  const reference = claimOf(whole);
  const answer = claimOf(written);
  const courteous = /\b(?:thank you|thanks|please)\b[^.!?]*[.!?]?/gi;
  const partsOf = (text: string) => sentencesIn(text.replace(courteous, ""));
  const parts = partsOf(reference);
  const own = partsOf(answer);
  // Two sentences can say a thing in halves. Then only one sentence turned round word for word
  // counts: comparing the halves would accuse wrongly.
  if (parts.length > 1 || own.length > 1) {
    const words = (text: string) => answerTokens(expandedSentence(text));
    const denied = (text: string) =>
      Boolean(expandedSentence(text).match(NEGATION));
    // Only a "not" brought into something said without one.
    const denies =
      !denied(reference) &&
      own.some((said) =>
        parts.some(
          (part) =>
            changedNegation(part, said) &&
            contentOf(words(part)).length > 1 &&
            overlap(words(part), words(said)) >= 0.65,
        ),
      );
    // One of the sentences says the opposite of one that was meant.
    // "A big dog gets two. A small dog gets one": each is held against the sentence it repeats.
    const near = (part: string, said: string) =>
      overlap(
        answerTokens(expandedSentence(part)),
        answerTokens(expandedSentence(said)),
      );
    const other = own
      .flatMap((said) =>
        parts.map((part) => {
          const turned = turnedRound(part, said);
          return turned &&
            !parts.some(
              (one) =>
                near(one, said) > near(part, said) && !turnedRound(one, said),
            )
            ? turned
            : null;
        }),
      )
      .find(Boolean);
    if (other) return asPut(other);
    if (denies && own.length === 1) return reversed;
    // Each sentence is held against the one it repeats: "I missed the bus" after the same excuse.
    for (const said of own) {
      const [part] = [...parts].sort((a, b) => near(b, said) - near(a, said));
      const against =
        part && near(part, said) >= 0.5 ? contradiction(part, said) : null;
      if (certain(against)) return against;
    }
    return null;
  }
  const expected = answerTokens(expandedSentence(reference));
  const given = answerTokens(expandedSentence(answer));
  // "I've lost it" and "I can't find it" agree. Only the same words with a "not" turn round.
  if (
    turnedOver(reference, answer) === "surely" ||
    (ruledOut && overlap(expected, given) >= 0.6)
  )
    return reversed;
  const turned =
    opposite(affirmed(reference), affirmed(answer)) ??
    switched(reference, answer) ??
    (turnedRound(reference, answer) as [string, string] | null);
  if (turned) return asPut(turned);
  // The same sentence with another number, day or time of day.
  for (const group of FACTS.keys()) {
    const wanted = factsIn(expected, group);
    const written = factsIn(given, group);
    const missing = wanted.filter((fact) => !written.includes(fact));
    const other = written.filter((fact) => !wanted.includes(fact));
    const rest = (words: string[], facts: string[]) =>
      words.filter((word) => !facts.includes(factOf(word, group) ?? ""));
    if (
      missing.length &&
      other.length &&
      overlap(rest(expected, wanted), rest(given, written)) >= 0.5
    )
      return {
        message: `参考里是 ${missing.map(capital).join("、")}，你写的是 ${other.map(capital).join("、")}，请核对。`,
        cause: GROUP_CAUSES[group],
      };
  }
  const person = otherPerson(reference, answer);
  if (person)
    return {
      message: `参考里说的是 ${person[0]}，你写的是 ${person[1]}，人变了。`,
      cause: "who",
    };
  const thing = otherThing(reference, answer);
  const rest = (words: string[]) =>
    words.filter((word) => word !== thing?.[0] && word !== thing?.[1]);
  if (thing && overlap(rest(expected), rest(given)) >= 0.5)
    return otherKind(...thing)
      ? {
          message: `参考里说的是 ${thing[0]}，你写的是 ${thing[1]}，说的不是同一样东西。`,
        }
      : {
          message: `参考里用的是 ${thing[0]}，你写的是 ${thing[1]}。对照中文看看，说的是同一个意思吗？`,
          perhaps: true,
        };
  return null;
}

const ZH_FIGURES: Record<string, string> = {
  一: "one",
  二: "two",
  两: "two",
  三: "three",
  四: "four",
  五: "five",
  六: "six",
  七: "seven",
  八: "eight",
  九: "nine",
  十: "ten",
  十一: "eleven",
  十二: "twelve",
  十五: "fifteen",
  二十: "twenty",
  三十: "thirty",
};
/**
 * A situation as the learner was told it. The English note can be less exact than the Chinese
 * one, which is what is on the screen: its days, numbers and lengths of time are added.
 */
export function settingText(en: string, zh: string): string {
  const days = [...zh.matchAll(/周([一二三四五六日天])/g)].map(
    ([, day]) =>
      [...FACTS[0]]["一二三四五六日".indexOf(day === "天" ? "日" : day)],
  );
  const figures = [
    ...zh.matchAll(
      /([一二两三四五六七八九十]{1,2})(?=个?(?:点|分钟|小时|天|周|次|人|位|块|美元))/g,
    ),
  ].flatMap(([, figure]) => ZH_FIGURES[figure] ?? []);
  const units = [
    /分钟/.test(zh) ? "minutes" : "",
    /小时/.test(zh) ? "hours" : "",
  ];
  return [en, ...days, ...figures, ...units].filter(Boolean).join(" ");
}

/** "five seconds" for "five minutes": the same number, another length of time. */
const UNIT_MINUTES: Record<string, number> = {
  second: 1 / 60,
  minute: 1,
  hour: 60,
  day: 1_440,
  week: 10_080,
  month: 43_200,
  year: 525_600,
};
const unitOf = (word: string) => {
  const base = plain(word).replace(/s$/, "");
  return UNIT_MINUTES[base] ? base : null;
};
interface Duration {
  said: string;
  unit: string;
  size: number;
  /** The words around it: what takes or lasts that long. */
  near: string[];
}
function durations(text: string): Duration[] {
  const words = answerTokens(expandedSentence(text));
  return words.flatMap((word, i) => {
    const unit = unitOf(word);
    const before = plain(words[i - 1] ?? "");
    // "this minute" and "every day" name no length.
    const count = /^(?:a|an|one)$/.test(before)
      ? 1
      : /^\d+$/.test(before)
        ? Number(before)
        : DIGITS.includes(before)
          ? DIGITS.indexOf(before)
          : (TENS[before] ?? 0);
    if (!unit || !count) return [];
    // "twenty five minutes"
    const tens = count < 10 ? (TENS[plain(words[i - 2] ?? "")] ?? 0) : 0;
    const half = /^half$/.test(words[i - 2] ?? "");
    return [
      {
        said: `${tens ? `${words[i - 2]} ` : ""}${words[i - 1]} ${word}`,
        unit,
        size: (tens + count) * UNIT_MINUTES[unit] * (half ? 0.5 : 1),
        near: [
          ...words.slice(Math.max(0, i - 5), i - 1),
          ...words.slice(i + 1, i + 3),
        ].filter((item) => !FUNCTION_WORDS.has(item) && !unitOf(item)),
      },
    ];
  });
}
const TENS: Record<string, number> = {
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
};
function otherUnit(reference: string, answer: string): [string, string] | null {
  const [wanted, ...more] = durations(reference);
  const [written, ...others] = durations(answer);
  return wanted &&
    written &&
    !more.length &&
    !others.length &&
    wanted.unit !== written.unit &&
    wanted.size !== written.size
    ? [wanted.said, written.said]
    : null;
}
/**
 * A length of time said otherwise than in the situation: "waiting two minutes" after twenty. It
 * is surely the same wait when the same word stands beside both.
 */
function otherLength(
  setting: string,
  reference: string,
  answer: string,
): { told: string; said: string; sure: boolean } | null {
  // Sentence by sentence: in "Thanks for waiting. It takes two minutes." nobody waited two.
  const each = (text: string) => sentencesIn(text).flatMap(durations);
  const told = each(setting);
  const known = [...told, ...each(reference)];
  if (!told.length) return null;
  for (const { said, size, near, unit } of each(answer)) {
    if (known.some((item) => item.size === size)) continue;
    const beside = told.find((item) =>
      item.near.some((word) =>
        near.some((own) => oneThing(own, word) && !MILD.has(word)),
      ),
    );
    if (beside) return { told: beside.said, said, sure: true };
    const alike = told.find((item) => item.unit === unit);
    // "Give me a minute" is only a way of speaking.
    if (alike && !/^an? /.test(said))
      return { told: alike.said, said, sure: false };
  }
  return null;
}
/** "Two tickets" where the situation has three: the thing and both numbers. */
function otherCount(
  setting: string,
  reference: string,
  answer: string,
): { told: string; said: string } | null {
  const counted = (text: string) =>
    sentencesIn(text).flatMap((part) => {
      const words = answerTokens(expandedSentence(part));
      return words.flatMap((word, i) => {
        const size = Number(digit(plain(word)));
        const thing = words[i + 1];
        return size > 1 &&
          thing &&
          thing.length > 3 &&
          !FUNCTION_WORDS.has(thing) &&
          !unitOf(thing) &&
          !NUMBERS.has(plain(thing))
          ? [{ size, thing, said: `${word} ${thing}` }]
          : [];
      });
    });
  const told = counted(setting);
  const known = [...told, ...counted(reference)];
  for (const item of counted(answer)) {
    const same = (other: { thing: string }) =>
      oneThing(other.thing, item.thing);
    if (known.some((other) => same(other) && other.size === item.size))
      continue;
    const other = told.find(same);
    if (other) return { told: other.said, said: item.said };
  }
  return null;
}
/** Too much of it before, so more of it is the opposite of doing better. */
const LESS = /\b(?:smaller|lighter|less|fewer|lower|quieter|shorter)\b/;
const MORE_OF_IT =
  /\b(?:more(?! (?:\w+ly|careful|slow|quiet|time|about)\b)|bigger|larger|heavier|longer|louder)\b/;
const TOO_MUCH =
  /\b(?:too (?:much|many|heavy|big|long|loud|large)|very loud)\b/;
function evenMore(
  reference: string,
  answer: string,
  setting: string,
): [string, string] | null {
  const wanted = LESS.exec(affirmed(reference).join(" "))?.[0];
  const said = affirmed(answer).join(" ");
  const written = MORE_OF_IT.exec(said)?.[0];
  return wanted && written && !LESS.test(said) && TOO_MUCH.test(setting)
    ? [wanted, written]
    : null;
}
/**
 * In a question and after "if", "something" and "anything" can stand for each other. Elsewhere
 * they cannot: "I don't have something" is not English.
 */
const SOME_ANY = /\b(?:some|any)(thing|one|body|where)\b/g;
const eitherWay = (text: string) =>
  /\bif\b|\?/i.test(text)
    ? text.replace(SOME_ANY, (_, end: string) => `any${end}`)
    : text;

/** What is surely turned round, and not only perhaps another thing. */
export const certain = (
  against: ReturnType<typeof contradiction>,
): ReturnType<typeof contradiction> => (against?.perhaps ? null : against);

/** Which one of them only says how far away something is. */
const POINTING = /\b(?:the|this|these|those)\b/g;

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
  /** The situation in English, as it is told to the learner. What it names is no other matter. */
  setting = "",
  /** The pattern as it stands above the exercise. Its own words are never a mistake. */
  title = "",
): PatternCheck {
  const expected = answerTokens(expandedSentence(reference));
  const given = answerTokens(expandedSentence(answer));
  if (expandedSentence(reference) === expandedSentence(answer))
    return { outcome: "match", message: "和例句一致。" };
  if (kind === "translate" && canonical(reference) === canonical(answer))
    return { outcome: "match", message: "意思和例句一样，换的词也对。" };
  // "Didn't catch" is "missed", and "these numbers" are "the numbers".
  const level = (text: string) =>
    canonical(straightened(text))
      .split(" ")
      .map((word) =>
        counterOf(word)
          ? (basesOf(word).find((base) =>
              COUNTER.some((pair) =>
                (pair as readonly string[]).includes(base),
              ),
            ) ?? word)
          : word,
      )
      .join(" ");
  const turnedInto = [reference, answer].some(
    (text) =>
      answerTokens(straightened(text)).length <
      answerTokens(expandedSentence(text)).length,
  );
  if (
    kind === "translate" &&
    turnedInto &&
    !grammarSlip(answer) &&
    level(reference) === level(answer)
  )
    return {
      outcome: "match",
      message: "意思对了，只是换了个说法：一个从正面说，一个用“没有”来说。",
    };
  if (
    kind === "translate" &&
    !grammarSlip(answer) &&
    canonical(reference).replace(POINTING, "the") ===
      canonical(answer).replace(POINTING, "the")
  )
    return {
      outcome: "match",
      message: "说对了。the、this、those 这类词指的远近不同，这里都能听懂。",
    };
  /** "5" is "five", and "please" only makes it more polite. */
  const bare = (text: string) =>
    canonical(text)
      .split(" ")
      .filter((word) => word !== "please")
      .map((word) => plain(word))
      .join(" ");
  if (kind === "translate" && bare(reference) === bare(answer)) {
    const said = (text: string) => /\bplease\b/i.test(text);
    return {
      outcome: "match",
      message:
        said(reference) && !said(answer)
          ? "意思对了。例句还加了 please，说起来更客气。"
          : "意思和例句一样。",
    };
  }
  const mine = canonical(eitherWay(answer.toLowerCase()));
  if (
    kind === "translate" &&
    canonical(eitherWay(reference.toLowerCase())) === mine
  )
    return {
      outcome: "match",
      message: `两种说法都对。例句用的是 ${reference.match(SOME_ANY)?.[0]}，anything 是“不管什么事”，something 是“某件事”，这里意思差不多。`,
    };

  const used = checkFrame(frame, reference, answer);
  // Every published reference uses its frame; skip the hint if one ever does not.
  const frameWords = answerTokens(expandedSentence(frame.join(" ")));
  if (
    used.missed.length &&
    !checkFrame(frame, reference, reference).missed.length
  ) {
    // The same thing said another way is no mistake. Only the pattern is still to be practised.
    const about = contentOf(expected).filter(
      (word) => !frameWords.includes(word) && !MILD.has(word),
    );
    const covered =
      about.length > 0 &&
      about.every((word) =>
        given.some((item) => oneThing(usual(item), usual(word))),
      ) &&
      given.length > about.length + 1 &&
      !changedNegation(reference, answer) &&
      !certain(contradiction(reference, answer)) &&
      !grammarSlip(answer);
    if (turnedOver(reference, answer) === "surely")
      return {
        outcome: "wrong",
        message: "肯定和否定与参考相反，检查一下有没有说反。",
        cause: "negation",
      };
    return covered
      ? {
          outcome: "self",
          message: `内容说到了，只是没用上要练的句型：${frame.join(" … ")}。可以用它再说一次，也可以自己判断意思对不对。`,
          doubt: true,
        }
      : {
          outcome: "wrong",
          message: `还没用上句型，按顺序用上这些词：${used.missed.join("、")}。`,
        };
  }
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
    // "Two minutes" where the situation only says "wait" is the example's own number.
    if (
      kind === "situation" &&
      setting &&
      !factsIn(answerTokens(expandedSentence(setting)), group).length
    )
      continue;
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
  const unit = otherUnit(reference, answer);
  // A situation leaves the length open, unless it names one.
  if (
    unit &&
    (kind === "translate" ||
      answerTokens(setting).some(
        (word) =>
          unitOf(word) && unitOf(word) === unitOf(unit[0].split(" ")[1]),
      ))
  )
    return differs(
      `时间单位不对：应该是 ${unit[0]}，你写的是 ${unit[1]}。`,
      "time",
    );
  const length =
    kind === "situation" ? otherLength(setting, reference, answer) : null;
  if (length?.sure)
    return {
      outcome: "wrong",
      message: `时间和题目对不上：题目说的是 ${length.told}，你写的是 ${length.said}。不说多久也可以，说了就要一致。`,
      cause: "time",
    };
  const number =
    kind === "situation" ? otherCount(setting, reference, answer) : null;
  if (number)
    return {
      outcome: "self",
      message: `数量和题目对不上：题目说的是 ${number.told}，你写的是 ${number.said}。`,
      doubt: true,
    };
  const wantedMore = amountMore(expected);
  const writtenMore = amountMore(given);
  if (wantedMore && writtenMore && wantedMore !== writtenMore)
    return differs(
      `数量变了。参考是再要 ${digit(wantedMore)} 个，你写的是再要 ${digit(writtenMore)} 个。`,
      "number",
    );
  // A situation leaves the wording open, not whether the light goes on or off.
  const turned =
    kind === "situation" &&
    (turnedRound(claimOf(reference), claimOf(answer)) ??
      evenMore(reference, answer, setting));
  if (turned) return { outcome: "self", message: opposed(turned), doubt: true };
  const against = kind === "translate" && contradiction(reference, answer);
  if (against && !against.perhaps)
    return {
      // Turned round word for word is no matter of taste.
      outcome: turnedRound(reference, answer) ? "wrong" : "self",
      message: against.message,
      ...(turnedRound(reference, answer) ? {} : { doubt: true as const }),
    };
  const slip = grammarSlip(answer);
  if (slip)
    return kind === "translate"
      ? { outcome: "wrong", message: slipText(slip) }
      : {
          outcome: "self",
          message: `句型用上了。${slipText(slip)}`,
          doubt: true,
        };
  if (length)
    return {
      outcome: "self",
      message: `句型用上了。题目说的是 ${length.told}，你写的是 ${length.said}，说的是同一件事吗？`,
    };
  const who = whoActs(reference, answer);
  if (against && !who) return { outcome: "self", message: against.message };
  let unsaid: string[] = [];
  if (kind === "situation" && !who) {
    // The wording is open, what it is about is not: "a minute to look at the report".
    const about = contentOf(expected).filter(
      (word) =>
        !frameWords.includes(word) && word.length > 2 && !MILD.has(word),
    );
    const named = about.filter((word) =>
      given.some((item) => oneThing(usual(item), usual(word))),
    );
    // What the situation itself names is the matter at hand, also where the example leaves it out.
    const told = contentOf(answerTokens(expandedSentence(setting)));
    const inSetting = (word: string) =>
      told.some((item) => oneThing(usual(item), usual(word)));
    // And what only the example adds need not be said.
    unsaid = about.filter(
      (word) => !named.includes(word) && (!setting || inSetting(word)),
    );
    const other = newThings(reference, answer).filter(
      (word) => !inSetting(word),
    );
    const onTopic = contentOf(given).some(
      (word) =>
        !frameWords.includes(word) &&
        !MILD.has(word) &&
        word.length > 2 &&
        inSetting(word),
    );
    // Another thing in place of all the example names is another matter. Without one it can just
    // as well be the same in other words: "I'll pack lighter" for "a smaller bag".
    if (about.length >= 2 && !named.length && !onTopic && other.length)
      return {
        outcome: "self",
        message: `句型用上了，但你说的是 ${other.slice(0, 2).join("、")}，例句说的是 ${about.slice(0, 3).join("、")}，像是在说另一件事。再看看题目要你说什么。`,
        // With the situation at hand the learner can tell better than a list of words.
        ...(setting ? {} : { doubt: true as const }),
      };
    if (other.length)
      return {
        outcome: "self",
        message:
          named.length || onTopic
            ? `句型用上了。你还说到 ${other.slice(0, 2).join("、")}，例句里没有。这是题目里的那件事吗？`
            : `句型用上了。你说的是 ${other.slice(0, 2).join("、")}${about.length ? `，例句说的是 ${about[0]}` : ""}。这是题目里的那件事吗？`,
      };
    if (!named.length && !onTopic && about.length)
      return {
        outcome: "self",
        message:
          "句型用上了，说法和例句不同。对照题目看看：对谁说、说什么事，都对得上吗？",
      };
  }
  if (kind === "situation")
    return {
      outcome: "self",
      message: who
        ? `句型用上了。${who}`
        : unsaid.length
          ? `句型用上了。例句还说到 ${unsaid.slice(0, 3).join("、")}，你也说清了吗？`
          : "句型用上了，题目里的事也说到了。和例句说法不同没关系，意思符合这个情境就算会了。",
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
          !given.some((item) => oneThing(item, plain(word))) &&
          // "something" for "anything" was no loss.
          !(
            /^(?:some|any)(?:thing|one|body|where)$/.test(word) &&
            eitherWay(reference) !== reference.replace(SOME_ANY, "") &&
            mine.split(" ").includes(eitherWay(`if ${word}`).slice(3))
          ) &&
          !(sameAmount && MORE.has(word)),
      ),
    ),
  ];
  const taught = answerTokens(title).filter(
    (word) =>
      !FUNCTION_WORDS.has(word) &&
      !expected.some((item) => sameLexeme(item, word)),
  );
  if (
    absent.length &&
    taught.length &&
    taught.every((word) => given.includes(word))
  )
    return {
      outcome: "self",
      message: `句型用上了。你用的是句型原来的 ${taught.join(" … ")}，例句换成了 ${absent.slice(0, 2).join("、")}，两种都可以说。对照中文，意思到了就算会了。`,
    };
  return {
    outcome: "self",
    message: absent.length
      ? `和例句说法不同。例句还用了 ${absent.slice(0, 4).join("、")}，你的句子也说清这层意思了吗？`
      : "句型用上了，用词也对得上，说法和例句不同没关系。看一眼是谁做、做什么，一样就算会了。",
  };
}
