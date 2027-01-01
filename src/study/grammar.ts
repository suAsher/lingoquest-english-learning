/**
 * Slips with verb forms that have one right answer: "I've never drove", "I should have took",
 * "Did you went". Only common irregular verbs and only where no other reading is possible.
 */
import { expandedSentence, sentencesIn } from "./answer-key";

/** base, past, participle. Verbs whose forms are words of their own are left out. */
const VERBS =
  "be was been,become became become,begin began begun,bite bit bitten,blow blew blown,break broke broken,choose chose chosen,come came come,do did done,draw drew drawn,drink drank drunk,drive drove driven,eat ate eaten,fall fell fallen,fly flew flown,forget forgot forgotten,freeze froze frozen,give gave given,go went gone,grow grew grown,hide hid hidden,know knew known,ride rode ridden,ring rang rung,run ran run,see saw seen,shake shook shaken,sing sang sung,speak spoke spoken,steal stole stolen,swim swam swum,take took taken,tear tore torn,throw threw thrown,wake woke woken,wear wore worn,write wrote written,buy bought bought,bring brought brought,think thought thought,teach taught taught,catch caught caught,send sent sent,tell told told,sell sold sold,keep kept kept,sleep slept slept,meet met met,pay paid paid,say said said,make made made,lose lost lost"
    .split(",")
    .map((verb) => verb.split(" ") as [string, string, string]);
const BETWEEN =
  "(?:(?:not|never|ever|already|just|always|also|only|really|even|still|often) )*";
const PERFECT = new RegExp(
  `\\b(?:have|has|had) (?:(?:i|you|we|they|he|she|it) )?${BETWEEN}(\\w+)\\b`,
  "g",
);
const MODAL = new RegExp(
  `\\b(?:can|could|will|would|should|may|might|must|did|does|do) (?:(?:i|you|we|they|he|she|it) )?${BETWEEN}(\\w+)\\b`,
  "g",
);

export interface Slip {
  wrong: string;
  right: string;
  why: string;
}
/** Regular verbs that cannot be read as a thing after "have": "should have finish". */
const REGULAR = new Set(
  "arrive ask decide listen learn explain finish happen remember believe enjoy agree prepare receive wait bring help call check".split(
    " ",
  ),
);
const pastOf = (verb: string) => verb + (verb.endsWith("e") ? "d" : "ed");
/** Verbs left out above because one of their forms is a word of its own. After "should have" it is not. */
const MORE_DONE = new Map(
  Object.entries({
    leave: "left",
    get: "got",
    find: "found",
    feel: "felt",
    hear: "heard",
    understand: "understood",
    spend: "spent",
    build: "built",
    win: "won",
    stand: "stood",
    hold: "held",
    study: "studied",
    try: "tried",
    stay: "stayed",
    start: "started",
    stop: "stopped",
    move: "moved",
    save: "saved",
    use: "used",
  }),
);
/** "taking" → "taken", "leaving" → "left". */
const DONE_OF_ING = new Map(
  [
    ...VERBS.map(([base, , done]) => [base, done]),
    ...MORE_DONE,
    ...[...REGULAR].map((base) => [
      base,
      base === "bring" ? "brought" : pastOf(base),
    ]),
  ].flatMap(([base, done]) =>
    [
      `${base}ing`,
      `${base.replace(/e$/, "")}ing`,
      `${base}${base.slice(-1)}ing`,
    ].map((form) => [form, done] as [string, string]),
  ),
);
/** What follows a verb and not a noun: "taking the bus", "leaving home". */
const ACTS_ON =
  /^(?:the|a|an|my|your|his|her|its|our|their|it|them|him|me|us|home|earlier|early|sooner)$/;
const HAVE_DOING = new RegExp(
  `\\b(?:have|has|had) ${BETWEEN}(\\w+ing) (\\w+)`,
  "g",
);
/** "keep lose" for "keep losing". Words that are also things or states are left out. */
const DOUBLES = new Set(["forget", "begin", "swim", "get", "win"]);
const ingOf = (base: string) =>
  DOUBLES.has(base)
    ? `${base}${base.slice(-1)}ing`
    : base === "see" || base === "be"
      ? `${base}ing`
      : `${base.replace(/e$/, "")}ing`;
