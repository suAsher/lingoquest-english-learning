import { useEffect, useRef, useState } from "react";
import { reduceDefense } from "../defense/engine";
import type { DefenseAction } from "../defense/types";
import type { Progress } from "../learning/types";
import { recordDefenseTransition } from "../adventure/bridge";

interface DefenseActionsProps {
  progress: Progress;
  update: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
  suspended?: boolean;
  saveError?: boolean;
}

/** The saved foreground simulation is the clock; no offline/background catch-up. */
export function useDefenseActions(props: DefenseActionsProps) {
  const [open, setOpen] = useState(false);
  const [paused, pause] = useState(true);
  const [hidden, setHidden] = useState(document.hidden);
  const current = useRef(props);
  current.current = props;
  const ticking = useRef(false);
  const acting = useRef(false);
  const blocked = useRef(true);
  const stopAudio = () => window.speechSynthesis?.cancel();
  const report = (error?: unknown) => {
    blocked.current = true;
    pause(true);
    current.current.notify(
      error instanceof Error
        ? error.message
        : "这一步还没有保存，战斗已暂停。请重试保存后继续。",
    );
  };
  useEffect(() => {
    const visibility = () => {
      setHidden(document.hidden);
      if (document.hidden) {
        blocked.current = true;
        pause(true);
        stopAudio();
      }
    };
    const blur = () => {
      blocked.current = true;
      pause(true);
      stopAudio();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", blur);
      stopAudio();
    };
  }, []);
  const effectivePaused =
    paused || hidden || Boolean(props.suspended || props.saveError);
  const run = props.progress.defense.run;
  useEffect(() => {
    if (!open || effectivePaused || run?.phase !== "battle") return;
    const runId = run.id;
    const timer = setInterval(() => {
      if (
        blocked.current ||
        ticking.current ||
        acting.current ||
        document.hidden ||
        !document.hasFocus()
      )
        return;
      ticking.current = true;
      void current.current
        .update((latest) => {
          if (
            blocked.current ||
            document.hidden ||
            !document.hasFocus() ||
            latest.defense.run?.id !== runId ||
            latest.defense.run.phase !== "battle"
          )
            return latest;
          const defense = reduceDefense(latest.defense, {
            type: "tick",
            runId,
          });
          return recordDefenseTransition(latest, latest.defense, defense);
        })
        .then((saved) => {
          if (!saved) report();
        })
        .catch(report)
        .finally(() => {
          ticking.current = false;
        });
    }, 500);
    return () => clearInterval(timer);
  }, [open, effectivePaused, run?.id, run?.phase]);

  const action = async (next: DefenseAction): Promise<boolean> => {
    if (acting.current) return false;
    acting.current = true;
    try {
      const saved = await current.current.update((latest) => {
        const defense = reduceDefense(latest.defense, next);
        return recordDefenseTransition(latest, latest.defense, defense);
      });
      if (!saved) report();
      else if (next.type === "wave") {
        blocked.current = false;
        pause(false);
      }
      return saved;
    } catch (error) {
      report(error);
      return false;
    } finally {
      acting.current = false;
    }
  };
  return {
    open,
    paused: effectivePaused,
    action,
    setPaused: (value: boolean) => {
      blocked.current = value;
      if (value) stopAudio();
      pause(value);
    },
    show: () => {
      stopAudio();
      blocked.current = true;
      pause(true);
      setOpen(true);
    },
    close: () => {
      stopAudio();
      blocked.current = true;
      pause(true);
      setOpen(false);
    },
  };
}
