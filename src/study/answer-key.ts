/**
 * The comparison key for typed answers in the speaking drills. It accepts what a teacher would
 * accept as "the same sentence": contractions or not, "please" or not, and "a glass of" /
 * "some" before a noun. It does not judge grammar; anything else falls back to self-check.
 */
const ADVERB = "(?:(?:not|never|already|just|always|only|really|also) )*";
/** After these "'s" can only be "has": "it's been", "she's got a cold". */
export const HAS = `${ADVERB}(?:been|got|had|arrived|landed|happened|returned|(?:just|already) (?:left|gone|come|started|finished|begun|called|moved|eaten|woken|got|done|made|taken|sent|seen))\\b`;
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
    .replace(SHORTENED, (whole, short: string, at: number, all: string) => {
      const next = all.slice(at + whole.length).trimStart();
      // "No. I can't." and "She sat. She ate." end a sentence, "No. 5" and "Sat. morning" do not.
      const ends =
        (/^no$/i.test(short) && !/^\d/.test(next)) ||
        (/^(?:sat|sun|wed|mar|dec)$/.test(short) && /^[A-Z]/.test(next));
      return ends ? whole : short;
    })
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
const MONTH_STARTS = "jan feb mar apr may jun jul aug sep oct nov dec".split(
  " ",
);
const DATE_DAY = `(?:\\d{1,2}(?:st|nd|rd|th)?|${DAY_WORD})`;
const DATE_YEAR = "(?:,? ((?:19|20)\\d{2}))?(?![\\d:])";
const DATE = new RegExp(
  `\\b(${MONTHS})\\.? (?:the )?(${DATE_DAY})\\b${DATE_YEAR}|\\b(?:the )?(${DATE_DAY})(?: of)? (${MONTHS})\\b\\.?${DATE_YEAR}`,
  "gi",
);
/** The same places in every match as in DATE, and after them those of a date in figures. */
const FIGURES =
  /(?<![\d/.-])(?:()()()()()()((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.]((?:19|20)\d{2}))(?![\d/-]|\.\d)/g;
export interface WrittenDate {
  /** "6-17" */
  day: string;
  /** The other way to read "7/4/2027": nobody can tell which comes first. */
  other?: string;
  year: string;
  from: number;
  show: string;
}
/** Dates as they are written: "June 17, 2027", "17 June 2027" and "the 17th of June" name one day. */
export const datesIn = (text: string): WrittenDate[] =>
  [...text.matchAll(DATE), ...text.matchAll(FIGURES)]
    .sort((a, b) => a.index - b.index)
    .flatMap((found) =>
      (found[7] || found[10] ? inFigures : inWords)(found, text),
    );
/** "2027-07-04" and "7/4/2027". */
function inFigures(found: RegExpExecArray | RegExpMatchArray): WrittenDate[] {
  const [show, , , , , , , y1, m1, d1, a, b, y2] = found;
  const make = (month: number, day: number) =>
    month >= 1 && month <= 12 && day >= 1 && day <= 31
      ? `${month}-${day}`
      : null;
  const at = { from: found.index!, show };
  if (y1) {
    const day = make(Number(m1), Number(d1));
    return day ? [{ day, year: y1, ...at }] : [];
  }
  const american = make(Number(a), Number(b));
  const british = make(Number(b), Number(a));
  const day = american ?? british;
  if (!day) return [];
  const two = american && british && american !== british;
  return [{ day, year: y2, ...at, ...(two ? { other: british } : {}) }];
}
function inWords(
  found: RegExpExecArray | RegExpMatchArray,
  text: string,
): WrittenDate[] {
  const [show, m1, d1, y1, d2, m2, y2] = found;
  const word = d1 ?? d2;
  const day = /^\d/.test(word) ? parseInt(word, 10) : dayNumber(word);
  const month = MONTH_STARTS.indexOf((m1 ?? m2).toLowerCase().slice(0, 3)) + 1;
  // "You may first go" and "they march one by one" are no dates.
  if (
    !day ||
    day > 31 ||
    (/^(?:may|march)$/i.test(m1 ?? m2) && !/^\d/.test(word)) ||
    // "Room 12 may be free."
    (/^may$/i.test(m2 ?? "") &&
      /^ (?:be|not|have|need|also|still|go|come|take|want)\b/i.test(
        text.slice(found.index! + show.length),
      )) ||
    // "Every July one student speaks."
    (d1 !== undefined &&
      !y1 &&
      CARDINALS.includes(d1.toLowerCase()) &&
      /^ [a-z]/i.test(text.slice(found.index! + show.length)))
  )
    return [];
  return [
    {
      day: `${month}-${day}`,
      year: y1 ?? y2 ?? "",
      from: found.index!,
      show: show.trim(),
    },
  ];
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
