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
/** Everyday regular verbs. A form is only called wrong when the verb it comes from is known. */
const EVERYDAY =
  "show play work talk walk look start stop want need like love live move open close cook clean wash watch visit travel study try carry worry hurry stay enjoy join turn pick fill check fix change use save order book borrow return answer explain follow invite introduce laugh smile cry jump climb dance paint plan shop pack post print push pull reach rest share sign sort spend stand sit cost cut put let set hit read hear feel find get leave hold win build understand mean lend cancel cover deliver describe design discuss end fail guess improve include lift link list miss offer pass point practise practice promise protect provide raise reduce relax repair repeat replace reply report reserve review search serve solve suggest support test touch train wait wonder worry add allow apologise apologize attend avoid celebrate charge collect complain compare complete confirm connect consider contact continue copy count create deal park pay remind request rent rush schedule send taste thank translate treat trust update upload wish".split(
    " ",
  );
const BASES = new Set([
  ...VERBS.map(([base]) => base),
  ...REGULAR,
  ...MORE_DONE.keys(),
  ...EVERYDAY,
]);
/** A verb in its plain form, as far as this list goes. */
export const isPlainVerb = (word: string) => BASES.has(word);
/** The verb a form comes from: "showed" and "showing" are "show", "tries" is "try". */
function baseOf(form: string): string | null {
  if (BASES.has(form)) return null;
  const found = (...stems: string[]) =>
    stems.find((stem) => BASES.has(stem)) ?? null;
  const irregular = VERBS.find(([, past, done]) =>
    [past, done].includes(form),
  )?.[0];
  if (irregular) return irregular;
  const [, stem, end] = /^(\w{2,}?)(ied|ies|ed|ing|es|s)$/.exec(form) ?? [];
  if (!stem) return null;
  if (end === "ied" || end === "ies") return found(`${stem}y`);
  if (end === "s") return found(stem);
  return found(
    stem,
    `${stem}e`,
    /(.)\1$/.test(stem) ? stem.slice(0, -1) : stem,
  );
}
/** Verbs of one syllable that double their last letter: "planned". */
const DOUBLED = new Set(["plan", "shop", "stop", "drop", "rob", "chat"]);
/** Participles that differ from "-ed" and stand in none of the lists above. */
const DONE_ONLY = new Map(
  Object.entries({
    show: "shown",
    sit: "sat",
    lend: "lent",
    mean: "meant",
    send: "sent",
    cost: "cost",
    cut: "cut",
    put: "put",
    let: "let",
    set: "set",
    hit: "hit",
    read: "read",
    thank: "thanked",
  }),
);
function doneOf(base: string): string {
  const listed =
    VERBS.find(([verb]) => verb === base)?.[2] ??
    DONE_ONLY.get(base) ??
    MORE_DONE.get(base);
  if (listed) return listed;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  return DOUBLED.has(base) ? `${base}${base.slice(-1)}ed` : pastOf(base);
}
const thirdOf = (base: string) =>
  /[^aeiou]y$/.test(base)
    ? `${base.slice(0, -1)}ies`
    : /(?:s|sh|ch|x|o)$/.test(base)
      ? `${base}es`
      : `${base}s`;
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
  `\\b(?:i|you|we|they|he|she|it|to) ${BETWEEN}(keeps?|kept|enjoy|enjoys|enjoyed|mind|avoid) (?:on )?(to )?(\\w+)\\b`,
  "g",
);
/** Verbs that are no thing either, so that "for come" and "without see" can only be wrong. */
const ONLY_VERBS =
  "come|go|take|give|bring|see|forget|eat|write|tell|make|lose|send|find|get|speak|choose|teach|know|become|begin|arrive|ask|decide|listen|learn|explain|happen|remember|believe|enjoy|agree|prepare|receive|invite|introduce|join|wait";
const AFTER_FOR = new RegExp(
  `\\b(?:(thank you|thanks|sorry) (for|about)|(without|before|after|instead of)) (${ONLY_VERBS})\\b(?! (?:and|or)\\b)`,
  "g",
);
/** One of them has no "s", more than one has. */
const COUNTED =
  "minute|hour|day|week|month|year|dollar|ticket|friend|book|bag|key|question|sister|brother|apple|egg|student|teacher|sentence|word|page|car|room|chair|table|cup|mistake|photo|email|message";
const SEVERAL =
  "two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|several|many|[2-9]|[1-9]\\d+";
