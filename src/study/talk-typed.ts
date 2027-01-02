/**
 * A reply typed instead of built from tiles. The dialogue only needs its facts: which drink,
 * which day. A known wording is right, a missing or different fact is named, and any other
 * wording is left to the learner. It does not judge grammar.
 */
import { certain, contradiction, usual as synonym } from "../listen/answers";
import { answerKey, expandedSentence } from "./answer-key";
import { foodInPlace } from "./diet";
import { grammarSlip, slipText } from "./grammar";
import { claimOf, stanceOf } from "./stance";
import { spelledOut, turnedRound } from "./talk-claims";
import { checkDetails, type TalkContext } from "./talk-details";
import { naturalOrders, plainWords } from "./talk-order";

export interface TypedCheck {
  outcome: "right" | "fix" | "self";
  message: string;
}

const COMMON = new Set(
  "a an the i you we it he she they my your me us is are am be do does did will would can could should have has to of in on at by for with from and or but so that this there not no yes please thank thanks sorry actually like want need get take make let go going one just really very too also some any how what when where which who if as then now i'm i'd i'll it's that's let's".split(
    " ",
  ),
);
/** Asking for something can be put in many words: "check", "confirm", "does it contain". */
const ASKING = new Set(
  "check confirm sure know tell see find ask contain contains contained include includes help possible".split(
    " ",
  ),
);
/**
 * What the dialogue goes on with: these have to be said. The other words a reference shares are
 * only its way of putting it, so "It fits well, I'll take it" need not say "size".
 */
const FACTS = new Set(
  "drink size service day time place color nights people seating meal destination mode method item deadline channel".split(
    " ",
  ),
);
const TURNS = new Set(["left", "right", "straight"]);
/** On the day itself "tonight" is "today". */
const usual = (word: string) => (word === "tonight" ? "today" : synonym(word));
/** "starts" is "start" by the same name. Whether the "s" belongs there is for the grammar. */
const factName = (word: string) => {
  const name = usual(word);
  const base = word.replace(/s$/, "");
  return name === word && base !== word && usual(base) !== base
    ? usual(base)
    : name;
};
/**
 * "Could you tell me when breakfast starts?" and "When does breakfast start?" ask for the same.
 * Both are put as "when breakfast starts".
 */
const INDIRECT =
  /^(?:(?:excuse me|sorry|hi|hello) )?(?:(?:could|can|would|will) you (?:please )?(?:tell me|let me know)|do you know|please tell me|i (?:would|will) like to know|i want to know|may i ask|can i ask|could i ask) (?=(?:when|what time|where|how|why)\b)/;
const DIRECT =
  /^(when|what time|where|how|why) (do|does) ((?:(?:the|my|your|our|this) )?\w+) (\w+)\b/;
function asked(text: string): string | null {
  const said = plainWords(expandedSentence(text)).replace(/ please$/, "");
  const inside = said.replace(INDIRECT, "");
  const plain = inside.replace(
    DIRECT,
    (_, wh: string, does: string, who: string, verb: string) =>
      `${wh} ${who} ${does === "does" ? `${verb}s` : verb}`,
  );
  return plain === said
    ? null
    : plain
        .replace(/^what time\b/, "when")
        .split(" ")
        // "begins" and "starts" are one word here, "start" is another: the "s" has to be right.
        .map((word) => {
          const name = factName(word);
          return name !== word && word.endsWith("s") && !name.endsWith("s")
            ? `${name}s`
            : name;
        })
        .join(" ");
}
/** Said to be polite. Adding or leaving them out changes nothing. */
const COURTESY = new Set(
  "please thank thanks you yes yeah yep sure ok okay great good perfect lovely nice fine wonderful cool would be will be do just oh well hi hello so much very that'd it'd".split(
    " ",
  ),
);
const DIGITS =
  "zero one two three four five six seven eight nine ten eleven twelve".split(
    " ",
  );
