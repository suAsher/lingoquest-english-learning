// @vitest-environment node
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteRecording,
  getRecording,
  listRecordings,
  saveRecording,
  getRecordingUsage,
  RECORDING_DATABASE,
} from "./storage";

const input = () => ({
  taskId: "practice:introductions",
  title: "介绍自己",
  prompt: "My name is Lin.",
  blob: new Blob(["voice"], { type: "audio/webm" }),
  mime: "audio/webm",
});
beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("local recording boundaries", () => {
  it("reports blocked and failed database opens, closing a late connection", async () => {
    const request: Record<string, unknown> = {};
    const close = vi.fn();
    vi.stubGlobal("indexedDB", { open: () => request });
    const pending = listRecordings("default");
    (request.onblocked as () => void)();
    await expect(pending).rejects.toThrow(/关闭旧窗口/);
    request.result = { close };
    (request.onsuccess as () => void)();
    expect(close).toHaveBeenCalledOnce();
    const failed = listRecordings("default");
    (request.onerror as () => void)();
    await expect(failed).rejects.toThrow(/下载/);
    vi.stubGlobal("indexedDB", {
      open: () => {
        throw new Error("denied");
      },
    });
    await expect(listRecordings("default")).rejects.toThrow(/下载/);
  });
  it("persists samples, sorts by date and strictly isolates profiles on read/delete", async () => {
    const other = "12345678-1234-4123-8123-123456789abc";
    const a = await saveRecording("default", {
      ...input(),
      createdAt: "2026-10-29T08:00:00.000Z",
    });
    const b = await saveRecording("default", {
      ...input(),
      createdAt: "2026-10-30T08:00:00.000Z",
    });
    const c = await saveRecording(other, input());
    expect((await listRecordings("default")).map((row) => row.id)).toEqual([
      b.id,
      a.id,
    ]);
    expect((await listRecordings(other)).map((row) => row.id)).toEqual([c.id]);
    const restored = await getRecording("default", a.id);
    expect(await restored!.blob.text()).toBe("voice");
    expect(await getRecording(other, a.id)).toBeNull();
    await deleteRecording(other, a.id);
    expect(await getRecording("default", a.id)).not.toBeNull();
    await deleteRecording("default", a.id);
    expect(await getRecording("default", a.id)).toBeNull();
    await deleteRecording("default", a.id);
    expect(await getRecordingUsage(other)).toMatchObject({
      count: 1,
      profileBytes: 5,
      totalBytes: 10,
    });
  });
  it("enforces the global budget atomically across concurrent writers without evicting", async () => {
    const big = (size: number) => ({
      ...input(),
      blob: new Blob([new Uint8Array(size)], { type: "audio/webm" }),
    });
    await saveRecording("default", big(8 * 1024 * 1024));
    await saveRecording("default", big(8 * 1024 * 1024));
    const outcomes = await Promise.allSettled([
      saveRecording("default", big(6 * 1024 * 1024)),
      saveRecording(
        "12345678-1234-4123-8123-123456789abc",
        big(6 * 1024 * 1024),
      ),
    ]);
    expect(outcomes.filter((row) => row.status === "fulfilled")).toHaveLength(
      1,
    );
    const failed = outcomes.find(
      (row) => row.status === "rejected",
    ) as PromiseRejectedResult;
    expect(failed.reason.message).toContain("不会自动删除");
    expect((await getRecordingUsage("default")).totalBytes).toBe(
      22 * 1024 * 1024,
    );
    expect((await listRecordings("default")).length).toBeGreaterThanOrEqual(2);
  });
  it("rolls back metadata when the audio write fails", async () => {
    const realAdd = IDBObjectStore.prototype.add;
    vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (this.name === "audio") throw new Error("disk full");
      return realAdd.call(this, value, key);
    });
    await expect(saveRecording("default", input())).rejects.toThrow(
      "disk full",
    );
    expect(await listRecordings("default")).toEqual([]);
  });
  it("rejects corrupt stored metadata and missing audio without inventing an empty sample", async () => {
    const row = await saveRecording("default", input());
    const open = indexedDB.open(RECORDING_DATABASE, 1);
    const db = await new Promise<IDBDatabase>((resolve) => {
      open.onsuccess = () => resolve(open.result);
    });
    const tx = db.transaction(["audio"], "readwrite");
    tx.objectStore("audio").delete(row.id);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
    });
    await expect(getRecording("default", row.id)).rejects.toThrow(/音频文件/);
    const corrupt = db.transaction(["metadata"], "readwrite");
    corrupt.objectStore("metadata").put({ ...row, bytes: -1, blob: undefined });
    await new Promise<void>((resolve) => {
      corrupt.oncomplete = () => resolve();
    });
    db.close();
    await expect(listRecordings("default")).rejects.toThrow(/信息无法读取/);
    await expect(getRecordingUsage("default")).rejects.toThrow(/信息无法读取/);
    await expect(saveRecording("default", input())).rejects.toThrow(
      /信息无法读取/,
    );
    await expect(deleteRecording("default", row.id)).rejects.toThrow(
      /信息无法读取/,
    );
  });
  it("explains unavailable persistent storage without accepting a save", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await expect(saveRecording("default", input())).rejects.toThrow(/下载/);
    await expect(listRecordings("default")).rejects.toThrow(/下载/);
  });
  it("validates profile and recording identifiers before opening storage", async () => {
    const open = vi.fn();
    vi.stubGlobal("indexedDB", { open });
    await expect(saveRecording("../other", input())).rejects.toThrow();
    await expect(getRecording("default", "../id")).rejects.toThrow();
    await expect(deleteRecording("default", "__proto__")).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
  });
  it("rejects empty, oversized or nonaudio blobs and invalid metadata", async () => {
    const open = vi.fn();
    vi.stubGlobal("indexedDB", { open });
    for (const patch of [
      { blob: new Blob([], { type: "audio/webm" }) },
      {
        blob: new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], {
          type: "audio/webm",
        }),
      },
      { blob: new Blob(["x"], { type: "text/html" }), mime: "text/html" },
      { mime: "audio/mp4" },
      { title: " " },
      { prompt: "a".repeat(501) },
      { taskId: "../task" },
      { createdAt: "not-a-date" },
    ])
      await expect(
        saveRecording("default", { ...input(), ...patch }),
      ).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
  });
});
