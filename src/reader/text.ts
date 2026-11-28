/** Same word rule as the speech worker and `targetIssue`: hyphens split, apostrophes join. */
const WORD = /[\p{Script=Latin}\p{M}\d]+(?:['’][\p{Script=Latin}\p{M}\d]+)*/gu;

export interface Token {
  text: string;
  start: number;
  end: number;
}

export function tokenize(text: string): Token[] {
  return [...text.matchAll(WORD)].map((match) => ({
    text: match[0],
    start: match.index,
    end: match.index + match[0].length,
  }));
}

export const wordCount = (text: string) => tokenize(text).length;

export const normalizeWord = (word: string) =>
  word.normalize("NFKC").toLowerCase().replace(/’/g, "'");
