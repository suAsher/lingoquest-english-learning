import { useRef, useState } from "react";
import type { Progress } from "../learning/types";
import type { CoachAction, ExpressionId } from "../coach/types";
import { applyCoachToProgress } from "../coach/bridge";
import { stopConversationAudio } from "../conversation/audio";

export function useCoachActions({
  progress,
  update,
  notify,
}: {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const action = async (event: CoachAction): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      let accepted = event.type !== "start";
      const saved = await update((latest) => {
        const next = applyCoachToProgress(latest, event);
        accepted =
          event.type !== "start" ||
          next.coach?.active?.id !== latest.coach?.active?.id;
        return next;
      });
      if (saved && !accepted)
        notify("这项表达练习暂时无法开始，请先继续未完成的任务。");
      return saved && accepted;
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "这一步尚未保存，请重试。回应仍保留在这里。",
      );
      return false;
    } finally {
      busy.current = false;
    }
  };
  const resume = () => {
    stopConversationAudio();
    setOpen(true);
  };
  const close = () => {
    stopConversationAudio();
    setOpen(false);
  };
  const start = async (expressionId?: ExpressionId) => {
    const current = progress.coach?.active;
    if (current && !current.complete) {
      if (expressionId && expressionId !== current.expressionId)
        notify("先继续上次的表达练习，完成后可以选择其他表达。");
      resume();
      return;
    }
    if (await action({ type: "start", expressionId })) resume();
  };
  return {
    open,
    action,
    start,
    resume,
    close,
    minutes: (value: 2 | 10 | 20) => action({ type: "minutes", value }),
  };
}
