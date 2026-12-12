/**
 * The comparison key for typed answers in the speaking drills. It accepts what a teacher would
 * accept as "the same sentence": contractions or not, "please" or not, and "a glass of" /
 * "some" before a noun. It does not judge grammar; anything else falls back to self-check.
 */
const CONTRACTIONS: [RegExp, string][] = [
  [/\bwon't\b/g, "will not"],
  [/\bcan't\b/g, "can not"],
  [/\bcannot\b/g, "can not"],
  [/\bshan't\b/g, "shall not"],
  [/\b(\w+)n't\b/g, "$1 not"],
  [/\b(i|you|we|they|he|she|it|that|there|who)'d\b/g, "$1 would"],
  [/\b(\w+)'ll\b/g, "$1 will"],
  [/\b(\w+)'ve\b/g, "$1 have"],
  [/\b(\w+)'re\b/g, "$1 are"],
  [/\bi'm\b/g, "i am"],
  [/\b(it|that|there|what|where|who|how|here|he|she)'s\b/g, "$1 is"],
  [/\blet's\b/g, "let us"],
];
// Words that change politeness or quantity but not what is being said.
const OPTIONAL = new Set([
  "please",
  "a",
  "an",
  "the",
  "some",
  "just",
  "um",
  "uh",
  "oh",
]);
const QUANTITY = /\b(a|one) (glass|cup|bottle|can|piece|slice|bowl) of\b/g;

/** Keep word order, negation and articles for sentence-level listening drills. */
export function expandedSentence(value: string): string {
  let text = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}' ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [pattern, replacement] of CONTRACTIONS)
    text = text.replace(pattern, replacement);
  return text;
}

export function answerKey(value: string): string {
  const text = expandedSentence(value).replace(QUANTITY, " ");
  return (
    text
      .split(" ")
      .filter((word) => word && !OPTIONAL.has(word))
      .join(" ")
      .replace(/'/g, "")
      // Only requests with the same speaker, verb and object. "Can you" is a different role.
      .replace(
        /^(?:may|can|could) i (?:get|have) (?=water$|towel$)/,
        "could i have ",
      )
  );
}