const THINGS_TOO = new Set(
  "run drink ring break sleep ride fall drive bite draw catch fly blow shake swim know do call help check throw wake tear be".split(
    " ",
  ),
);
const AFTER_KEEP = new Set(
  [
    ...VERBS.map(([base]) => base),
    ...REGULAR,
    ..."get find feel hear leave study try wait fall wake".split(" "),
  ].filter(
    (base) => !THINGS_TOO.has(base) || base === "fall" || base === "wake",
  ),
);
const KEEP = new RegExp(
  `\\b(?:i|you|we|they|he|she|it|to) ${BETWEEN}(keeps?|kept|enjoy|enjoys|enjoyed|mind|avoid) (?:on )?(\\w+)\\b`,
  "g",
);
const WHO_SHE = "(?:he|she|it)";
/** Only at the start of what is said: "Did he go" and "I suggest he go" are right. */
const START = "(?:^|\\b(?:because|but|if) )";
const MODALS = "(?:can|could|will|would|should|may|might|must)";
const MODAL_PERFECT = new RegExp(
  `\\b${MODALS} (?:(?:i|you|we|they|he|she|it) )?${BETWEEN}have ${BETWEEN}(\\w+)\\b(?: (\\w+))?`,
  "g",
);
/** Past forms after "to" that are no other word: not "saw", "left" or "lost". */
const NOT_AFTER_TO = new Set(["saw", "fell", "bit", "spoke", "lost", "drunk"]);
const THIRD: Record<string, string> = {
  goes: "go",
  comes: "come",
  takes: "take",
  gives: "give",
  knows: "know",
  sees: "see",
  eats: "eat",
  writes: "write",
  speaks: "speak",
  tells: "tell",
  says: "say",
  brings: "bring",
  thinks: "think",
  gets: "get",
  has: "have",
  wants: "want",
  likes: "like",
  needs: "need",
};
/** Verbs that are no noun or adjective after "am" and "are". */
const DOING: Record<string, string> = {
  go: "going",
  take: "taking",
  buy: "buying",
  eat: "eating",
  write: "writing",
  bring: "bringing",
  think: "thinking",
  know: "",
  speak: "speaking",
  tell: "telling",
  agree: "",
  want: "",
  need: "",
};

