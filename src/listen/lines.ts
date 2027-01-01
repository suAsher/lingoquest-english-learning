/**
 * Words and quoted lines of a dialogue. Apart from the checks in `answers.ts`, so that a page
 * that only looks up where an answer is heard does not carry them.
 */
import type { ListenEpisode, ListenQuestion } from "./types";

const WORD = /[A-Za-z\d]+(?:['’][A-Za-z\d]+)*/g;

export const answerTokens = (text: string) =>
  (text.match(WORD) ?? []).map((word) => word.toLowerCase().replace(/’/g, "'"));

/** The sentences an authored explanation quotes, longest quote first, whatever the punctuation. */
export function quotedLines(
  lines: readonly { en: string }[],
  why: string,
): number[] {
  const phrase = (text: string) => " " + answerTokens(text).join(" ") + " ";
  const quotes = (why.match(/[A-Za-z][ A-Za-z0-9’'.,?!$-]+/g) ?? [])
    .filter((part) => answerTokens(part).length >= 2)
    .sort((a, b) => b.length - a.length);
  const found = quotes.map((quote) =>
    lines.findIndex((item) => phrase(item.en).includes(phrase(quote))),
  );
  return [...new Set(found.filter((line) => line >= 0))];
}
/** Where the answer is heard. If the content ever changes, replay the whole dialogue instead. */
export const questionLine = (
  episode: Pick<ListenEpisode, "lines">,
  question: ListenQuestion,
): number => quotedLines(episode.lines, question.whyZh)[0] ?? -1;
