/**
 * Words that are said in two ways, or whose form is no entry of the word list, with the sound
 * they have in one sentence: "close to the office" ends in an "s", "we close at six" in a "z".
 */
import { normalizeWord, tokenize } from "../reader/text";

export interface Sound {
  ipa: string;
  /** What kind of word it is here. */
  pos: string;
}
interface Rule extends Sound {
  say: string;
  on: string;
}
const rules: Rule[] = [
  ...["very close", "close to", "so close", "too close"].map((say) => ({
    say,
    on: "close",
    ipa: "kloʊs",
    pos: "形容词",
  })),
  { say: "closer", on: "closer", ipa: "ˈkloʊsər", pos: "形容词" },
  { say: "went live", on: "live", ipa: "laɪv", pos: "副词" },
  { say: "go live", on: "live", ipa: "laɪv", pos: "副词" },
  ...[
    "read the date wrong",
    "i read that the average",
    "i read your",
    "i've read",
    "just read",
    "i read the page",
    "read them in",
    "i read one",
  ].map((say) => ({ say, on: "read", ipa: "rɛd", pos: "动词 read 的过去式" })),
  { say: "dries the leaves", on: "leaves", ipa: "livz", pos: "名词" },
  { say: "no long excuse", on: "excuse", ipa: "ɪkˈskjus", pos: "名词" },
  { say: "long excuses", on: "excuses", ipa: "ɪkˈskjusɪz", pos: "名词" },
  { say: "making excuses", on: "excuses", ipa: "ɪkˈskjusɪz", pos: "名词" },
  { say: "used to", on: "used", ipa: "jus", pos: "固定搭配" },
  { say: "booking", on: "booking", ipa: "ˈbʊkɪŋ", pos: "" },
  { say: "bookings", on: "bookings", ipa: "ˈbʊkɪŋz", pos: "名词复数" },
  ...[
    "left it",
    "two left",
    "weeks left",
    "seconds left",
    "days left",
    "we left",
  ].map((say) => ({
    say,
    on: "left",
    ipa: "lɛft",
    pos: /weeks|seconds|days|two/.test(say)
      ? "leave 的过去分词"
      : "leave 的过去式",
  })),
  { say: "later", on: "later", ipa: "ˈleɪtər", pos: "副词" },
  { say: "a light mixture", on: "light", ipa: "laɪt", pos: "形容词" },
];
const wordsOf = (text: string) =>
  tokenize(text).map(({ text }) => normalizeWord(text));
const listed = rules.map((rule) => {
  const say = wordsOf(rule.say);
  return { ...rule, say, at: say.indexOf(normalizeWord(rule.on)) };
});

/** How the word at this place is said, where the word list cannot tell. */
export function soundAt(line: string, at: number): Sound | null {
  const words = wordsOf(line);
  const rule = listed.find(({ say, at: on }) =>
    say.every((word, i) => words[at - on + i] === word),
  );
  return rule ? { ipa: rule.ipa, pos: rule.pos } : null;
}