/** "A five minute walk" and "two book shops" are right, so nothing but the end may follow. */
const NO_PLURAL = new RegExp(
  `\\b(${SEVERAL}) (?:more )?(${COUNTED})(?= (?:please|and|to|for|later|ago|before|after|more|in|at|on|from|with|because|so|but|if|is|are|earlier|late|early|today|tomorrow|yesterday|now)\\b|$)`,
  "g",
);
/** "Sort out it": a pronoun stands between the two words. */
const APART = new RegExp(
  "\\b(sort|sorts|sorted|sorting|pick|picked|picking|throw|threw|throwing|wake|woke|waking|write|wrote|writing|fill|filled|filling|figure|figured|figuring|turn|turned|turning|switch|switched|switching|put|putting|take|took|taking|give|gave|giving|bring|brought|bringing|clean|cleaned|cleaning|hand|handed|try|tried|trying|find) " +
    "(out|up|off|away|back|down|in|on) (it|them|him|me|us)(?= (?:please|now|today|tomorrow|tonight|later|soon|again|for|before|after|and|when|as|right|together|first|myself|by)\\b|$)",
  "g",
);
/** These go with the word without standing round it: "turn in it", "take in it". */
const NOT_APART =
  /^(?:(?:turn\w*|switch\w*|try|tried|trying) on|(?!turn|switch|put|try|tried|trying|take|took|taking)\w+ (?:out|up|off|away|back|down)|(?:turn|switch|put|tak|took|take)\w* (?:off|up|out|down|away|back))$/;
const PRONOUNS = new Set("i you we they he she it".split(" "));
/** Somebody "will show" and "wants to show": what stands there is the plain verb. */
const WHO = "(?:i|you|we|they|he|she|it)";
/** "I have show her around": with a person or thing after it, it can only be the verb. */
const HAVE_BASE = new RegExp(
  `\\b(?:have|has|had) (?:${WHO} )?${BETWEEN}(\\w+) (?:it|them|him|her|me|us|you)\\b`,
  "g",
);
/** "He show her around". */
const SHE_BASE = new RegExp(
  `(?:^|\\b(?:because|but|if) )(he|she|it) (?:(?:always|often|also|never|usually|sometimes) )?(\\w+) (?:it|them|him|her|me|us|you|my|your|his|our|their|the)\\b`,
  "g",
);
/** "Does breakfast starts": "does" has the "s" already, and after "did" nothing is past any more. */
const ASKED =
  "at|in|on|for|from|to|by|about|with|here|there|today|tomorrow|tonight|now|every|it|them|him|her|me|us|you|the|a|an|my|your|his|our|their|early|late|earlier|later|soon|again";
