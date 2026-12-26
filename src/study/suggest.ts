/** Today shows one suggestion at most: a repeated mistake, then the month, then the week. */
import type { Progress } from "../learning/types";
import { offerChallenge } from "./challenge";
import { focusSuggestion, type FocusSuggestion } from "./focus";
import { offerMonth } from "./month";

export type Suggestion = { small: string; title: string; action: string } & (
  | { kind: "focus"; focus: FocusSuggestion }
  | { kind: "month" }
  | { kind: "challenge" }
);
export function suggestion(
  progress: Progress,
  today: string,
  turn = 0,
): Suggestion | null {
  const focus = focusSuggestion(progress, today, turn);
  if (focus)
    return {
      kind: "focus",
      focus,
      small: "为你挑的一题",
      title: focus.text,
      action: "去练这一题",
    };
  if (offerMonth(progress, today))
    return {
      kind: "month",
      small: "月度挑战 · 可以分几次做",
      title: "一个月了，用新的听力、阅读和表达各试一次",
      action: "去看看",
    };
  const task = offerChallenge(progress, today);
  return task
    ? {
        kind: "challenge",
        small: "每周一题 · 约 1 分钟",
        title: `换个情境：邀请 ${task.to} 参加会议`,
        action: "去试试",
      }
    : null;
}