/** Mistakes with one right answer that do not need the list of irregular verbs. */
function plainSlip(text: string): Slip | null {
  for (const [, word, next] of text.matchAll(MODAL_PERFECT)) {
    const verb = VERBS.find(
      ([base, past, done]) =>
        word !== done && (word === base || word === past) && base !== "do",
    );
    // "You could have drink and food" is about things.
    if (verb && next !== "and" && next !== "or")
      return {
        wrong: word,
        right: verb[2],
        why: "情态动词加 have 后面用过去分词",
      };
    const more = MORE_DONE.get(word);
    if (more && !["and", "or", "of"].includes(next))
      return {
        wrong: word,
        right: more,
        why: "情态动词加 have 后面用过去分词",
      };
    if (REGULAR.has(word) && word !== "help")
      return {
        wrong: word,
        right: word === "bring" ? "brought" : pastOf(word),
        why: "情态动词加 have 后面用过去分词",
      };
  }
  // "I should have taking the bus" and "I have finishing it".
  for (const [, word, next] of text.matchAll(HAVE_DOING)) {
    const done = DONE_OF_ING.get(word);
    if (done && ACTS_ON.test(next))
      return { wrong: word, right: done, why: "have 后面用过去分词" };
  }
  for (const [, verb, word] of text.matchAll(KEEP))
    if (AFTER_KEEP.has(word))
      return {
        wrong: word,
        right: ingOf(word),
        why: `${verb} 后面的动词用 -ing 形式`,
      };
  const pick = (pattern: string) => new RegExp(pattern).exec(text);
  const dont = pick(`${START}(?:${WHO_SHE}) do not\\b`);
  if (dont)
    return {
      wrong: "don't",
      right: "doesn't",
      why: "主语是 he、she、it",
    };
  const doesnt = pick(`${START}(?:i|you|we|they) does not\\b`);
  if (doesnt)
    return { wrong: "doesn't", right: "don't", why: "主语不是 he、she、it" };
  const has = pick(`${START}(i|you|we|they) has\\b`);
  if (has)
    return { wrong: "has", right: "have", why: `主语是 ${show(has[1])}` };
  const have = pick(`${START}(${WHO_SHE}) have\\b`);
  if (have) return { wrong: "have", right: "has", why: `主语是 ${have[1]}` };
  const bare = pick(
    `${START}(${WHO_SHE}) (${Object.values(THIRD).join("|")})\\b`,
  );
  if (bare)
    return {
      wrong: bare[2],
      right: Object.keys(THIRD).find((form) => THIRD[form] === bare[2])!,
      why: `主语是 ${bare[1]}，动词要变形，说过去的事用过去式`,
    };
  const third = pick(
    `\\b(?:${MODALS}|do|does|did) (?:(?:i|you|we|they|he|she|it) )?(?:not )?(${Object.keys(THIRD).join("|")})\\b`,
  );
  if (third)
    return {
      wrong: third[1],
      right: THIRD[third[1]],
      why: `${third[0].split(" ")[0]} 后面用动词原形`,
    };
  for (const [, word] of text.matchAll(/\bto (\w+)\b/g)) {
    const verb = VERBS.find(
      ([base, past]) =>
        word === past && word !== base && !NOT_AFTER_TO.has(word),
    );
    if (verb) return { wrong: word, right: verb[0], why: "to 后面用动词原形" };
  }
  const doing = pick(
    `${START}(?:i am|(?:you|we|they) are|${WHO_SHE} is) (?:not )?(${Object.keys(DOING).join("|")})\\b`,
  );
  if (doing)
    return DOING[doing[1]]
      ? {
          wrong: doing[1],
          right: DOING[doing[1]],
          why: "be 后面不接动词原形",
        }
      : {
          wrong: doing[0].split(" ").slice(-2).join(" "),
          right: doing[1],
          why: `${doing[1]} 本身就是动词，不用加 be`,
        };
  const more = pick("\\bmore (better|cheaper|easier|faster|bigger|earlier)\\b");
  if (more && !/\b(?:one|two|three|some|any|no|many|few) more /.test(text))
    return {
      wrong: `more ${more[1]}`,
      right: more[1],
      why: `${more[1]} 已经是“更”的意思`,
    };
  return null;
}
const show = (who: string) => (who === "i" ? "I" : who);

/** The first slip there is, sentence by sentence: "As soon as I can. Made it." is right. */
export function grammarSlip(answer: string): Slip | null {
  for (const sentence of sentencesIn(answer)) {
    const slip = slipIn(sentence);
    if (slip) return slip;
  }
  return null;
}
function slipIn(answer: string): Slip | null {
  const text = expandedSentence(answer);
  for (const [whole, word] of text.matchAll(PERFECT)) {
    const verb = VERBS.find(
      ([base, past, done]) =>
        word !== done && (word === past || (word === base && base !== "do")),
    );
    // "I have work" and "had a drink" name a thing.
    if (
      verb &&
      !(word === verb[0] && !/ (?:never|ever|already|just|not) /.test(whole))
    )
      return {
        wrong: word,
        right: verb[2],
        why: `${whole.split(" ")[0]} 后面用过去分词`,
      };
  }
  for (const [whole, word] of text.matchAll(MODAL)) {
    // "If you'd told me": that "'d" is "had".
    if (whole.startsWith("would") && /['’]d\b/.test(answer)) continue;
    const verb = VERBS.find(
      ([base, past, done]) =>
        word !== base && (word === past || word === done) && word !== "been",
    );
    if (verb)
      return {
        wrong: word,
        right: verb[0],
        why: `${whole.split(" ")[0]} 后面用动词原形`,
      };
  }
  return plainSlip(text);
}
export const slipText = ({ wrong, right, why }: Slip) =>
  `语法要改一处：${wrong} 应该是 ${right}，${why}。`;
