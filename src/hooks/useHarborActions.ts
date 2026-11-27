import { useRef, useState } from "react";
import type { Progress } from "../learning/types";
import type { HarborAction } from "../harbor/types";
import { applyHarborAction, createHarborState } from "../harbor/engine";

export function useHarborActions({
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
  const action = async (event: HarborAction): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      return await update((latest) => {
        const before = latest.harbor ?? createHarborState();
        const harbor = applyHarborAction(before, event);
        return harbor === before ? latest : { ...latest, harbor };
      });
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "章节暂时未能保存，请重试。",
      );
      return false;
    } finally {
      busy.current = false;
    }
  };
  const show = async () => {
    if (!progress.harbor?.run && !(await action({ type: "start" }))) return;
    window.speechSynthesis?.cancel();
    setOpen(true);
  };
  const close = () => {
    window.speechSynthesis?.cancel();
    setOpen(false);
  };
  return { open, action, show, close };
}
