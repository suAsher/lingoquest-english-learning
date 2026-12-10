import { stopConversationAudio } from "./audio";
import { useEffect, useRef, useState } from "react";
import type { ConversationAction } from "./types";

export function useConversationSessionUi({
  onAction,
  onExit,
  notify,
  suspended,
}: {
  onAction: (action: ConversationAction) => Promise<boolean>;
  onExit: () => void;
  notify: (message: string) => void;
  suspended: boolean;
}) {
  const dialog = useRef<HTMLElement>(null);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState(false);
  const [paused, setPaused] = useState(false);
  const queue = useRef(Promise.resolve(true));
  const alive = useRef(true);
  const preparing = useRef(false);
  const failedWork = useRef<(() => Promise<boolean>) | null>(null);
  const latest = useRef({
    onAction,
    onExit,
    notify,
    suspended,
    pending,
    error,
  });
  latest.current = { onAction, onExit, notify, suspended, pending, error };

  const run = (work: () => Promise<boolean>) => {
    if (latest.current.suspended || preparing.current)
      return Promise.resolve(false);
    setPending((value) => value + 1);
    const result = queue.current.then(async () => {
      try {
        const saved = await work();
        failedWork.current = saved ? null : work;
        if (alive.current) setError(!saved);
        return saved;
      } catch {
        failedWork.current = work;
        if (alive.current) {
          setError(true);
          latest.current.notify("这一步尚未保存，请重试。");
        }
        return false;
      } finally {
        if (alive.current) setPending((value) => Math.max(0, value - 1));
      }
    });
    queue.current = result;
    return result;
  };
  const send = (action: ConversationAction) =>
    run(() => latest.current.onAction(action));
  /** Resolves true once the session closed (its last answer saved). */
  const exit = async (): Promise<boolean> => {
    if (latest.current.suspended) return false;
    const saved = await queue.current;
    if (!saved) return false;
    stopConversationAudio();
    latest.current.onExit();
    return true;
  };
  const exitRef = useRef(exit);
  exitRef.current = exit;

  useEffect(() => {
    alive.current = true;
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const stop = () => {
      stopConversationAudio();
      setPaused(true);
    };
    const visibility = () => {
      if (document.hidden) stop();
    };
    const prepare = (event: Event) => {
      preparing.current = true;
      stop();
      const detail = (
        event as CustomEvent<{
          waitUntil?: (promise: Promise<boolean>) => void;
        }>
      ).detail;
      if (typeof detail?.waitUntil === "function")
        detail.waitUntil(queue.current);
    };
    const key = (event: KeyboardEvent) => {
      if (latest.current.suspended) return;
      if (event.key === "Escape") {
        event.preventDefault();
        void exitRef.current();
      }
      if (event.key !== "Tab") return;
      const focusable = [
        ...(dialog.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),textarea:not(:disabled),input:not(:disabled),summary,a[href],audio[controls]",
        ) ?? []),
      ].filter((node) => !node.closest("[hidden],[inert]"));
      const first = focusable[0],
        last = focusable.at(-1);
      const atDialog =
        document.activeElement === dialog.current ||
        !dialog.current?.contains(document.activeElement);
      if (event.shiftKey && (atDialog || document.activeElement === first)) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (atDialog || document.activeElement === last)
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", stop);
    window.addEventListener("lingoquest:prepare-update", prepare);
    return () => {
      alive.current = false;
      stopConversationAudio();
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("lingoquest:prepare-update", prepare);
      opener?.focus();
    };
  }, []);
  useEffect(() => {
    if (suspended) {
      stopConversationAudio();
      setPaused(true);
    }
  }, [suspended]);
  return {
    dialog,
    send,
    run,
    exit,
    pending: pending > 0,
    error,
    paused,
    resume: () => {
      preparing.current = false;
      setPaused(false);
    },
    retry: () => {
      if (latest.current.suspended) return Promise.resolve(false);
      if (!failedWork.current) return Promise.resolve(true);
      preparing.current = false;
      setPaused(false);
      return run(failedWork.current);
    },
  };
}