/** "threepm" is a time. "Team", "exam" and "ice cream" are words. */
const CLOCK = new RegExp(`^(${DIGITS.join("|")}|\\d+)(am|pm)$`);
const tokens = (text: string) =>
  plainWords(text)
    .replace(/\b(\d{1,2}) ?(am|pm)\b/g, "$1 $2")
    .split(" ")
    .map((word) => DIGITS[Number(word)] ?? word)
    .flatMap((word) => CLOCK.exec(word)?.slice(1) ?? [word]);
const same = (word: string, other: string) =>
  word === other || word === `${other}s` || other === `${word}s`;
/** One letter missing, added or changed in a word long enough to tell. */
function almost(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1)
    return false;
  let start = 0;
  while (a[start] === b[start] && start < a.length) start += 1;
  let end = 0;
  while (
    end < Math.min(a.length, b.length) - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  )
    end += 1;
  return Math.max(a.length, b.length) - start - end <= 1;
}
/** The words that matter, each group of synonyms by one name: "elevator" is "lift". */
const facts = (text: string) =>
  tokens(text)
    .filter((word) => !COMMON.has(word))
    .map(factName);
const ordered = (text: string) =>
  plainWords(text).split(" ").map(usual).join(" ");

export function talkTyped(
  accepted: readonly string[],
  /** Accepted wordings of the other answers of this turn. */
  others: readonly string[],
  typed: string,
  /** What the dialogue has settled so far. Left out for a sentence on its own. */
  context?: TalkContext,
): TypedCheck {
  const text = spelledOut(typed, context);
  const denying = context?.scene === "restaurant" ? foodInPlace(text) : text;
  // "Orange juice, not water" asks for juice.
  const claim = claimOf(denying);
  const given = tokens(claim).map(factName);
  if (given.length < 1 || !/[a-z]/i.test(text))
    return { outcome: "fix", message: "用英文写下你会怎么说。" };
  const key = plainWords(expandedSentence(text));
  for (const line of accepted) {
    if (
      naturalOrders(line).some(
        (order) => plainWords(expandedSentence(order)) === key,
      )
    )
      return { outcome: "right", message: "说清楚了。" };
    if (answerKey(line) === answerKey(text))
      return {
        outcome: "right",
        message: `说清楚了。录音里说的是：${line}`,
      };
  }
  // The same sentence with "reservation" for "booking" is that sentence.
  const own = ordered(expandedSentence(text));
  if (
    accepted.some((line) =>
      naturalOrders(line).some(
        (order) => ordered(expandedSentence(order)) === own,
      ),
    )
  )
    return { outcome: "right", message: "说清楚了，换的词也对。" };
  // One question, asked straight or politely inside another one.
  const question = asked(text);
  if (
    question &&
    !grammarSlip(text) &&
    accepted.some((line) => asked(line) === question)
  )
    return {
      outcome: "right",
      message: `问得清楚，说法也对。录音里说的是：${accepted[0]}`,
    };
  // The facts of this answer are the words every wording of it shares.
  const [first, ...rest] = accepted.map(facts);
  const other = new Set(others.flatMap(facts));
  const facing = context?.updates ?? context?.slots ?? {};
  const must = new Set(
    Object.entries(facing)
      .filter(([name]) => FACTS.has(name))
      .flatMap(([, value]) => facts(value))
      // Two times were offered: "at three" is clear. The wrong half is noticed elsewhere.
      .filter((word) => word !== "am" && word !== "pm"),
  );
  const settled = new Set(
    Object.values(context?.updates ?? context?.slots ?? {}).flatMap(facts),
  );
  const agreed = new Set(
    context?.updates
      ? Object.values(context.slots)
          .flatMap(facts)
          .filter((word) => !settled.has(word))
      : [],
  );
  const needed = [...new Set(first)].filter(
    (word) =>
      !ASKING.has(word) &&
      !agreed.has(word) &&
      // What the other answers of this turn share is only the way of putting it.
      (!context || settled.has(word) || !other.has(word)) &&
      rest.every((list) => list.some((other) => same(word, other))),
  );
  const missing = needed.filter(
    (word) => !given.some((other) => same(word, other)),
  );
  const instead = [...new Set(others.flatMap(facts))].filter(
    (word) =>
      !accepted.some((line) => facts(line).some((own) => same(own, word))) &&
      given.some((other) => same(word, other)),
  );
  /** As the reference writes it: "lift", not the name of its group. */
  const written = (word: string) =>
    accepted.flatMap(tokens).find((item) => factName(item) === word) ?? word;
  const typo = missing.flatMap((word) => {
    const near = given.find((other) => almost(other, word));
    return near ? [`${near} → ${written(word)}`] : [];
  });
  const unsaid = context
    ? missing.filter((word) => must.has(word) || TURNS.has(word))
    : missing;
  // What was settled earlier: the room, the nights, the day.
  const details = context && checkDetails(context, accepted, text);
  // A word another answer happens to use says little. The whole of that answer does.
  const chosen =
    unsaid.length > 0 ||
    others.some((line) => {
      const said = facts(line);
      return (
        said.length > 0 &&
        said.every((word) => given.some((item) => same(word, item)))
      );
    });
  if (missing.length && instead.length && chosen)
    return {
      outcome: "fix",
      message: `你说的是 ${instead.join("、")}，想说的应该是 ${missing.map(written).join("、")}。`,
    };
  if (details?.off.length)
    return { outcome: "fix", message: details.off.join("") };
  if (details?.unclear.length)
    return { outcome: "self", message: details.unclear.join("") };
  if (typo.length)
    return { outcome: "fix", message: `检查一下拼写：${typo.join("，")}。` };
  // Room 206 is not Room 205, whichever wording was meant.
  const numbers = (text: string) =>
    tokens(text).filter(
      (word) => /^\d+$/.test(word) || DIGITS.indexOf(word) > 1,
    );
  const right = [...new Set(accepted.flatMap(numbers))];
  const off = numbers(claim).filter((number) => !right.includes(number));
  if (right.length && off.length)
    return {
      outcome: "fix",
      message: `数字不对。想说的是 ${right.join("、")}，你写的是 ${off.join("、")}。`,
    };
  if (unsaid.length)
    return {
      outcome: "fix",
      message: `还没说到 ${unsaid.map(written).join("、")}，对方可能不明白。`,
    };
  // Something is turned round against every known wording: that is changed first.
  const against = accepted.map((line) => certain(contradiction(line, denying)));
  if (against.every(Boolean))
    return { outcome: "fix", message: against[0]!.message };
  const denied = needed.find(
    (word) =>
      stanceOf(denying, word) === "no" &&
      accepted.every((line) => stanceOf(line, word) === "yes"),
  );
  if (denied)
    return {
      outcome: "fix",
      message: `肯定和否定说反了：你说的是不要 ${written(denied)}。`,
    };
  const round = turnedRound(text, context);
  if (round) return { outcome: "fix", message: round };
  const slip = grammarSlip(text);
  if (slip) return { outcome: "fix", message: slipText(slip) };
  // "Large, please." and "Water would be great, thanks!" say all of it. What is left without the
  // courtesies has to stand in this order in a known wording, so that a jumble does not pass.
  const bare = given.filter((word) => !COURTESY.has(word));
  if (
    bare.length &&
    !missing.length &&
    !instead.length &&
    accepted.some((line) => {
      let from = 0;
      const whole = tokens(line).map(factName);
      return bare.every((word) => {
        const at = whole.findIndex((item, i) => i >= from && same(item, word));
        from = at + 1;
        return at >= 0;
      });
    })
  )
    return {
      outcome: "right",
      message: `说清楚了。完整一点可以说：${accepted[0]}`,
    };
  return {
    outcome: "self",
    message: details?.right.length
      ? `${details.right.join("、")}${details.right.length > 1 ? "都" : ""}说对了。其余的说法和参考不同，对照一下，意思一样就可以继续。`
      : missing.length
        ? `和参考说法不同，参考还说到 ${missing.map(written).slice(0, 3).join("、")}。对照一下，你的意思也到了吗？`
        : "和参考说法不同。对照一下，对方能听懂你的意思吗？",
  };
}
