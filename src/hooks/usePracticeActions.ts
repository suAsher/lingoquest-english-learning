import { useRef, useState } from "react";
import type { Progress } from "../learning/types";
import type { PracticeAction, PracticeMode } from "../practice/types";
import { applyPracticeToProgress } from "../practice/bridge";

export function usePracticeActions({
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
  const action = async (event: PracticeAction): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      let accepted = event.type !== "start";
      const saved = await update((latest) => {
        const next = applyPracticeToProgress(latest, event);
        accepted = event.type !== "start" || next.practice?.active?.id !== latest.practice?.active?.id;
        return next;
      });
      if (saved && !accepted) notify("这项练习暂时无法开始，请选择可用的单元或到期复习。");
      return saved && accepted;
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "练习还没有保存，请重试。你的回应会留在当前页面。",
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
  const start = async (
    unitId?: string,
    mode: PracticeMode = "full",
    reviewKey?: string,
  ) => {
    if (progress.practice?.active && !progress.practice.active.complete) {
      if (unitId && progress.practice.active.unitId !== unitId)
        notify("先接着上次的练习，完成后可以选择其他单元。");
      resume();
      return;
    }
    if (await action({ type: "start", unitId, mode, reviewKey })) resume();
  };
  const close = () => {
    window.speechSynthesis?.cancel();
    setOpen(false);
  };
  return { open, action, start, resume, close };
}
