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
