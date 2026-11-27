import { useRef, useState } from "react";
import { applyAdventureAction } from "../adventure/engine";
import type { AdventureAction, AdventureFeedback } from "../adventure/types";
import type { Progress } from "../learning/types";

export interface EncounterContext {
  runId: number;
  campWave: 3 | 5;
  stage: number;
}
interface Props {
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
}

/** Language evidence and camp resources commit together to the selected profile. */
export function useAdventureActions({ update, notify }: Props) {
  const [open, setOpen] = useState(false);
  const [context, setContext] = useState<EncounterContext | undefined>();
  const [reviewAttemptId, setReviewAttemptId] = useState<string | undefined>();
  const acting = useRef(false);
  const action = async (
    next: AdventureAction,
  ): Promise<AdventureFeedback | null> => {
    if (acting.current) return null;
    acting.current = true;
    try {
      const receipt: { value: AdventureFeedback | null } = { value: null };
      const saved = await update((latest) => {
        const result = applyAdventureAction(latest, next);
        receipt.value = {
          accepted: result.accepted,
          complete: result.complete,
          message: result.message,
        };
        return result.progress;
      });
      if (!saved) notify("这一步还没有保存，原来的对话进度保留着，请重试。");
      return saved ? receipt.value : null;
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "对话暂时未能保存，请重试。",
      );
      return null;
    } finally {
      acting.current = false;
    }
  };
  return {
    open,
    context,
    action,
    reviewAttemptId,
    show: (next?: EncounterContext) => {
      window.speechSynthesis?.cancel();
      setReviewAttemptId(undefined);
      setContext(next);
      setOpen(true);
    },
    resume: async (attemptId: string) => {
      const receipt = await action({ type: "resume", attemptId });
      if (!receipt?.accepted) {
        if (receipt) notify(receipt.message);
        return false;
      }
      window.speechSynthesis?.cancel();
      setContext(undefined);
      setReviewAttemptId(attemptId);
      setOpen(true);
      return true;
    },
    close: () => {
      window.speechSynthesis?.cancel();
      setOpen(false);
      setContext(undefined);
      setReviewAttemptId(undefined);
    },
    dismissGuide: async (value: boolean) =>
      Boolean((await action({ type: "dismiss-guide", value }))?.accepted),
  };
}
