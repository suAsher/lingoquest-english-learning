import type { ApiCall } from "../account/api";
import {
  carryStudy,
  emptyStudy,
  MAX_SCRIPTS,
  normalizeScriptInput,
  parseScriptDocument,
  SCRIPT_UUID,
} from "./model";
import type { ScriptDocument, ScriptInput, ScriptRepository } from "./types";

const MAX_STORAGE_CHARACTERS = 2_000_000;
export class ScriptRepositoryError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ScriptRepositoryError";
  }
}
function failed(code: string, message: string): never {
  throw new ScriptRepositoryError(code, message);
}
function validateRevision(id: string, revision: number) {
  if (!SCRIPT_UUID.test(id) || !Number.isSafeInteger(revision) || revision < 1)
    failed("SCRIPT_INVALID", "讲稿标识或版本无效，请重新打开讲稿。");
}
function validateRequestId(requestId: string | undefined) {
  if (requestId !== undefined && !SCRIPT_UUID.test(requestId))
    failed("SCRIPT_INVALID", "讲稿创建标识无效，请保留稿件并重新新建。");
}
function documents(value: unknown): ScriptDocument[] {
  if (!Array.isArray(value) || value.length > MAX_SCRIPTS)
    throw new Error("讲稿列表格式无效。");
  const parsed = value.map(parseScriptDocument);
  if (new Set(parsed.map((item) => item.id)).size !== parsed.length)
    throw new Error("讲稿列表包含重复标识。");
  return parsed.sort(
    (a, b) =>
      b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
  );
}
function contentForUpdate(
  input: ScriptInput,
  previous?: ScriptDocument,
): ScriptInput {
  const clean = normalizeScriptInput({ ...input, study: emptyStudy() });
  return previous && clean.text !== previous.text
    ? { ...clean, study: carryStudy(previous, clean.text) }
    : normalizeScriptInput(input);
}
export function getScriptStorageKey(profileId: string): string {
  if (profileId !== "default" && !SCRIPT_UUID.test(profileId))
    failed(
      "SCRIPT_PROFILE_INVALID",
      "本机讲稿只能用于当前游客档案，账号讲稿请登录后读取。",
    );
  return `lingoquest.scripts.v1.${profileId}`;
}
export function createLocalScriptRepository(
  profileId: string,
): ScriptRepository {
  const key = getScriptStorageKey(profileId);
  function read(): ScriptDocument[] {
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return failed(
        "SCRIPT_STORAGE_UNAVAILABLE",
        "无法读取本机讲稿，请检查浏览器存储权限。",
      );
    }
    if (raw === null) return [];
    try {
      if (raw.length > MAX_STORAGE_CHARACTERS) throw new Error();
      const data = JSON.parse(raw);
      if (data?.version !== 1) throw new Error();
      return documents(data.items);
    } catch {
      return failed(
        "SCRIPT_STORAGE_INVALID",
        "本机讲稿无法读取，原数据未被修改。请保留数据并联系管理员。",
      );
    }
  }
  function write(items: ScriptDocument[]) {
    try {
      localStorage.setItem(key, JSON.stringify({ version: 1, items }));
    } catch {
      failed(
        "SCRIPT_STORAGE_UNAVAILABLE",
        "讲稿尚未保存，请检查本机存储空间，或先导出稿件。",
      );
    }
  }
  async function transaction<T>(work: () => T): Promise<T> {
    if (!navigator.locks?.request)
      failed(
        "SCRIPT_LOCK_UNAVAILABLE",
        "此浏览器暂不支持安全保存讲稿。请更新浏览器或登录账号使用云端保存，现有稿件仍可导出。",
      );
    return navigator.locks.request(key, work);
  }
  function target(
    items: ScriptDocument[],
    id: string,
    revision: number,
  ): ScriptDocument {
    validateRevision(id, revision);
    const current = items.find((item) => item.id === id);
    if (!current)
      failed("SCRIPT_NOT_FOUND", "讲稿已不存在，请刷新列表后重试。");
    if (current.revision !== revision)
      failed(
        "SCRIPT_CONFLICT",
        "另一窗口已经修改了这篇讲稿。请保留当前草稿并读取最新版本。",
      );
    return current;
  }
  return {
    async list() {
      return read();
    },
    async create(input, requestId) {
      validateRequestId(requestId);
      const clean = normalizeScriptInput(input);
      return transaction(() => {
        const items = read();
        const existing =
          requestId && items.find((item) => item.id === requestId);
        if (existing) {
          if (
            JSON.stringify(normalizeScriptInput(existing)) !==
            JSON.stringify(clean)
          )
            failed(
              "SCRIPT_CONFLICT",
              "这篇讲稿已经保存并发生变化。请保留当前草稿并读取最新版本。",
            );
          return existing;
        }
        if (items.length >= MAX_SCRIPTS)
          failed(
            "SCRIPT_LIMIT",
            "最多保存 20 篇讲稿，请先导出并删除不再使用的稿件。",
          );
        const now = new Date().toISOString();
        const created = {
          ...clean,
          id: requestId ?? crypto.randomUUID(),
          revision: 1,
          createdAt: now,
          updatedAt: now,
        };
        write([...items, created]);
        return parseScriptDocument(created);
      });
    },
    async update(id, revision, input) {
      validateRevision(id, revision);
      return transaction(() => {
        const items = read(),
          previous = target(items, id, revision);
        const clean = contentForUpdate(input, previous);
        const updated = parseScriptDocument({
          ...previous,
          ...clean,
          revision: revision + 1,
          updatedAt: new Date(
            Math.max(Date.now(), Date.parse(previous.updatedAt)),
          ).toISOString(),
        });
        write(items.map((item) => (item.id === id ? updated : item)));
        return updated;
      });
    },
    async remove(id, revision) {
      validateRevision(id, revision);
      return transaction(() => {
        const items = read();
        target(items, id, revision);
        write(items.filter((item) => item.id !== id));
      });
    },
  };
}
export function createCloudScriptRepository(api: ApiCall): ScriptRepository {
  const known = new Map<string, ScriptDocument>();
  const pending = new Map<string, string>();
  function remember(value: unknown): ScriptDocument {
    const item = parseScriptDocument(value);
    known.set(item.id, item);
    return parseScriptDocument(item);
  }
  return {
    async list() {
      const response = await api("/api/me/scripts");
      return documents(response?.items).map(remember);
    },
    async create(input, suppliedRequestId) {
      validateRequestId(suppliedRequestId);
      const clean = normalizeScriptInput(input),
        signature = JSON.stringify(clean);
      const requestId =
        suppliedRequestId ?? pending.get(signature) ?? crypto.randomUUID();
      pending.set(signature, requestId);
      const item = remember(
        await api("/api/me/scripts", {
          method: "POST",
          body: { ...clean, requestId },
        }),
      );
      pending.delete(signature);
      return item;
    },
    async update(id, expectedRevision, input) {
      validateRevision(id, expectedRevision);
      const clean = contentForUpdate(input, known.get(id));
      const result = parseScriptDocument(
        await api(`/api/me/scripts/${id}`, {
          method: "PUT",
          body: { ...clean, expectedRevision },
        }),
      );
      if (result.id !== id)
        failed(
          "SCRIPT_INVALID_RESPONSE",
          "账号服务返回了不同的讲稿，请重新读取列表。",
        );
      return remember(result);
    },
    async remove(id, expectedRevision) {
      validateRevision(id, expectedRevision);
      const response = await api(`/api/me/scripts/${id}`, {
        method: "DELETE",
        body: { expectedRevision },
      });
      if (response?.deleted !== true)
        failed("SCRIPT_INVALID_RESPONSE", "删除结果尚未确认，请重新读取列表。");
      known.delete(id);
    },
  };
}
