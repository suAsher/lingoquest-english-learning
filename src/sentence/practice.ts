/**
 * The same grammar in another sentence. Many answers can be right, so only a known one passes by
 * itself, a clear contradiction or a wrong verb form is named, and the rest is compared by the
 * learner. Nothing here is recorded: reading about a rule is not knowing it.
 */
import { certain, contradiction, straightened } from "../listen/answers";
import { answerKey } from "../study/answer-key";
import { grammarSlip, slipText } from "../study/grammar";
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
  if (known.some((line) => answerKey(line) === own))
    return {
      outcome: "right",
      message:
        answerKey(item.en) === own
          ? "说对了。"
          : `说对了，这样说也可以。参考说法是：${item.en}`,
    };
  if (
    known.some(
      (line) => answerKey(straightened(line)) === answerKey(straightened(text)),
    ) &&
    !grammarSlip(text)
  )
    return { outcome: "right", message: "意思对了，换个说法也成立。" };
  const against = known.map((line) => certain(contradiction(line, text)));
  if (against.every(Boolean))
    return { outcome: "fix", message: against[0]!.message };
  const slip = grammarSlip(text);
  if (slip) return { outcome: "fix", message: slipText(slip) };
  return {
    outcome: "self",
    message:
      "和参考说法不同，但这不代表错了。对照一下：谁、做什么、什么时候，都说到了吗？",
  };
}
