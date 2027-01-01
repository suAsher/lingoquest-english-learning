/**
 * A sentence of one's own with a saved word or phrase. Whether it is there and whether a common
 * verb form is wrong can be told; whether it says what was meant cannot, and that is said.
 */
import { phraseTokens } from "../listen/phrases";
import { answerKey, expandedSentence } from "./answer-key";
import { grammarSlip, isPlainVerb, slipText } from "./grammar";

/** What a short sentence can begin with. */
const STARTS =
  /^(?:i|you|we|they|he|she|it|this|that|there|everyone|someone|nobody|please|never|be)$/;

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
  const used = [...phraseTokens(text, [{ term, zh: "" }]).keys()];
  if (!used.length) return { ok: false, message: `句子里还没有用到 ${term}。` };
  // Counted as they are said in full: "I'll show her around" has somebody, "will" and the phrase.
  const said = expandedSentence(text).split(" ");
  const own = (term.match(/\S+/g) ?? []).length;
  const met = text.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) ?? [];
  const inflected =
    met[Math.min(...used)]?.toLowerCase() !==
    term.match(/[A-Za-z]+/)?.[0].toLowerCase();
  const whole =
    said.length >= own + 2 ||
    // "I showed her around." and "Tom laughed." are whole sentences.
    (said.length === own + 1 &&
      (inflected ||
        // "Take care of him." tells somebody what to do.
        (own > 1 && (STARTS.test(said[0]) || isPlainVerb(said[0])))));
  if (!whole)
    return {
      ok: false,
      message: "还不是一句完整的话。说清是谁做的，再核对。",
    };
  if (original && answerKey(original) === answerKey(text))
    return { ok: false, message: "这就是原句。换个人或换件事，再写一句。" };
  const slip = grammarSlip(text);
  if (slip) return { ok: false, message: slipText(slip) };
  return {
    ok: true,
    message: `用上了 ${term}。这里只核对有没有用到和常见的动词形式，意思对不对，和原句比一比。${said.length <= own + 2 ? "想多练一点，可以加上时间、地点或原因。" : ""}`,
  };
}
