/**
 * The same grammar in another sentence. Many answers can be right, so only a known one passes by
 * itself, a clear contradiction or a wrong verb form is named, and the rest is compared by the
 * learner. Nothing here is recorded: reading about a rule is not knowing it.
 */
import { certain, contradiction, straightened } from "../listen/answers";
import { answerKey } from "../study/answer-key";
import { grammarSlip, slipText } from "../study/grammar";
import { brokenRule, isKnown, smallDifference, turnedRound } from "./mistakes";
import type { PracticeItem } from "./schema";

export interface PracticeCheck {
  outcome: "right" | "fix" | "self";
  message: string;
}
export function checkPractice(item: PracticeItem, text: string): PracticeCheck {
  if (!/[a-z]/i.test(text))
    return { outcome: "fix", message: "用英语写出这句话，再核对。" };
  const known = [item.en, ...item.accepted];
  const own = answerKey(text);
  const fix = (message: string): PracticeCheck => ({ outcome: "fix", message });
  const right = (): PracticeCheck => ({
    outcome: "right",
    message:
      answerKey(item.en) === own
        ? "说对了。"
        : `说对了，这样说也可以。参考说法是：${item.en}`,
  });
  if (isKnown(text, known)) return right();
  // What the lesson is about comes first, with its reason.
  const rule = brokenRule(text, known, /[？?]$/.test(item.zh));
  if (rule) return fix(rule);
  const slip = grammarSlip(text);
  if (slip) return fix(slipText(slip));
  const difference = smallDifference(text, known);
  if (difference?.sure) return fix(difference.message);
  // The usual comparison overlooks small words. Here they were looked at above.
  if (known.some((line) => answerKey(line) === own)) return right();
  const tense = (line: string) =>
    /\b(?:do|does)(?:n't|n’t| not)?\b/i.test(line);
  if (
    known.some(
      (line) =>
        answerKey(straightened(line)) === answerKey(straightened(text)) &&
        tense(line) === tense(text),
    )
  )
    return { outcome: "right", message: "意思对了，换个说法也成立。" };
  if (turnedRound(text, known))
    return fix("肯定和否定跟参考相反，检查一下有没有说反。");
  // Another way to say it can look like a contradiction, so this is only a question to the learner.
  const against = known.map((line) => certain(contradiction(line, text)));
  return {
    outcome: "self",
    message: difference
      ? `${difference.message}不一定错，对照一下。`
      : against.every(Boolean)
        ? "意思和参考可能不一样。如果你是换了个说法，对照参考自己判断。"
        : "和参考说法不同，但这不代表错了。对照一下：谁、做什么、什么时候，都说到了吗？",
  };
}
