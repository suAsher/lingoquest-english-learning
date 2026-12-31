/**
 * The comparison key for typed answers in the speaking drills. It accepts what a teacher would
 * accept as "the same sentence": contractions or not, "please" or not, and "a glass of" /
 * "some" before a noun. It does not judge grammar; anything else falls back to self-check.
 */
const ADVERB = "(?:(?:not|never|already|just|always|only|really|also) )*";
/** After these "'s" can only be "has": "it's been", "she's got a cold". */
export const HAS = `${ADVERB}(?:been|got|had)\\b`;
/** After these "'d" can only be "had": "you'd better go", "I'd never seen it". */
export const HAD = `${ADVERB}(?:been|better|seen|done|gone|taken|given|known|written|eaten|forgotten|begun|chosen|driven|spoken|broken|had)\\b`;
const CONTRACTIONS: [RegExp, string][] = [
  [/\bwon't\b/g, "will not"],
  [/\bcan't\b/g, "can not"],
  [/\bcannot\b/g, "can not"],
  [/\bshan't\b/g, "shall not"],
  [/\b(\w+)n't\b/g, "$1 not"],
  [
    new RegExp(`\\b(i|you|we|they|he|she|it|that|there|who)'d(?= ${HAD})`, "g"),
    "$1 had",
  ],
  [/\b(i|you|we|they|he|she|it|that|there|who)'d\b/g, "$1 would"],
  [/\b(\w+)'ll\b/g, "$1 will"],
  [/\b(\w+)'ve\b/g, "$1 have"],
  [/\b(\w+)'re\b/g, "$1 are"],
  [/\bi'm\b/g, "i am"],
  [
    new RegExp(
      `\\b(it|that|there|what|where|who|how|here|he|she)'s(?= ${HAS})`,
      "g",
    ),
    "$1 has",
  ],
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

/** Written with a hyphen, a space or in one, they are the same word. */
export const ONE_WORD = /\b(wi|e)[- ](fi|mail)\b/gi;

/** Keep word order, negation and articles for sentence-level listening drills. */
export function expandedSentence(value: string): string {
  let text = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(ONE_WORD, "$1$2")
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

/** "Dr. Sam", "10 a.m." and "Jun. 16" do not end a sentence. */
const SHORTENED =
  /\b(Mr|Mrs|Ms|Dr|Prof|St|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun|etc|vs|approx)\.(?=\s*[\w])/gi;
/** The sentences of a typed answer, without their end marks. */
export const sentencesIn = (text: string): string[] =>
  text
    .replace(/\b([ap])\.\s?m\.?(?=\W|$)/gi, "$1m")
    .replace(/\b(e)\.g\.|\b(i)\.e\./gi, "$1$2")
    .replace(SHORTENED, "$1")
    .split(/[.!?;]+(?=\s|$)|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);

const ORDINALS =
  "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(
    " ",
  );
const CARDINALS =
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const MONTHS =
  "(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)";
const DAY_WORD = `(?:(?:twenty|thirty)[- ])?(?:${[...ORDINALS, ...CARDINALS, "thirtieth", "thirty"].join("|")})`;
function dayNumber(word: string): number | null {
  const one = (part: string) =>
    part === "thirtieth" || part === "thirty"
      ? 30
      : Math.max(ORDINALS.indexOf(part), CARDINALS.indexOf(part)) + 1;
  const [tens, unit] = word.toLowerCase().split(/[- ]/);
  const day = unit ? one(tens) + one(unit) : one(tens);
  return day >= 1 && day <= 31 ? day : null;
}
/** "June sixteenth", "the sixteenth of June" and "June 16" are written alike. */
export const datesInDigits = (text: string): string =>
  text
    .replace(
      new RegExp(`\\b(${MONTHS}\\.? (?:the )?)(${DAY_WORD})\\b`, "gi"),
      (whole, before: string, word: string) =>
        dayNumber(word) ? before + dayNumber(word) : whole,
    )
    .replace(
      new RegExp(`\\b(${DAY_WORD})( of ${MONTHS})\\b`, "gi"),
      (whole, word: string, after: string) =>
        dayNumber(word) ? dayNumber(word) + after : whole,
    )
    .replace(
      new RegExp(
        `\\bthe ((?:twenty|thirty)[- ](?:${ORDINALS.slice(0, 9).join("|")})|${ORDINALS.slice(9).join("|")}|thirtieth)\\b`,
        "gi",
      ),
      (whole, word: string) =>
        dayNumber(word) ? `the ${dayNumber(word)}th` : whole,
    );
