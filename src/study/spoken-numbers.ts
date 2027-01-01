/**
 * Numbers, sums of money and shares as they are said: "thirty-five percent", "fifteen dollars and
 * fifty cents". Counts up to twelve are left as words, and so is what is no number when read from
 * left to right: "seven thirty" is a time.
 */
const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const WORD = `(?:${[...ONES, ...TENS].join("|")})`;
const SAID = `(?:(?:a|one) (?:hundred|thousand|million)|${WORD})(?:(?:[ -]|,? and (?=${WORD}\\b))(?:${WORD}|hundred|thousand|million)\\b)*`;
const FIGURE = "\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?";
const COIN = "dollar|pound|euro|yuan";
const SIGNS: Record<string, string> = {
  dollar: "$",
  pound: "£",
  euro: "€",
  yuan: "¥",
  cent: "$",
  penny: "£",
};
const PHRASE = new RegExp(
  [
    `(?<whole>\\b(?:${SAID})|[$£€]?${FIGURE})(?: (?<coin>${COIN})s?)?,?(?: and)? (?<small>(?:${SAID})|\\d{1,2}) (?<cent>cent|penny|pence)s?\\b`,
    `\\b(?<only>(?:${SAID})|\\d{1,2}) (?<coins>cents?|pence)\\b`,
    `\\b(?<share>${SAID}) (?<percent>per ?cent)\\b`,
    `\\b(?<sum>${SAID}) (?<money>${COIN})s?\\b`,
    `\\b(?<count>${SAID})\\b`,
  ].join("|"),
  "gi",
);

/** The number a run of words makes, or null when it makes none. */
export function numberSaid(text: string): number | null {
  const words = text
    .toLowerCase()
    .replace(/,/g, "")
    .replace(/\band\b/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  let total = 0;
  let part = 0;
  // What the next word may still add: after "twenty" only one to nine.
  let room = 1000;
  for (const word of words) {
    if (word === "a") {
      part = 1;
      continue;
    }
    if (word === "hundred") {
      if (!part || part > 99) return null;
      part *= 100;
      room = 100;
      continue;
    }
    if (word === "thousand" || word === "million") {
      if (!part) return null;
      total += part * (word === "thousand" ? 1000 : 1_000_000);
      part = 0;
      room = 1000;
      continue;
    }
    const ten = TENS.indexOf(word);
    const value = ten < 0 ? ONES.indexOf(word) : (ten + 2) * 10;
    if (value < 0 || value >= room) return null;
    part += value;
    room = ten < 0 ? 0 : 10;
  }
  return words.length ? total + part : null;
}
const valueOf = (text: string) =>
  /\d/.test(text) ? Number(text.replace(/[$£€,]/g, "")) : numberSaid(text);

export interface SpokenNumber {
  from: number;
  show: string;
  value: number;
  currency?: string;
  percent?: true;
}
export function spokenNumbers(text: string): SpokenNumber[] {
  return [...text.matchAll(PHRASE)].flatMap((match): SpokenNumber[] => {
    const at = { from: match.index, show: match[0] };
    const g = match.groups!;
    if (g.cent) {
      // "15 and fifty cents" needs a coin or a sign to be a sum.
      if (!g.coin && !/[$£€]/.test(g.whole)) return [];
      const whole = valueOf(g.whole);
      const small = valueOf(g.small);
      if (whole === null || small === null || small > 99) return [];
      return [
        {
          ...at,
          value: Math.round(whole * 100 + small) / 100,
          currency: SIGNS[g.coin?.toLowerCase() ?? ""] ?? g.whole[0],
        },
      ];
    }
    if (g.only) {
      const value = valueOf(g.only);
      return value === null
        ? []
        : [
            {
              ...at,
              value: value / 100,
              currency: /^c/i.test(g.coins) ? "$" : "£",
            },
          ];
    }
    const value = numberSaid(g.share ?? g.sum ?? g.count);
    if (value === null) return [];
    if (g.share) return [{ ...at, value, percent: true }];
    if (g.sum)
      return [{ ...at, value, currency: SIGNS[g.money.toLowerCase()] }];
    return value > 12 ? [{ ...at, value }] : [];
  });
}
