import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiCall } from "../account/api";
import {
  createCloudScriptRepository,
  createLocalScriptRepository,
} from "./repository";
import {
  countWords,
  carryStudy,
  emptyStudy,
  normalizeScriptInput,
  splitScript,
} from "./model";
import type { ScriptDocument, ScriptInput } from "./types";
import {
  clearStudioDraft,
  createDraftKey,
  readStudioDrafts,
  writeStudioDraft,
  type StudioDraft,
} from "./studio-drafts";
interface Work {
  requestId: string;
  base: ScriptDocument | null;
  input: ScriptInput;
  key: string;
}
const message = (e: unknown) =>
  e instanceof Error ? e.message : "讲稿暂时未能保存，请重试或导出草稿。";
const inputOf = (item: ScriptDocument): ScriptInput => ({
  title: item.title,
  text: item.text,
  study: item.study,
});
export function useScriptStudio(profileId: string, api?: ApiCall) {
  const repository = useMemo(() => {
    try {
      if (profileId.startsWith("account-")) {
        if (!api)
          throw new Error("账号尚未验证，无法读取私人讲稿。请重新登录。");
        return { repo: createCloudScriptRepository(api), error: "" };
      }
      return { repo: createLocalScriptRepository(profileId), error: "" };
    } catch (e) {
      return { repo: null, error: message(e) };
    }
  }, [profileId, api]);
  const [items, setItems] = useState<ScriptDocument[]>([]),
    [selected, setSelected] = useState<ScriptDocument | null>(null),
    [work, setWork] = useState<Work | null>(null);
  const [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(repository.error),
    [draftError, setDraftError] = useState(""),
    [drafts, setDrafts] = useState<StudioDraft[]>([]);
  const alive = useRef(true),
    workRef = useRef(work),
    busyRef = useRef(false),
    durable = useRef(true);
  workRef.current = work;
  const refreshDrafts = useCallback(() => {
    try {
      setDrafts(readStudioDrafts(profileId));
    } catch (e) {
      setDraftError(message(e));
    }
  }, [profileId]);
  const load = useCallback(async () => {
    if (!repository.repo) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await repository.repo.list();
      if (alive.current) {
        setItems(next);
        setError("");
      }
    } catch (e) {
      if (alive.current) setError(message(e));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [repository]);
  useEffect(() => {
    alive.current = true;
    void load();
    refreshDrafts();
    return () => {
      alive.current = false;
    };
  }, [load, refreshDrafts]);
  useEffect(() => {
    const leave = (event: Event) => {
      if (workRef.current && !durable.current) {
        event.preventDefault();
        setDraftError(
          "草稿尚未安全保存，已暂停离开。请先重试保存或导出，并确认已保留副本。",
        );
      }
    };
    const update = (event: Event) => {
      const pending = workRef.current !== null || busyRef.current;
      (event as CustomEvent).detail?.waitUntil?.(Promise.resolve(!pending));
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (workRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("lingoquest:prepare-update", update);
    window.addEventListener("lingoquest:before-leave-scripts", leave);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("lingoquest:prepare-update", update);
      window.removeEventListener("lingoquest:before-leave-scripts", leave);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  const stage = (
    input: ScriptInput,
    base = work?.base ?? selected,
    key = work?.key,
    requestId = work?.requestId ?? crypto.randomUUID(),
  ) => {
    const nextKey = key ?? createDraftKey(profileId);
    const next = { base, input, key: nextKey, requestId };
    try {
      writeStudioDraft(nextKey, base, input, requestId);
      durable.current = true;
      setDraftError("");
    } catch {
      durable.current = false;
      setDraftError(
        "本机空间不足或存储不可用，草稿尚未安全保存。请立即导出草稿，离开可能丢失输入。",
      );
    }
    workRef.current = next;
    setWork(next);
    return next;
  };
  const save = async (input = work?.input, asNew = false) => {
    if (!repository.repo || !input || busyRef.current) return false;
    let valid: ScriptInput;
    try {
      if (countWords(input.text) > 1500)
        throw new Error(
          "讲稿最多 1500 词，请分成两篇后再保存；原文仍保留在编辑区。",
        );
      if (splitScript(input.text).length > 200)
        throw new Error("讲稿最多 200 句，请分成两篇后再保存。");
      valid = normalizeScriptInput(input);
    } catch (e) {
      setError(message(e));
      return false;
    }
    const current = stage(
      valid,
      asNew ? null : (work?.base ?? selected),
      asNew ? createDraftKey(profileId) : work?.key,
      asNew ? crypto.randomUUID() : work?.requestId,
    );
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result =
        current.base && !asNew
          ? await repository.repo.update(
              current.base.id,
              current.base.revision,
              valid,
            )
          : await repository.repo.create(valid, current.requestId);
      try {
        clearStudioDraft(current.key);
      } catch {
        /* Saved document is authoritative; old recovery copy is harmless. */
      }
      if (alive.current) {
        setItems((previous) => [
          result,
          ...previous.filter((item) => item.id !== result.id),
        ]);
        setSelected(result);
        workRef.current = null;
        setWork(null);
        setEditing(false);
        setDraftError("");
        refreshDrafts();
      }
      return true;
    } catch (e) {
      if (alive.current) setError(message(e));
      return false;
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const mayLeave = () =>
    !busyRef.current &&
    window.dispatchEvent(
      new Event("lingoquest:before-leave-scripts", { cancelable: true }),
    );
  const open = (item: ScriptDocument) => {
    if (!mayLeave()) return;
    setSelected(item);
    setWork(null);
    workRef.current = null;
    setEditing(false);
    setError("");
    refreshDrafts();
  };
  const newScript = () => {
    if (!mayLeave()) return;
    setSelected(null);
    setWork(null);
    setEditing(true);
    setError("");
    const input = { title: "", text: "", study: emptyStudy() };
    stage(input, null, createDraftKey(profileId), crypto.randomUUID());
  };
  const edit = () => {
    if (!mayLeave()) return;
    if (selected) {
      stage(inputOf(selected), selected);
      setEditing(true);
      setError("");
    }
  };
  const change = (field: "title" | "text", value: string) => {
    if (!work || busyRef.current) return;
    stage({
      ...work.input,
      [field]: value,
      study:
        field === "text" && value !== work.input.text
          ? selected
            ? carryStudy(selected, value)
            : emptyStudy()
          : work.input.study,
    });
  };
  const recover = (draft: StudioDraft) => {
    if (!mayLeave()) return;
    setSelected(draft.base);
    setEditing(true);
    setError("");
    // Each window owns its own recovery key, so edits cannot replace another window's draft.
    stage(draft.input, draft.base, createDraftKey(profileId), draft.requestId);
    try {
      const previous = readStudioDrafts(profileId).find(
        (item) => item.key === draft.key,
      );
      if (durable.current && previous?.savedAt === draft.savedAt)
        clearStudioDraft(draft.key);
    } catch {
      /* The original remains available if cleanup cannot be completed. */
    }
  };
  const remove = async () => {
    if (!selected || !repository.repo || !mayLeave()) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await repository.repo.remove(selected.id, selected.revision);
      setItems((previous) =>
        previous.filter((item) => item.id !== selected.id),
      );
      setSelected(null);
      setWork(null);
      workRef.current = null;
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const back = () => {
    if (!mayLeave()) return;
    setSelected(null);
    setWork(null);
    workRef.current = null;
    setEditing(false);
    setError("");
    refreshDrafts();
    void load();
  };
  const discardDraft = (key: string) => {
    try {
      clearStudioDraft(key);
      refreshDrafts();
    } catch (e) {
      setDraftError(message(e));
    }
  };
  const importInput = (value: unknown) => {
    if (!mayLeave()) return;
    try {
      const input = normalizeScriptInput(value);
      setSelected(null);
      setEditing(true);
      stage(input, null, createDraftKey(profileId), crypto.randomUUID());
      setError("");
    } catch (e) {
      setError(message(e));
    }
  };
  return {
    acknowledgeCopy: () => {
      durable.current = true;
      setDraftError("");
    },
    items,
    selected,
    work,
    editing,
    busy,
    loading,
    error,
    draftError,
    drafts,
    available: Boolean(repository.repo),
    cloud: profileId.startsWith("account-"),
    input: work?.input ?? (selected ? inputOf(selected) : null),
    load,
    open,
    newScript,
    edit,
    change,
    recover,
    remove,
    back,
    discardDraft,
    importInput,
    save,
    setError,
  };
}
