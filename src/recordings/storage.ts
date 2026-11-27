import { getProfileStorageKey } from "../learning/storage";

export const RECORDING_BUDGET_BYTES = 25 * 1024 * 1024;
export const MAX_RECORDING_BYTES = 8 * 1024 * 1024;
export const RECORDING_DATABASE = "lingoquest.recordings.v1";
const METADATA = "metadata";
const AUDIO = "audio";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UNAVAILABLE = "本机录音库暂时不可用，可以先下载这次录音。";

export interface RecordingSummary {
  id: string;
  profileId: string;
  taskId: string;
  title: string;
  prompt: string;
  createdAt: string;
  mime: string;
  bytes: number;
}
export interface StoredRecording extends RecordingSummary {
  blob: Blob;
}
export interface RecordingInput {
  taskId: string;
  title: string;
  prompt: string;
  blob: Blob;
  mime: string;
  createdAt?: string;
}
export interface RecordingUsage {
  profileBytes: number;
  totalBytes: number;
  limitBytes: number;
  count: number;
}

function validText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= max
  );
}
function validMime(mime: unknown): mime is string {
  return (
    typeof mime === "string" &&
    /^audio\/(webm|mp4|ogg|wav|mpeg|aac)(;codecs=[a-z0-9., -]+)?$/i.test(mime)
  );
}
function validTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
function validateInput(input: RecordingInput) {
  if (
    !input ||
    !validText(input.taskId, 120) ||
    !/^[a-z0-9][a-z0-9:_-]*$/i.test(input.taskId) ||
    !validText(input.title, 160) ||
    !validText(input.prompt, 500) ||
    !validMime(input.mime) ||
    !(input.blob instanceof Blob) ||
    input.blob.type.toLowerCase() !== input.mime.toLowerCase() ||
    input.blob.size < 1 ||
    input.blob.size > MAX_RECORDING_BYTES ||
    (input.createdAt !== undefined && !validTime(input.createdAt))
  )
    throw new Error("录音内容或信息无效，请重新录制不超过 8 MB 的音频。");
}
function assertId(id: string) {
  if (!UUID.test(id)) throw new Error("录音标识无效。");
}
function parseSummary(value: unknown): RecordingSummary {
  const row = value as RecordingSummary | null;
  if (
    !row ||
    typeof row !== "object" ||
    !UUID.test(row.id) ||
    !validText(row.taskId, 120) ||
    !/^[a-z0-9][a-z0-9:_-]*$/i.test(row.taskId) ||
    !validText(row.title, 160) ||
    !validText(row.prompt, 500) ||
    !validTime(row.createdAt) ||
    !validMime(row.mime) ||
    !Number.isSafeInteger(row.bytes) ||
    row.bytes < 1 ||
    row.bytes > MAX_RECORDING_BYTES
  )
    throw new Error("录音库信息无法读取，请保留现有数据并尝试重新打开应用。");
  getProfileStorageKey(row.profileId);
  return {
    id: row.id,
    profileId: row.profileId,
    taskId: row.taskId,
    title: row.title,
    prompt: row.prompt,
    createdAt: row.createdAt,
    mime: row.mime,
    bytes: row.bytes,
  };
}
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error(UNAVAILABLE));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(RECORDING_DATABASE, 1);
    } catch {
      reject(new Error(UNAVAILABLE));
      return;
    }
    let abandoned = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(METADATA)) {
        const metadata = db.createObjectStore(METADATA, { keyPath: "id" });
        metadata.createIndex("profileId", "profileId");
      }
      if (!db.objectStoreNames.contains(AUDIO))
        db.createObjectStore(AUDIO, { keyPath: "id" });
    };
    request.onblocked = () => {
      abandoned = true;
      reject(
        new Error(
          "其他窗口正在使用录音库，请关闭旧窗口后重试；也可先下载录音。",
        ),
      );
    };
    request.onerror = () => reject(new Error(UNAVAILABLE));
    request.onsuccess = () => {
      if (abandoned) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

type Operation<T> = (
  tx: IDBTransaction,
  result: (value: T) => void,
  fail: (error: Error) => void,
) => void;
async function transaction<T>(
  mode: IDBTransactionMode,
  operation: Operation<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([METADATA, AUDIO], mode);
      let value: T;
      let failure: Error | undefined;
      const fail = (error: Error) => {
        failure = error;
        try {
          tx.abort();
        } catch {
          reject(error);
        }
      };
      tx.oncomplete = () => resolve(value);
      tx.onabort = () =>
        reject(
          failure ?? new Error("录音库未能保存更改，请先下载录音，再重试。"),
        );
      tx.onerror = () => {
        failure ??= new Error(UNAVAILABLE);
      };
      try {
        operation(
          tx,
          (next) => {
            value = next;
          },
          fail,
        );
      } catch (error) {
        fail(error instanceof Error ? error : new Error(UNAVAILABLE));
      }
    });
  } finally {
    db.close();
  }
}

