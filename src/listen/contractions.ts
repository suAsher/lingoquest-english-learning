/**
 * Short forms as they are said: "I'd" is not "I". The card shows the whole form, what it stands
 * for in this sentence and what that means.
 */
const NOT: Record<string, [string, string]> = {
  "don't": ["do not", "不；别"],
  "doesn't": ["does not", "不（他、她、它）"],
  "didn't": ["did not", "没有（过去）"],
  "isn't": ["is not", "不是；没有在"],
  "aren't": ["are not", "不是；没有在"],
  "wasn't": ["was not", "（过去）不是；没有"],
  "weren't": ["were not", "（过去）不是；没有"],
  "can't": ["can not", "不能；不会"],
  "couldn't": ["could not", "（过去）不能；没法"],
  "won't": ["will not", "不会；不愿意"],
  "wouldn't": ["would not", "不会；不愿意"],
  "shouldn't": ["should not", "不应该"],
  "mustn't": ["must not", "不可以；禁止"],
  "needn't": ["need not", "不必"],
  "haven't": ["have not", "还没有"],
  "hasn't": ["has not", "还没有（他、她、它）"],
  "hadn't": ["had not", "（那时）还没有"],
};
const WHO: Record<string, string> = {
  i: "我",
  you: "你；你们",
  we: "我们",
  they: "他们；它们",
  he: "他",
  she: "她",
  it: "它",
  that: "那",
  this: "这",
  there: "那里（有）",
  here: "这里",
  what: "什么",
  who: "谁",
  where: "哪里",
  when: "什么时候",
  how: "怎么；多么",
};
/** After "'d" and "'s" these show a finished action: "it's been", "I'd never seen". */
const PARTICIPLE =
  /^(?:been|got|gone|done|had|seen|made|taken|come|become|given|found|left|lost|started|finished|stopped|changed|\w{3,}ed)$/;
const BETWEEN = /^(?:not|never|already|just|always|only|really|also)$/;

/** After a noun and "'s": what shows "has", and what shows "is" rather than "of". */
export const NOUN_HAS =
  /^(?:been|got|gone|had|left|started|finished|arrived|become)$/;
export const NOUN_IS =
  /^(?:a|an|not|so|too|very|ready|fine|good|great|ok|okay|happy|sad|kind|busy|late|early|full|free|open|closed|here|there|in|on|at|for|from|inside|outside|(?!(?:meet|morn|even|build|wedd|paint|noth|someth|anyth|everyth)ing$)\w{3,}ing)$/;

export interface ShortForm {
  term: string;
  zh: string;
  /** The word it is built on, where that is in the word list. */
  base?: string;
}
/** `rest` are the words after it, in lower case. */
export function shortForm(word: string, rest: string[]): ShortForm | null {
  const term = word.replace(/[’‘]/g, "'");
  const low = term.toLowerCase();
  if (low === "o'clock") return { term: low, zh: "……点钟（放在整点后面）" };
  if (low === "let's") return { term, zh: "= let us，我们来……吧" };
  if (low === "ma'am") return { term: low, zh: "女士（礼貌的称呼）" };
  const not = NOT[low];
  if (not) return { term, zh: `= ${not[0]}，${not[1]}` };
  const [, who, end] = /^([a-z]+)'(m|re|ve|ll|d|s)$/.exec(low) ?? [];
  const zh = WHO[who];
  if (!zh) {
    // "Everyone's been" and "the team's happy", but never "Lin's desk".
    const [first = ""] = rest;
    if (end !== "s") return null;
    if (NOUN_HAS.test(first))
      return {
        term,
        zh: `= ${who} has，这里的 's 是 has，和 ${first} 一起表示“到现在已经……”`,
        base: who,
      };
    return NOUN_IS.test(first)
      ? {
          term,
          zh: `= ${who} is，这里的 's 是 is，表示“${/ing$/.test(first) ? "正在……" : "是；处于……"}”`,
          base: who,
        }
      : null;
  }
  const next = rest.find((item) => !BETWEEN.test(item)) ?? "";
  const full = (verb: string) => `= ${who === "i" ? "I" : who} ${verb}，${zh}`;
  if (end === "m" || end === "re")
    return { term, zh: `${full(end === "m" ? "am" : "are")}是；${zh}正在` };
  if (end === "ve") return { term, zh: `${full("have")}已经；${zh}有过` };
  if (end === "ll") return { term, zh: `${full("will")}会；${zh}将要` };
  if (end === "d")
    return next === "better"
      ? { term, zh: `${full("had")}（had better：最好……）` }
      : PARTICIPLE.test(next)
        ? { term, zh: `${full("had")}（那时）已经` }
        : /^(?:like|love|rather|prefer)$/.test(next)
          ? { term, zh: `${full("would")}想；${zh}愿意（比 want 客气）` }
          : { term, zh: `${full("would")}会；${zh}愿意` };
  return PARTICIPLE.test(next)
    ? { term, zh: `${full("has")}已经` }
    : { term, zh: `${full("is")}是；${zh}正在` };
}
