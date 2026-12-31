/**
 * Slips with verb forms that have one right answer: "I've never drove", "I should have took",
 * "Did you went". Only common irregular verbs and only where no other reading is possible.
 */
import { expandedSentence } from "./answer-key";

/** base, past, participle. Verbs whose forms are words of their own are left out. */
const VERBS =
  "be was been,become became become,begin began begun,bite bit bitten,blow blew blown,break broke broken,choose chose chosen,come came come,do did done,draw drew drawn,drink drank drunk,drive drove driven,eat ate eaten,fall fell fallen,fly flew flown,forget forgot forgotten,freeze froze frozen,give gave given,go went gone,grow grew grown,hide hid hidden,know knew known,ride rode ridden,ring rang rung,run ran run,see saw seen,shake shook shaken,sing sang sung,speak spoke spoken,steal stole stolen,swim swam swum,take took taken,tear tore torn,throw threw thrown,wake woke woken,wear wore worn,write wrote written,buy bought bought,bring brought brought,think thought thought,teach taught taught,catch caught caught,send sent sent,tell told told,sell sold sold,keep kept kept,sleep slept slept,meet met met,pay paid paid,say said said,make made made,lose lost lost"
    .split(",")
    .map((verb) => verb.split(" ") as [string, string, string]);
const BETWEEN =
  "(?:(?:not|never|ever|already|just|always|also|only|really|even|still|often) )*";
const PERFECT = new RegExp(
  `\\b(?:have|has|had) (?:(?:i|you|we|they|he|she|it) )?${BETWEEN}(\\w+)\\b`,
  "g",
);
const MODAL = new RegExp(
  `\\b(?:can|could|will|would|should|may|might|must|did|does|do) (?:(?:i|you|we|they|he|she|it) )?${BETWEEN}(\\w+)\\b`,
  "g",
);

export interface Slip {
  wrong: string;
  right: string;
  why: string;
}
export function grammarSlip(answer: string): Slip | null {
  const text = expandedSentence(answer);
  for (const [whole, word] of text.matchAll(PERFECT)) {
    const verb = VERBS.find(
      ([base, past, done]) =>
        word !== done && (word === past || (word === base && base !== "do")),
    );
    // "I have work" and "had a drink" name a thing.
    if (
      verb &&
      !(word === verb[0] && !/ (?:never|ever|already|just|not) /.test(whole))
    )
      return {
        wrong: word,
        right: verb[2],
        why: `${whole.split(" ")[0]} 后面用过去分词`,
      };
  }
  for (const [whole, word] of text.matchAll(MODAL)) {
    // "If you'd told me": that "'d" is "had".
    if (whole.startsWith("would") && /['’]d\b/.test(answer)) continue;
    const verb = VERBS.find(
      ([base, past, done]) =>
        word !== base && (word === past || word === done) && word !== "been",
    );
    if (verb)
      return {
        wrong: word,
        right: verb[0],
        why: `${whole.split(" ")[0]} 后面用动词原形`,
      };
  }
  return null;
}
export const slipText = ({ wrong, right, why }: Slip) =>
  `语法要改一处：${wrong} 应该是 ${right}，${why}。`;
