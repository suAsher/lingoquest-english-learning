import { getProfileStorageKey } from "../learning/storage";
import { parseScriptDocument } from "./model";
import type { ScriptDocument, ScriptInput } from "./types";
export interface StudioDraft {
  requestId: string;
  key: string;
  savedAt: string;
  base: ScriptDocument | null;
  input: ScriptInput;
}
const prefix = (profile: string) => {
  getProfileStorageKey(profile);
  return `lingoquest.script-draft.v1:${profile}:`;
};
export function createDraftKey(profile: string) {
  return `${prefix(profile)}${crypto.randomUUID()}`;
}
function parseDraft(key: string, raw: string): StudioDraft {
  if (raw.length > 150000) throw new Error("讲稿草稿过大，请先导出保留。");
  const value = JSON.parse(raw);
  if (
    !value ||
    typeof value.input?.title !== "string" ||
    value.input.title.length > 100 ||
    typeof value.input.text !== "string" ||
    value.input.text.length > 10000 ||
    !Number.isFinite(Date.parse(value.savedAt))
  )
    throw new Error("讲稿草稿无法读取，原数据已保留。");
  const base = value.base === null ? null : parseScriptDocument(value.base);
  // Partial editing is allowed; complete input validation runs before every save.
  const study = value.input.study;
  if (
    !study ||
    !Array.isArray(study.sentenceChecks) ||
    !Array.isArray(study.focusSentences) ||
    !Array.isArray(study.attempts) ||
    study.attempts.length > 20
  )
    throw new Error("讲稿草稿无法读取，原数据已保留。");
  return {
    requestId:
      typeof value.requestId === "string" &&
      /^[0-9a-f-]{36}$/.test(value.requestId)
        ? value.requestId
        : key.split(":").at(-1)!,
    key,
    savedAt: value.savedAt,
    base,
    input: { title: value.input.title, text: value.input.text, study },
  };
}
export function readStudioDrafts(profile: string): StudioDraft[] {
  const start = prefix(profile);
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(start))
    .map((key) => parseDraft(key, localStorage.getItem(key)!))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
export function writeStudioDraft(
  key: string,
  base: ScriptDocument | null,
  input: ScriptInput,
  requestId: string,
) {
  localStorage.setItem(
    key,
    JSON.stringify({
      base,
      input,
      requestId,
      savedAt: new Date().toISOString(),
    }),
  );
}
export function clearStudioDraft(key: string) {
  localStorage.removeItem(key);
}
export function downloadScript(input: ScriptInput, name = "讲稿") {
  const blob = new Blob(
    [
      JSON.stringify(
        { format: "lingoquest-personal-script", version: 1, script: input },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `LingoQuest-${name.replace(/[^\p{L}\p{N}_-]/gu, "-").slice(0, 60)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