const DOES_NOUN = new RegExp(
  `\\b(does|did|do) (?:(?:the|my|your|his|her|our|their) )?(?!(?:some|any|many|all|most|no|more|these|those|other|which|two|three|the|my|your|his|our|their|a|an|not|like|need|want|have|before|after|without|by|when|while|if|and|or|so)\\b)(\\w+) (\\w+)(?= (?:${ASKED})\\b|$)`,
  "g",
);
/** "Do you know when does it start": a question inside another one keeps the order of a statement. */
const INSIDE = new RegExp(
  `\\b(?:tell me|do you know|let me know|i do not know|i would like to know|i want to know|can i ask|could i ask|may i ask) (when|where|what time|how|why|how much) (do|does|did) ((?:(?:the|my|your|his|her|our|their) )?\\w+) (\\w+)`,
  "g",
);
/** "Tell me when breakfast start": one thing starts. */
const INSIDE_BASE = new RegExp(
  `\\b(?:tell me|do you know|let me know|know) (?:when|where|what time|how|why) (breakfast|lunch|dinner|it|he|she|this|that|(?:the|my|your|his|her|our|their) (?!people|children|team|staff|police|family|group|crew|men|women|band|government|company|audience|crowd)\\w*[a-rt-z]) (\\w+)(?= (?:${ASKED})\\b|$)`,
  "g",
);
const PLAIN_VERB = new RegExp(
  `\\b(?:${WHO} (can|could|will|would|should|may|might|must|do|does|did)|(can|could|will|would|should|must|does|did|do) ${WHO}|${WHO} ${BETWEEN}(?:(?:am|is|are|was|were) )?(?:(?:would|will) )?(?:want|wants|wanted|need|needs|needed|plan|plans|hope|hopes|have|has|had|going|like|decided|told|asked)(?: me| him| her| them| us| you)? (to)) (?:(?:not|never|always|also|just|really) )*(\\w+)\\b`,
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
function plainSlip(text: string, hadShort: boolean): Slip | null {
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
  for (const [, verb, to, word] of text.matchAll(KEEP))
    if (to ? BASES.has(word) : AFTER_KEEP.has(word))
      return {
        wrong: `${to ?? ""}${word}`,
        right: ingOf(word),
        why: `${verb} 后面的动词用 -ing 形式`,
      };
  // "Loose" is not tight. Nobody is "loosing" keys.
  const loose =
    /\b(?:loosing|(?:to|will|not|always|often|i|you|we|they) loose(?= (?:my|your|his|her|our|their|the|it|weight|money)\b))/.exec(
      text,
    );
  if (loose) {
    const wrong = loose[0].split(" ").pop()!;
    return {
      wrong,
      right: wrong === "loosing" ? "losing" : "lose",
      why: "loose 是“松的”，“丢失”是 lose，只有一个 o",
    };
  }
  for (const [, polite, small, other, word] of text.matchAll(AFTER_FOR))
    return {
      wrong: word,
      right: ingOf(word),
      why: `${polite ? small : other} 是介词，后面的动词用 -ing 形式`,
    };
  for (const found of text.matchAll(NO_PLURAL)) {
    const [whole, many, one] = found;
    // "The twenty minute" counts nothing, and "room two" is a name.
    if (
      /\b(?:at|the|room|number|gate|floor|part|unit|page|day)$/.test(
        text.slice(0, found.index).trim(),
      )
    )
      continue;
    return {
      wrong: whole,
      right: `${whole}s`,
      why: `${many} 表示不止一个，${one} 要用复数`,
    };
  }
  for (const [whole, verb, small, thing] of text.matchAll(APART))
    if (NOT_APART.test(`${verb} ${small}`))
      return {
        wrong: whole,
        right: `${verb} ${thing} ${small}`,
        why: `${thing} 这样的代词要放在 ${verb} 和 ${small} 中间`,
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
  for (const [, wh, , who, verb] of text.matchAll(INSIDE)) {
    const does = /\bdoes\b/.test(text);
    const form = does && BASES.has(verb) ? thirdOf(verb) : verb;
    return {
      wrong: `${wh} ${does ? "does" : /\bdid\b/.test(text) ? "did" : "do"} ${who} ${verb}`,
      right: `${wh} ${who} ${form}`,
      why: "放在另一句话里的问句，用陈述句的语序，不加 do、does、did",
    };
  }
  for (const [, who, word] of text.matchAll(INSIDE_BASE))
    if (BASES.has(word) && doneOf(word) !== word && word !== "be")
      return {
        wrong: word,
        right: thirdOf(word),
        why: `${who} 是单数，动词要变形`,
      };
  for (const [, word] of text.matchAll(HAVE_BASE)) {
    // "I had help" names a thing.
    const done = BASES.has(word) && !THINGS_TOO.has(word) ? doneOf(word) : word;
    if (done !== word)
      return { wrong: word, right: done, why: "have 后面用过去分词" };
  }
  for (const [, who, word] of text.matchAll(SHE_BASE))
    if (BASES.has(word) && doneOf(word) !== word && word !== "be")
      return {
        wrong: word,
        right: thirdOf(word),
        why: `主语是 ${who}，动词要变形，说过去的事用过去式`,
      };
  for (const [, asks, who, word] of text.matchAll(DOES_NOUN)) {
    // "What to do before leaving" is no question with "do".
    const base =
      PRONOUNS.has(who) || word.endsWith("ing") ? null : baseOf(word);
    if (base)
      return { wrong: word, right: base, why: `${asks} 后面用动词原形` };
  }
  for (const [, stated, asks, to, word] of text.matchAll(PLAIN_VERB)) {
    const modal = stated ?? asks;
    // "I'd asked her" is "I had asked her".
    if (modal === "would" && hadShort) continue;
    const base = baseOf(word);
    if (base && !(to && THINGS_TOO.has(word)))
      return {
        wrong: word,
        right: base,
        why: `${modal ?? to} 后面用动词原形`,
      };
  }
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
  // "Why didn't you called?" asks with the "not" in front: it is put back behind the person.
  const text = expandedSentence(answer).replace(
    /\b(do|does|did|can|could|will|would|should|have|has|had) not (i|you|we|they|he|she|it)\b/g,
    "$1 $2 not",
  );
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
  return plainSlip(text, /['’]d\b/.test(answer));
}
export const slipText = ({ wrong, right, why }: Slip) =>
  `语法要改一处：${wrong} 应该是 ${right}，${why}。`;
