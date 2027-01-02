/**
 * Two things about a typed reply that single words do not show. People write "size M" for
 * "medium" and "backpack" for "bag": that is the same fact. And "I'm busy on Monday" names the
 * right day to say the opposite: naming a fact is not yet saying what was meant.
 */
import { expandedSentence } from "./answer-key";
import type { TalkContext } from "./talk-details";

const SIZES: Record<string, string> = {
  s: "small",
  m: "medium",
  l: "large",
  xl: "extra large",
};
/** What a lost thing can also be called. Only read as the thing that was meant. */
const KINDS: Record<string, string> = {
  bag: "backpack|rucksack|handbag|schoolbag|purse",
  phone: "mobile phone|cell phone|cellphone|smartphone|iphone|mobile",
  wallet: "purse",
  jacket: "coat",
  bottle: "flask|thermos",
};

/** "I'm not busy on Monday" has a "not" in it and says yes to Monday. */
const FREE: [RegExp, string][] = [
  [/(?:\bam|\bare|'m|'re) not (?:very |too |that |so )?busy\b/gi, " am free"],
  [
    /\b(?:(?:do not|don't) have (?:any |an? )?|have (?:got )?no )(?:class|classes|meetings?|lessons?|plans|work|appointments?)\b/gi,
    "am free",
  ],
  [/\bnot (?:a problem|bad)\b/gi, "fine"],
];

/** The reply with its short forms written out, as far as this dialogue can mean nothing else. */
export function spelledOut(text: string, context?: TalkContext): string {
  const { size, item } = context?.slots ?? {};
  let said = text;
  // "I'm" and "3 p.m." keep their letters.
  if (size)
    said = said.replace(
      /(^|[^\w'’.])(xl|[sml])(?![\w'’])(?!\.\w)/gi,
      (_, before: string, letter: string) =>
        before + SIZES[letter.toLowerCase()],
    );
  if (context?.updates?.day || context?.updates?.time)
    said = FREE.reduce(
      (all, [from, to]) => all.replace(from, to),
      said.replace(/[’‘`]/g, "'"),
    );
  const kinds = context?.scene === "help" && item && KINDS[item];
  return kinds
    ? said.replace(
        new RegExp(`\\b(?:${kinds})(s?)\\b`, "gi"),
        (_, s: string) => item + s,
      )
    : said;
}

/** One statement at a time. A question states nothing. */
const statements = (text: string) =>
  text
    .replace(/[’‘`]/g, "'")
    .replace(/\b([ap])\.m\b\.?/gi, "$1m")
    .split(/([.!?]+)/)
    .reduce<string[]>((all, part, i, parts) => {
      if (i % 2 === 0 && !(parts[i + 1] ?? "").includes("?")) all.push(part);
      return all;
    }, [])
    .flatMap((part) =>
      part.split(/[,;]|\b(?:but|and|so|because|if|when|then)\b/i),
    )
    .map(expandedSentence)
    .filter(Boolean);

const TAKEN =
  /\b(?:busy|unavailable|fully booked|tied up|out of town)\b|\b(?:i|we) (?:already |also )?(?:have|have got|got) (?:an? |another |some |my )?(?:\w+ )?(?:meeting|class|classes|lesson|exam|appointment|interview|shift|plans)\b|\b(?:i|we) (?:have to|must|need to) (?:work|study)\b/;
const NOT_TAKEN = /\b(?:not|never|no)\b/;
/** After the day: "Monday is not OK", "Monday does not work", "Monday is too early". */
const REFUSED =
  /^ (?:\w+ )?(?:is|will be|would be|does|do|will|would|can) (?:(?:not|never|no good)\b|(?:bad|difficult|hard|impossible|terrible|too \w+)\b)/;

const named = (statement: string, value: string) => {
  const at = ` ${statement} `.indexOf(` ${value} `);
  return at < 0 ? null : ` ${statement}`.slice(at + value.length + 1);
};

/** The day or the time this answer settles, when the reply says that it is no good. */
function refused(text: string, context: TalkContext): string | null {
  for (const name of ["day", "time"]) {
    const wanted = context.updates?.[name];
    if (!wanted) continue;
    const value = expandedSentence(wanted).split(" ")[0];
    for (const statement of statements(text)) {
      const after = named(statement, value);
      if (after === null) continue;
      if (
        REFUSED.test(after) ||
        (TAKEN.test(statement) && !NOT_TAKEN.test(statement))
      )
        return wanted;
    }
  }
  return null;
}

const LOST =
  /\b(?:lost|lose|losing|missing|gone|left|forgot|forgotten|stolen|stole|dropped|disappeared|misplaced|took|taken|looking for|can not|could not|did not|do not|without)\b/;
const HELD =
  /\b(?:found|find|picked up|want to buy|would like to buy|need to buy|going to buy|bought|want an?|need an?|would like an?)\b/;

/** What the reply turns round although it names the right thing, ready to show. */
export function turnedRound(
  text: string,
  context?: TalkContext,
): string | null {
  if (!context) return null;
  const day = refused(text, context);
  if (day) return `这句说的是 ${day} 不行，想说的是 ${day} 可以。`;
  const item = context.scene === "help" ? context.updates?.item : undefined;
  if (!item) return null;
  const about = statements(text).filter(
    (statement) => named(statement, item) !== null,
  );
  // "I want to find my bag" is looking for it: only what somebody else lost is "found".
  return about.some((statement) => HELD.test(statement)) &&
    !statements(text).some((statement) => LOST.test(statement)) &&
    !about.some((statement) => /\b(?:to|help \w+) find my\b/.test(statement))
    ? `这句没有说丢了。想说的是丢了 ${item}。`
    : null;
}
