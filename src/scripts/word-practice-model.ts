import { MAX_SCRIPT_CHARACTERS, MAX_SCRIPT_WORDS } from "./model";

export interface PracticeWord {
  readonly text: string;
  /** UTF-16 offsets into the untouched source string; end is exclusive. */
  readonly start: number;
  readonly end: number;
  readonly key: string;
  readonly lookup: string;
}

/** Keep source spelling intact; unlike scriptWords, contractions are not expanded. */
export function extractPracticeWords(text: string): PracticeWord[] {
  if (text.length > MAX_SCRIPT_CHARACTERS)
    throw new Error("讲稿过长，请分段练习单词。");
  const words = [
    ...text.matchAll(
      /[\p{Script=Latin}\p{M}0-9]+(?:['’‘][\p{Script=Latin}\p{M}0-9]+)*/gu,
    ),
  ]
    .filter((match) => /\p{Script=Latin}/u.test(match[0]))
    .map((match) => ({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
      key: `${match.index}:${match.index + match[0].length}`,
      lookup: match[0].normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'"),
    }));
  if (words.length > MAX_SCRIPT_WORDS)
    throw new Error("讲稿单词过多，请分段练习。");
  return words;
}
