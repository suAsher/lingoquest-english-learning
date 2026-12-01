/**
 * Text checks for typed or transcribed answers. They compare words only: they cannot
 * judge grammar, meaning or pronunciation, and the screens say so.
 */
const WORD = /[A-Za-z\d]+(?:['’][A-Za-z\d]+)*/g;

export const answerTokens = (text: string) =>
  (text.match(WORD) ?? []).map((word) => word.toLowerCase().replace(/’/g, "'"));

export type Verdict = "match" | "close" | "differs";

/** How much of the reference sentence appears in the answer (order ignored). */
export function compareToReference(
  reference: string,
  answer: string,
): { verdict: Verdict; missing: string[]; extra: string[] } {
  const expected = answerTokens(reference);
  const given = answerTokens(answer);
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
    missing.length === 0 && pool.length <= 1
      ? "match"
      : share >= 0.6
        ? "close"
        : "differs";
  return { verdict, missing, extra: pool };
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