/** A readwrite transaction makes the global quota check and both writes atomic. */
export async function saveRecording(
  profileId: string,
  input: RecordingInput,
): Promise<StoredRecording> {
  getProfileStorageKey(profileId);
  validateInput(input);
  const row: RecordingSummary = {
    id: crypto.randomUUID(),
    profileId,
    taskId: input.taskId,
    title: input.title.trim(),
    prompt: input.prompt.trim(),
    createdAt: input.createdAt ?? new Date().toISOString(),
    mime: input.blob.type,
    bytes: input.blob.size,
  };
  await transaction<void>("readwrite", (tx, finish, fail) => {
    const store = tx.objectStore(METADATA);
    const request = store.getAll();
    request.onsuccess = () => {
      try {
        const used = request.result
          .map(parseSummary)
          .reduce((total, item) => total + item.bytes, 0);
        if (used + row.bytes > RECORDING_BUDGET_BYTES)
          throw new Error(
            "本机录音库已达到 25 MB 容量，请先下载或删除一些录音，再保存；原录音不会自动删除。",
          );
        store.add(row);
        tx.objectStore(AUDIO).add({ id: row.id, blob: input.blob });
        finish(undefined);
      } catch (error) {
        fail(error instanceof Error ? error : new Error(UNAVAILABLE));
      }
    };
  });
  return { ...row, blob: input.blob };
}

export async function listRecordings(
  profileId: string,
): Promise<RecordingSummary[]> {
  getProfileStorageKey(profileId);
  return transaction("readonly", (tx, finish, fail) => {
    const request = tx
      .objectStore(METADATA)
      .index("profileId")
      .getAll(profileId);
    request.onsuccess = () => {
      try {
        finish(
          request.result
            .map(parseSummary)
            .filter((row) => row.profileId === profileId)
            .sort(
              (a, b) =>
                b.createdAt.localeCompare(a.createdAt) ||
                a.id.localeCompare(b.id),
            ),
        );
      } catch (error) {
        fail(error instanceof Error ? error : new Error(UNAVAILABLE));
      }
    };
  });
}

export async function getRecordingUsage(
  profileId: string,
): Promise<RecordingUsage> {
  getProfileStorageKey(profileId);
  return transaction("readonly", (tx, finish, fail) => {
    const request = tx.objectStore(METADATA).getAll();
    request.onsuccess = () => {
      try {
        const rows = request.result.map(parseSummary);
        const own = rows.filter((row) => row.profileId === profileId);
        finish({
          profileBytes: own.reduce((total, row) => total + row.bytes, 0),
          totalBytes: rows.reduce((total, row) => total + row.bytes, 0),
          limitBytes: RECORDING_BUDGET_BYTES,
          count: own.length,
        });
      } catch (error) {
        fail(error instanceof Error ? error : new Error(UNAVAILABLE));
      }
    };
  });
}

export async function getRecording(
  profileId: string,
  id: string,
): Promise<StoredRecording | null> {
  getProfileStorageKey(profileId);
  assertId(id);
  return transaction("readonly", (tx, finish, fail) => {
    const request = tx.objectStore(METADATA).get(id);
    request.onsuccess = () => {
      try {
        if (!request.result) {
          finish(null);
          return;
        }
        const metadata = parseSummary(request.result);
        if (metadata.profileId !== profileId) {
          finish(null);
          return;
        }
        const audio = tx.objectStore(AUDIO).get(id);
        audio.onsuccess = () => {
          const blob = audio.result?.blob;
          if (
            !(blob instanceof Blob) ||
            blob.size !== metadata.bytes ||
            blob.type !== metadata.mime
          ) {
            fail(new Error("这条录音的音频文件无法读取，请检查已下载的副本。"));
            return;
          }
          finish({ ...metadata, blob });
        };
      } catch (error) {
        fail(error instanceof Error ? error : new Error(UNAVAILABLE));
      }
    };
  });
}

export async function deleteRecording(
  profileId: string,
  id: string,
): Promise<void> {
  getProfileStorageKey(profileId);
  assertId(id);
  return transaction("readwrite", (tx, finish, fail) => {
    const request = tx.objectStore(METADATA).get(id);
    request.onsuccess = () => {
      try {
        if (
          request.result &&
          parseSummary(request.result).profileId === profileId
        ) {
          tx.objectStore(METADATA).delete(id);
          tx.objectStore(AUDIO).delete(id);
        }
        finish(undefined);
      } catch (error) {
        fail(error instanceof Error ? error : new Error(UNAVAILABLE));
      }
    };
  });
}
