import { useRef, useState } from "react";
import type { Progress } from "../learning/types";
import type { ScenarioId } from "../conversation/content-types";
import type {
  ConversationAction,
  ConversationKind,
} from "../conversation/types";
import { applyConversationToProgress } from "../conversation/bridge";

export function useConversationActions({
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
  const action = async (event: ConversationAction): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      let accepted = event.type !== "start";
      const saved = await update((latest) => {
        const next = applyConversationToProgress(latest, event);
        accepted =
          event.type !== "start" ||
          next.conversation?.active?.id !== latest.conversation?.active?.id;
        return next;
      });
      if (saved && !accepted)
        notify("这次对话暂时无法开始，请先查看七天对照的安排。");
      return saved && accepted;
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "对话还未保存，请重试。回应仍保留在这里。",
      );
      return false;
    } finally {
      busy.current = false;
    }
  };
  const resume = () => {
    window.speechSynthesis?.cancel();
    setOpen(true);
  };
  const close = () => {
    window.speechSynthesis?.cancel();
    setOpen(false);
  };
  const start = async (
    scenarioId: ScenarioId,
    kind: ConversationKind = "practice",
  ) => {
    const current = progress.conversation?.active;
    if (current && !current.complete) {
      if (current.scenarioId !== scenarioId || current.kind !== kind)
        notify("先继续上次的对话，完成后可以开始新的场景。");
      resume();
      return;
    }
    if (await action({ type: "start", scenarioId, kind })) resume();
  };
  return { open, action, start, resume, close };
}
