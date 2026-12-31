/**
 * A sentence of one's own with a saved word or phrase. Whether it is there and whether a common
 * verb form is wrong can be told; whether it says what was meant cannot, and that is said.
 */
import { phraseTokens } from "../listen/phrases";
import { answerKey } from "./answer-key";
import { grammarSlip, slipText } from "./grammar";

export interface UseCheck {
  /** The word is in it and nothing is clearly wrong. */
  ok: boolean;
  message: string;
}
export function checkUse(
  term: string,
  text: string,
  /** The sentence it was met in. */
  original: string,
): UseCheck {
  const words = text.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) ?? [];
  if (!phraseTokens(text, [{ term, zh: "" }]).size)
    return { ok: false, message: `句子里还没有用到 ${term}。` };
  if (words.length < (term.match(/\S+/g) ?? []).length + 2)
    return { ok: false, message: "还太短，写成一句完整的话再核对。" };
  if (original && answerKey(original) === answerKey(text))
    return { ok: false, message: "这就是原句。换个人或换件事，再写一句。" };
  const slip = grammarSlip(text);
  if (slip) return { ok: false, message: slipText(slip) };
  return {
    ok: true,
    message: `用上了 ${term}。这里只核对有没有用到和常见的动词形式，意思对不对，和原句比一比。`,
  };
}
