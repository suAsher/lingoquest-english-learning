/**
 * Other natural orders of the words in one authored reply. The learner builds it from tiles, so
 * the words are given and only their order can differ: "Can I please have coffee?" says the same
 * as "Can I have coffee, please?". The orders come from a few rules whose results were read
 * through for every published reply; whatever they do not produce is not accepted.
 */
import { ONE_WORD } from "./answer-key";

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(ONE_WORD, "$1$2")
    .replace(/([ap])\.m\b\.*/g, "$1m")
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
export const plainWords = (text: string) => words(text).join(" ");

/** "just for tonight" can also stand before the verb, or after "for". */
const JUST = /^((?:can|could|may) i) (\w+)( .+?)? just for (\w+)/;
const MODAL = /^((?:can|could|will|may) (?:i|you|we)) /;
const IMPERATIVE = /^(?:ask|check|keep|print|write) /;
const STATEMENT = /^(?:i|i'll|i'm|i'd|i've|we|we'll|we'd|it|my) /;
/** Swapping what stands on either side of these turns the meaning round. */
const COMPARES = /^(.+) (sounds better than) (.+)$|^(i prefer) (.+) (to) (.+)$/;
const WHEN_WHERE = "(?:at|by|before|on|until)";
const LAST_PHRASE = new RegExp(
  `^(.+?) (${WHEN_WHERE}(?: (?!${WHEN_WHERE} )[a-z0-9']+){1,4}|for me|in my free time|next time|now|today|tonight)$`,
);
/** Here the last phrase belongs to the word before it and cannot leave it. */
const BOUND = /\b(?:focus on|starting|change the plan|i think)\b/;
const TWO_PHRASES =
  /^(.*\b(?:go|went|meet|see you|send it|email it|share it|put it|keep it)) ((?:to|on|at|by|with|in|for) .+?) ((?:on|at|by|before|with|until) .+)$/;

function moved(sentence: string): string[] {
  const found = new Set([sentence]);
  const each = (change: (text: string) => (string | null | undefined)[]) => {
    for (const text of [...found])
      for (const other of change(text)) if (other) found.add(other);
  };
  if (COMPARES.test(sentence)) return [sentence];
  // "please" is taken out first and put back into each place it can have.
  const polite = /(?:^please | please$)/.test(sentence);
  if (polite) {
    found.clear();
    found.add(sentence.replace(/^please | please$/g, ""));
  }
  each((text) => {
    const two = TWO_PHRASES.exec(text);
    return [two && `${two[1]} ${two[3]} ${two[2]}`];
  });
  each((text) => {
    const last =
      STATEMENT.test(text) && !BOUND.test(text) && LAST_PHRASE.exec(text);
    return [last ? `${last[2]} ${last[1]}` : null];
  });
  each((text) => {
    const reason = /^(.+?) (because .+|when it's .+)$/.exec(text);
    return [reason && `${reason[2]} ${reason[1]}`];
  });
  each((text) => [
    text.replace(JUST, "$1 $2$3 for just $4"),
    text.replace(JUST, "$1 just $2$3 for $4"),
  ]);
  each((text) => [
    text.replace(/ (the details) down\b/, " down $1"),
    text.replace(/\blast saw it\b/, "saw it last"),
    text.replace(/^(could i|i'll) (.+) now$/, "$1 now $2"),
    text.replace(/^(.+) instead$/, "instead $1"),
    text.replace(MODAL, "$1 instead ").endsWith(" instead") && MODAL.test(text)
      ? text.replace(MODAL, "$1 instead ").replace(/ instead$/, "")
      : null,
    text.replace(/^(actually|sorry) (.+)$/, "$2 $1"),
  ]);
  if (polite) {
    const asked = [...found];
    found.clear();
    for (const text of asked) {
      found.add(`${text} please`);
      const instead = / instead$/.test(text);
      if (instead) found.add(text.replace(/ instead$/, " please instead"));
      if (MODAL.test(text)) {
        found.add(`please ${text}`);
        found.add(text.replace(MODAL, "$1 please "));
      }
      if (IMPERATIVE.test(text)) found.add(`please ${text}`);
    }
  }
  return [...found];
}

const THANKS = /^(.+?),? (thank you|thanks)[.!]?$/i;
function parts(line: string): string[] {
  return line
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .flatMap((sentence) => {
      const thanks = THANKS.exec(sentence);
      return thanks ? [thanks[1], thanks[2]] : [sentence];
    })
    .map(plainWords);
}

/** Every accepted order of the reply, the published one first. */
export function naturalOrders(line: string): string[] {
  const [first, second, ...rest] = parts(line);
  const one = moved(first);
  if (second === undefined) return one;
  const two = [second, ...rest].reduce<string[]>(
    (all, part) =>
      all.flatMap((text) => moved(part).map((x) => `${text} ${x}`)),
    [""],
  );
  const joined = one.flatMap((a) => two.map((b) => a + b));
  // Two short sentences can usually be said in either order.
  return [
    ...new Set([
      plainWords(line),
      ...joined,
      ...(rest.length
        ? []
        : one.flatMap((a) => two.map((b) => `${b.trim()} ${a}`))),
    ]),
  ];
}

/** The same words with the two things compared swapped, or null. */
function reversed(line: string): string | null {
  const meant = /^(sorry i (?:said|meant)|sorry i'd like) (.+) not (.+)$/.exec(
    plainWords(line),
  );
  if (meant) return `${meant[1]} ${meant[3]} not ${meant[2]}`;
  const match = COMPARES.exec(plainWords(line));
  if (!match) return null;
  return match[1]
    ? `${match[3]} ${match[2]} ${match[1]}`
    : `${match[4]} ${match[7]} ${match[6]} ${match[5]}`;
}

export interface OrderCheck {
  /** `other` is right too, only not the wording of the recording. */
  verdict: "same" | "other" | "reversed" | "wrong";
  /** How many words from the start fit some accepted order. */
  fits: number;
}

export function checkOrder(line: string, built: string): OrderCheck {
  const given = plainWords(built);
  const orders = naturalOrders(line);
  const total = given.split(" ").length;
  if (given === plainWords(line)) return { verdict: "same", fits: total };
  if (orders.includes(given)) return { verdict: "other", fits: total };
  if (given === reversed(line)) return { verdict: "reversed", fits: 0 };
  const start = given.split(" ");
  const fits = Math.max(
    ...orders.map((order) => {
      const at = order.split(" ").findIndex((word, i) => word !== start[i]);
      return at < 0 ? total : at;
    }),
  );
  return { verdict: "wrong", fits };
}
