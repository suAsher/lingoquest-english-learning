/**
 * A reply typed instead of built from tiles. The dialogue only needs its facts: which drink,
 * which day. A known wording is right, a missing or different fact is named, and any other
 * wording is left to the learner. It does not judge grammar.
 */
import { changedNegation } from "../listen/answers";
import { answerKey, expandedSentence } from "./answer-key";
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
const DIGITS =
  "zero one two three four five six seven eight nine ten eleven twelve".split(
    " ",
  );
const tokens = (text: string) =>
  plainWords(text)
    .replace(/\b(\d{1,2}) ?(am|pm)\b/g, "$1 $2")
    .split(" ")
    .map((word) => DIGITS[Number(word)] ?? word)
    .flatMap((word) => /^(.+)(am|pm)$/.exec(word)?.slice(1) ?? [word]);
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
const facts = (text: string) =>
  tokens(text).filter((word) => !COMMON.has(word));

export function talkTyped(
  accepted: readonly string[],
  /** Accepted wordings of the other answers of this turn. */
  others: readonly string[],
  text: string,
): TypedCheck {
  const given = tokens(text);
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
  // The facts of this answer are the words every wording of it shares.
  const [first, ...rest] = accepted.map(facts);
  const needed = [...new Set(first)].filter((word) =>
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
  const typo = missing.flatMap((word) => {
    const near = given.find((other) => almost(other, word));
    return near ? [`${near} → ${word}`] : [];
  });
  if (typo.length)
    return { outcome: "fix", message: `检查一下拼写：${typo.join("，")}。` };
  if (missing.length && instead.length)
    return {
      outcome: "fix",
      message: `你说的是 ${instead.join("、")}，想说的应该是 ${missing.join("、")}。`,
    };
  if (missing.length)
    return {
      outcome: "fix",
      message: `还没说到 ${missing.join("、")}，对方可能不明白。`,
    };
  if (accepted.every((line) => changedNegation(line, text)))
    return {
      outcome: "fix",
      message: "肯定和否定跟你想说的不同，检查一下有没有说反。",
    };
  return {
    outcome: "self",
    message: "和参考说法不同。对照一下，对方能听懂你的意思吗？",
  };
}
