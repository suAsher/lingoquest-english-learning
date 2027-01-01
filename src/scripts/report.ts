/**
 * What to say about a sentence written from memory. The word comparison in `compare.ts` is what
 * records are counted by and cannot change; this one reads figures, times, abbreviations and
 * short forms as people do, so "$4.5" is "$4.50" and "-12" is not "12".
 */
import { NOUN_HAS, NOUN_IS } from "../listen/contractions";
import { datesIn, HAD, HAS } from "../study/answer-key";
import { spokenNumbers } from "../study/spoken-numbers";

interface Token {
  kind: "word" | "number" | "time" | "date";
  /** As it was written. */
  show: string;
  key: string;
  /** Other readings: "'s" is "is" or "has". */
  also?: string[];
  value?: number;
  currency?: string;
  half?: "am" | "pm";
  /** Of a date. */
  year?: string;
  /** The other way to read a date in figures. */
  other?: string;
  /** Written as an abbreviation. */
  short?: true;
}

const SIGNS: Record<string, string> = {
  dollar: "$",
  pound: "£",
  euro: "€",
  yuan: "¥",
};
const SHORT: Record<string, string> = {
  "'m": "am",
  "'re": "are",
  "'ve": "have",
  "'ll": "will",
};
const PART =
  /(\d{1,2})(?::(\d{2}))?\s?([ap])\.?\s?m\b\.?|(\d{1,2}):(\d{2})(?!\d)|((?:\b(?:minus|negative)\s+)|(?<![\w.,])-(?=\s?[$£€¥]?\d))?(?:([$£€¥])\s?)?(\d(?:[\d,]*\d)?(?:\.\d+)?|\.\d+)(?![a-z\d])(?:\s?(%|per ?cent\b))?(?:\s(dollar|pound|euro|yuan)s?\b)?|((?:[A-Za-z]\.){2,})|([A-Za-z0-9]+(?:'[A-Za-z]+)*)/gi;

const word = (show: string, key = show.toLowerCase()): Token => ({
  kind: "word",
  show,
  key,
});
/** `after` are the words that follow, in lower case. */
function split(show: string, after: string): Token[] {
  const low = show.toLowerCase();
  if (low === "can't" || low === "cannot") return [word("can"), word("not")];
  if (low === "won't") return [word("will"), word("not")];
  if (low === "shan't") return [word("shall"), word("not")];
  if (low === "let's") return [word("let"), word("us")];
  if (low.endsWith("n't")) return [word(show.slice(0, -3)), word("not")];
  const end = /'(?:m|re|ve|ll|s|d)$/.exec(low)?.[0];
  if (!end) return [word(show)];
  const base = word(show.slice(0, -end.length));
  if (SHORT[end]) return [base, word(SHORT[end])];
  // "It's" is "it is" or "it has", and after a name it is "of". What follows tells.
  return [base, { ...word(end), also: readings(base.key, end, after) }];
}
const HAS_ONLY = new RegExp(`^${HAS}`);
const HAD_ONLY = new RegExp(`^${HAD}`);
/** A finished action after "'s" and "'d", where both readings can stand: "it's finished". */
const FINISHED =
  /^(?:(?:not|never|already|just|always|only|really|also) )*(?:gone|done|become|come|run|left|lost|made|taken|given|found|broken|stopped|changed|put|cut|set|hit|let|told|sold|sent|met|kept|bought|brought|thought|caught|taught|heard|felt|paid|said|won|built|spent|slept|held|stood|understood|begun|sung|swum|drunk|rung|worn|torn|shown|known|grown|flown|drawn|thrown|blown|\w{3,}ed|\w{2,}en)\b/;
/** The same as a plain verb, so "he'd come" and "he'd let" can be "would" too. */
const BASE_TOO =
  /^(?:(?:not|never|already|just|always|only|really|also) )*(?:become|come|run|put|cut|set|hit|let|need|\w*eed|happen|open|listen|\w+(?:pp|t|rd|st|ght|th|sh)en)\b/;
/** What a finished action is done to, without "the" or "her": "invited three friends", "eaten lunch". */
const THINGS =
  "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|some|any|many|several|few|most|more|enough|no|lots|plenty|something|everything|nothing|anything|someone|everyone|breakfast|lunch|dinner|supper|food|water|coffee|tea|milk|money|work|homework|english|chinese|french|spanish|maths?|books|letters|emails|photos|pictures|friends|people|things|tickets|clothes|music|football|basketball|school|university)";
const WITH_BARE_THING = new RegExp(
  `^(?:(?:not|never|already|just|always|only|really|also) )*(?!(?:given|told|asked|taught|shown|sent|offered|paid|called|named)\\b)\\w+ ${THINGS}\\b`,
);
/** Nobody "has invited to the party": these need something done to them, or are feelings. */
const DONE_TO =
  /^(?:(?:not|never|already|just|always|only|really|also) )*(?:invited|allowed|supposed|located|named|interested|excited|surprised|pleased|worried|tired|bored|scared|based|born|expected|required|scheduled|known|needed|made (?:of|from|in|by)|built (?:in|by|of)|caught in|stuck)(?=$| (?:to|by|in|at|on|for|from|with|about|of|as|again|too|now|today|tomorrow|tonight|this|next|here|there|and|but|so|because|until|by)\b)/;
/** "She's finished her report": with a thing after it, it was done and "is" makes no sense. */
const WITH_THING =
  /^(?:(?:not|never|already|just|always|only|really|also) )*(?!(?:interested|used|married|engaged|supposed|allowed|asked|told|given|called|named|paid|offered|taught|shown|sent)\b)\w+ (?:my|your|his|her|its|our|their|the|a|an|this|that|these|those|all|both|every|it|them|me|him|us)\b/;
const PRONOUN = /^(?:it|that|there|this|what|where|who|when|how|here|he|she)$/;
function readings(who: string, end: string, after: string): string[] {
  // "Lin's desk" is neither. "Everyone's here" and "the team's arrived" are.
  if (end === "'s" && !PRONOUN.test(who)) {
    const [first = ""] = after.split(" ");
    if (NOUN_HAS.test(first)) return ["has", "is"];
    // "The team's invited to lunch". "Lin's used car" stays hers.
    if (DONE_TO.test(after)) return ["is"];
    return NOUN_IS.test(first) ? ["is"] : [];
  }
  const [first, second, only] =
    end === "'s" ? ["is", "has", HAS_ONLY] : ["would", "had", HAD_ONLY];
  if (only.test(after)) return [second];
  if (!FINISHED.test(after)) return [first];
  // "He'd left" is never "he would left".
  if (end === "'s" && DONE_TO.test(after)) return [first];
  const sure =
    end === "'d"
      ? !BASE_TOO.test(after)
      : WITH_THING.test(after) ||
        // "She's told me" and "He's gone to work": nobody "is told me".
        /^(?:(?:not|never|already|just|always|only|really|also) )*(?:gone (?:home|to|into|for|back|out)|\w+(?:ed|en|ld|nt|ght|own|id) (?:me|him|us|them|you))\b/.test(
          after,
        ) ||
        // "It's broken glass" names what it is. A person has done something to it.
        ((who === "he" || who === "she") && WITH_BARE_THING.test(after));
  return sure ? [second] : [first, second];
}
/** A date is one thing, whichever way round it is written. */
function tokensOf(text: string): Token[] {
  const source = text
    .normalize("NFKC")
    .replace(/[’‘]/g, "'")
    .replace(/\b12(?::00)?\s+(noon|midday|midnight)\b/gi, "$1")
    .replace(/[−–—](?=\s?[$£€¥]?\d)/g, "-");
  const dates = datesIn(source);
  let from = 0;
  return [...dates, null].flatMap((date) => {
    const before = plainTokens(source.slice(from, date?.from));
    if (!date) return before;
    from = date.from + date.show.length;
    return [
      ...before,
      {
        kind: "date",
        // The full stop is the sentence's own, except after "Jan.".
        show: date.show.replace(
          /(?<=ary|ber|march|april|may|june|july|august)\.$/i,
          "",
        ),
        key: date.day,
        year: date.year,
        ...(date.other ? { other: date.other } : {}),
      } satisfies Token,
    ];
  });
}
/** "Fifteen dollars and fifty cents" is one sum, as "$15.50" is. */
function plainTokens(source: string): Token[] {
  let from = 0;
  const said = spokenNumbers(source);
  return [...said, null].flatMap((number) => {
    const before = writtenTokens(
      source.slice(from, number?.from),
      source.slice(number?.from ?? source.length),
    );
    if (!number) return before;
    from = number.from + number.show.length;
    return [
      ...before,
      {
        kind: "number",
        show: number.show,
        value: number.value,
        key: `${number.value}${number.percent ? "%" : ""}`,
        ...(number.currency ? { currency: number.currency } : {}),
      } satisfies Token,
    ];
  });
}
/** `next` follows the source: "she's twenty" is read with what comes after "she's". */
function writtenTokens(source: string, next: string): Token[] {
  return [...source.matchAll(PART)].flatMap((match): Token[] => {
    const [
      whole,
      hour,
      minute,
      half,
      h,
      m,
      minus,
      sign,
      figure,
      percent,
      name,
      dotted,
      plain,
    ] = match;
    const show = whole.trim();
    if (half) {
      const part = half.toLowerCase() === "a" ? "am" : "pm";
      return [
        {
          kind: "time",
          show,
          half: part,
          key: `${Number(hour)}:${minute ?? "00"}${part}`,
        },
      ];
    }
    if (h) return [{ kind: "time", show, key: `${Number(h)}:${m}` }];
    if (figure) {
      const value = Number(figure.replace(/,/g, "")) * (minus ? -1 : 1);
      const currency = sign ?? SIGNS[name?.toLowerCase() ?? ""];
      return [
        {
          kind: "number",
          show,
          value,
          key: `${value}${percent ? "%" : ""}`,
          ...(currency ? { currency } : {}),
        },
      ];
    }
    if (dotted) {
      const letters = dotted.replace(/\./g, "");
      return [{ ...word(show, letters.toLowerCase()), short: true }];
    }
    return /^[A-Z]{2,}$/.test(plain)
      ? [{ ...word(plain), short: true }]
      : split(
          plain,
          (source.slice(match.index + whole.length) + next)
            .replace(/^[^A-Za-z.!?;]+/, "")
            .split(/[.!?;]/)[0]
            .toLowerCase(),
        );
  });
}
const COUNTS =
  "zero one two three four five six seven eight nine ten eleven twelve".split(
    " ",
  );
/** "3" and "three". */
const spelled = (figure: Token, other: Token) =>
  figure.kind === "number" &&
  !figure.currency &&
  other.kind === "word" &&
  figure.key === String(figure.value) &&
  COUNTS[figure.value ?? -1] === other.key;
/**
 * Minutes since midnight. "16:30", "08:00" and "12:00" count to twenty-four. "8:00" alone can be
 * either, so it agrees with "8 a.m." but never with "8 p.m.".
 */
const minutesOf = ({ kind, key }: Token) => {
  if (kind === "word")
    return key === "noon" || key === "midday"
      ? 720
      : key === "midnight"
        ? 0
        : null;
  const [, hour, minute, half] =
    (kind === "time" && /^(\d+):(\d+)(am|pm)?$/.exec(key)) || [];
  if (!hour) return null;
  const h = Number(hour);
  return half
    ? ((h % 12) + (half === "pm" ? 12 : 0)) * 60 + Number(minute)
    : (h % 24) * 60 + Number(minute);
};
const sameTime = (a: Token, b: Token) =>
  (a.kind === "time" || b.kind === "time") &&
  minutesOf(a) !== null &&
  minutesOf(a) === minutesOf(b);
/** "7/4/2027" for July 4 or for April 7: right if one of the two is meant. */
const perhapsDate = (a: Token, b: Token) =>
  a.kind === "date" &&
  b.kind === "date" &&
  a.year === b.year &&
  Boolean(a.other) !== Boolean(b.other) &&
  (a.key === b.other || a.other === b.key || a.key === b.key);
const same = (a: Token, b: Token) =>
  perhapsDate(a, b) ||
  spelled(a, b) ||
  sameTime(a, b) ||
  spelled(b, a) ||
  (a.kind === b.kind &&
    (a.key + (a.year ?? "") === b.key + (b.year ?? "") ||
      Boolean(a.also?.includes(b.key)) ||
      Boolean(b.also?.includes(a.key))));

type Pair = [Token | null, Token | null];
/** The cheapest way from one to the other, word by word. */
function align(left: Token[], right: Token[]): Pair[] {
  const width = right.length + 1;
  const cost = new Uint16Array((left.length + 1) * width);
  for (let i = 0; i <= left.length; i += 1) cost[i * width] = i;
  for (let j = 0; j <= right.length; j += 1) cost[j] = j;
  for (let i = 1; i <= left.length; i += 1)
    for (let j = 1; j <= right.length; j += 1)
      cost[i * width + j] = Math.min(
        cost[(i - 1) * width + j - 1] +
          (same(left[i - 1], right[j - 1]) ? 0 : 1),
        cost[(i - 1) * width + j] + 1,
        cost[i * width + j - 1] + 1,
      );
  const pairs: Pair[] = [];
  let i = left.length;
  let j = right.length;
  while (i > 0 || j > 0) {
    const here = cost[i * width + j];
    if (
      i > 0 &&
      j > 0 &&
      here ===
        cost[(i - 1) * width + j - 1] +
          (same(left[i - 1], right[j - 1]) ? 0 : 1)
    )
      pairs.push([left[--i], right[--j]]);
    else if (i > 0 && here === cost[(i - 1) * width + j] + 1)
      pairs.push([left[--i], null]);
    else pairs.push([null, right[--j]]);
  }
  return pairs.reverse();
}

export interface ScriptReport {
  /** Everything that was meant is there, whatever the spelling of figures and short forms. */
  same: boolean;
  /** What is wrong, one thing each. */
  lines: string[];
  /** Those of the lines that are about figures and times. */
  figures: string[];
  /** The same thing written another way. No mistake. */
  notes: string[];
  /** Short forms written out where both readings make sense: only the learner knows which. */
  unsure: string[];
}

function figureLine(wanted: Token[], written: Token[]): string {
  const show = (list: Token[]) => list.map((item) => item.show).join(" ");
  if (!wanted.length) return `多写了 ${show(written)}`;
  if (!written.length) return `漏了 ${show(wanted)}`;
  const [a] = wanted;
  const [b] = written;
  const both = `原文是 ${show(wanted)}，你写的是 ${show(written)}`;
  if (wanted.length === 1 && written.length === 1) {
    if (
      a.half &&
      b.half &&
      a.half !== b.half &&
      a.key.slice(0, -2) === b.key.slice(0, -2)
    )
      return `上午和下午写反了：${both}`;
    if (a.value !== undefined && b.value !== undefined && a.value === -b.value)
      return `${a.value < 0 ? "少了负号" : "多了负号"}：${both}`;
  }
  if (a.kind === "date" && b.kind === "date" && a.key === b.key)
    return b.year && a.year
      ? `年份不同：${both}`
      : `${b.year ? "多写了年份" : "漏了年份"}：${both}`;
  return `${a.kind === "date" || b.kind === "date" ? "日期" : a.kind === "time" ? "时间" : a.currency ? "金额" : "数字"}不同：${both}`;
}

export function scriptReport(expected: string, actual: string): ScriptReport {
  const lines: string[] = [];
  const figures: string[] = [];
  const notes: string[] = [];
  const unsure: string[] = [];
  const pairs = align(tokensOf(expected), tokensOf(actual));
  for (let i = 0; i < pairs.length; i += 1) {
    const [a, b] = pairs[i];
    if (a && b && same(a, b)) {
      if (b.other && !a.other) {
        const [first, second] = [b.key, b.other].map((day) =>
          day.replace("-", " 月 "),
        );
        unsure.push(
          `${b.show} 可以读成 ${first} 日，也可以读成 ${second} 日。写成 ${a.show} 就不会弄错`,
        );
        continue;
      }
      if ((a.also?.length ?? 0) > 1 && !b.also)
        unsure.push(
          `你把 ${a.show} 写成了 ${b.show}。只看这句，它是 ${a.also!.join(" 或 ")} 都通，对照意思核对一下`,
        );
      if (a.currency && !b.currency)
        figures.push(
          `少了货币符号 ${a.currency}：原文是 ${a.show}，你写的是 ${b.show}`,
        );
      else if (a.currency && b.currency && a.currency !== b.currency)
        figures.push(`货币不同：原文是 ${a.show}，你写的是 ${b.show}`);
      else if (a.short && !b.short)
        notes.push(`${a.show} 是缩写，通常写成大写`);
      else if (
        (a.kind !== "word" || a.short) &&
        a.show.toLowerCase() !== b.show.toLowerCase()
      )
        notes.push(`${b.show} 和原文的 ${a.show} 写法不同，意思一样`);
      if (
        figures.length > lines.filter((line) => figures.includes(line)).length
      )
        lines.push(figures[figures.length - 1]);
      continue;
    }
    // Neighbouring differences belong together: "$4.50" and "$4 50".
    let end = i;
    while (
      end + 1 < pairs.length &&
      !(
        pairs[end + 1][0] &&
        pairs[end + 1][1] &&
        same(pairs[end + 1][0]!, pairs[end + 1][1]!)
      )
    )
      end += 1;
    const part = pairs.slice(i, end + 1);
    const isFigure = (item: Token | null) =>
      item !== null && item.kind !== "word";
    const wanted = part.flatMap(([item]) =>
      item && isFigure(item) ? [item] : [],
    );
    const written = part.flatMap(([, item]) =>
      item && isFigure(item) ? [item] : [],
    );
    if (wanted.length || written.length) {
      figures.push(figureLine(wanted, written));
      lines.push(figures[figures.length - 1]);
    }
    /** What a short form stands for, where only one reading is possible. */
    const meant = ({ show, also }: Token) =>
      also?.length === 1 ? `${also[0]}（写作 ${show}）` : show;
    for (const [left, right] of part) {
      const from = left && !isFigure(left) ? left : null;
      const to = right && !isFigure(right) ? right : null;
      if (from && to) lines.push(`${to.show} → ${meant(from)}`);
      else if (from) lines.push(`漏了 ${meant(from)}`);
      else if (to) lines.push(`多了 ${to.show}`);
    }
    i = end;
  }
  return {
    same: !lines.length,
    lines,
    figures,
    notes: [...new Set(notes)],
    unsure: [...new Set(unsure)],
  };
}
