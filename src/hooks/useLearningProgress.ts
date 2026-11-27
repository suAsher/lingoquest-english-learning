import { useEffect, useRef, useState } from "react";
import {
  getProfileLockName,
  getProfileStorageKey,
  isProfileProgressEvent,
  loadProgressWithStatus,
  saveProgress,
  serializeProgress,
  SaveConflictError,
  getLegacyProfileStorageKeys,
} from "../learning/storage";
import type { Progress } from "../learning/types";

export type ProgressChange = Progress | ((latest: Progress) => Progress);
const CONFLICT =
  "另一个窗口更新了记录，当前还有未保存的学习进度。请先导出备份，再处理存档冲突。";

/** Every callback and lock belongs to this mounted learner, never the last selected ID. */
export function useLearningProgress(profileId: string) {
  const [initial] = useState(() => loadProgressWithStatus(profileId));
  const [progress, setProgress] = useState(initial.progress);
  const current = useRef(initial.progress);
  const persisted = useRef(initial.progress);
  const dirty = useRef(false);
  const mounted = useRef(true);
  const [notice, setNotice] = useState<string | null>(initial.error);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    const synchronize = (event: StorageEvent) => {
      if (event.key !== null && !isProfileProgressEvent(event.key, profileId))
        return;
      if (event.key !== null) {
        try {
          const keys = [
            getProfileStorageKey(profileId),
            ...getLegacyProfileStorageKeys(profileId),
          ];
          const priority = keys.indexOf(event.key);
          if (
            priority > 0 &&
            keys
              .slice(0, priority)
              .some((key) => localStorage.getItem(key) !== null)
          )
            return;
        } catch {
          setNotice("无法读取本地学习记录，请检查存储权限。");
          return;
        }
      }
      if (dirty.current) {
        setSaveError(CONFLICT);
        return;
      }
      const loaded = loadProgressWithStatus(profileId);
      if (loaded.error) {
        setNotice(loaded.error);
        return;
      }
      persisted.current = loaded.progress;
      current.current = loaded.progress;
      setProgress(loaded.progress);
    };
    const recover = (event: Event) => {
      const detail = (
        event as CustomEvent<{ profileId: string; progress: Progress }>
      ).detail;
      if (detail?.profileId !== profileId) return;
      persisted.current = detail.progress;
      // A newer in-memory edit remains dirty, with the recovered disk as its CAS base.
      if (
        dirty.current &&
        serializeProgress(current.current) !==
          serializeProgress(detail.progress)
      )
        return;
      current.current = detail.progress;
      dirty.current = false;
      setProgress(detail.progress);
      setSaveError(null);
    };
    window.addEventListener("storage", synchronize);
    window.addEventListener("lingoquest:progress-recovered", recover);
    return () => {
      mounted.current = false;
      window.removeEventListener("storage", synchronize);
      window.removeEventListener("lingoquest:progress-recovered", recover);
    };
  }, [profileId]);

  const update = async (
    change: ProgressChange,
    options: { requirePersistence?: boolean } = {},
  ): Promise<boolean> => {
    const expected = typeof change === "function" ? null : persisted.current;
    const commit = () => {
      if (!mounted.current) return false;
      const next =
        typeof change === "function" ? change(current.current) : change;
      try {
        saveProgress(next, expected ?? persisted.current, profileId);
        persisted.current = next;
        current.current = next;
        dirty.current = false;
        setProgress(next);
        setSaveError(null);
        window.dispatchEvent(
          new CustomEvent("lingoquest:progress-saved", {
            detail: { profileId, progress: next },
          }),
        );
        return true;
      } catch (error) {
        if (error instanceof SaveConflictError) {
          if (dirty.current) setSaveError(CONFLICT);
          else {
            const latest = loadProgressWithStatus(profileId);
            if (latest.error) setSaveError(latest.error);
            else {
              persisted.current = latest.progress;
              current.current = latest.progress;
              setProgress(latest.progress);
            }
            setNotice(error.message);
          }
          return false;
        }
        if (options.requirePersistence) {
          setSaveError(
            error instanceof Error
              ? error.message
              : "备份暂时无法保存，请重试。",
          );
          return false;
        }
        dirty.current = true;
        window.dispatchEvent(
          new CustomEvent("lingoquest:progress-unsaved", {
            detail: { profileId, progress: next },
          }),
        );
        current.current = next;
        setProgress(next);
        setSaveError(
          error instanceof Error
            ? error.message
            : "学习记录保存失败，请导出备份。",
        );
        return true;
      }
    };
    if (navigator.locks?.request)
      return navigator.locks.request(getProfileLockName(profileId), commit);
    return commit();
  };
  return {
    progress,
    update,
    notice,
    setNotice,
    saveError,
    canSwitch: () => !dirty.current,
    retrySave: () => update((latest) => latest),
  };
}
