import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../account/api";
import { emptyStudy, countWords } from "./model";
import {
  createCloudScriptRepository,
  createLocalScriptRepository,
  getScriptStorageKey,
} from "./repository";

const profile = "01234567-89ab-4def-8123-0123456789ab";
const input = () => ({
  title: "My talk",
  text: "Hello, everyone!",
  study: emptyStudy(),
});
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("navigator", {
    locks: {
      request: vi.fn(async (_key: string, work: () => unknown) => work()),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());
describe("guest script repository", () => {
  it("reuses a durable creation ID across repository instances without overwriting edits", async () => {
    const first = createLocalScriptRepository("default");
    const doc = await first.create(input(), profile);
    const second = createLocalScriptRepository("default");
    expect(await second.create(input(), profile)).toEqual(doc);
    expect(await second.list()).toHaveLength(1);
    await first.update(doc.id, 1, {
      ...input(),
      title: "Edited in another tab",
    });
    await expect(second.create(input(), profile)).rejects.toMatchObject({
      code: "SCRIPT_CONFLICT",
    });
    await expect(second.create(input(), "bad")).rejects.toThrow();
  });
  it("isolates profiles, persists revisions, and protects stale updates and deletes", async () => {
    const first = createLocalScriptRepository("default"),
      second = createLocalScriptRepository(profile);
    const created = await first.create(input());
    expect(created.revision).toBe(1);
    expect(await second.list()).toEqual([]);
    expect(await createLocalScriptRepository("default").list()).toEqual([
      created,
    ]);
    const next = await first.update(created.id, 1, {
      ...input(),
      title: "New title",
    });
    expect(next.revision).toBe(2);
    await expect(first.update(created.id, 1, input())).rejects.toMatchObject({
      code: "SCRIPT_CONFLICT",
    });
    await expect(first.remove(created.id, 1)).rejects.toMatchObject({
      code: "SCRIPT_CONFLICT",
    });
    await expect(second.update(created.id, 1, input())).rejects.toMatchObject({
      code: "SCRIPT_NOT_FOUND",
    });
    await first.remove(created.id, 2);
    expect(await first.list()).toEqual([]);
    await expect(first.remove(created.id, 2)).rejects.toMatchObject({
      code: "SCRIPT_NOT_FOUND",
    });
  });
  it("rejects unsafe profile/id/revision values before storage", async () => {
    expect(() => createLocalScriptRepository(`account-${profile}`)).toThrow();
    expect(() => createLocalScriptRepository("../../private")).toThrow();
    const repo = createLocalScriptRepository("default");
    await expect(repo.update("../x", 1, input())).rejects.toThrow();
    await expect(repo.remove(profile, 0)).rejects.toThrow();
    await expect(repo.update(profile, NaN, input())).rejects.toThrow();
  });
  it("resets old practice on text edits, but keeps evidence for title-only edits", async () => {
    const repo = createLocalScriptRepository("default");
    const value = await repo.create({
      ...input(),
      study: {
        ...emptyStudy(),
        sentenceChecks: [0],
        attempts: [
          {
            id: profile,
            at: new Date().toISOString(),
            scope: "full",
            index: null,
            source: "self",
            expectedWords: countWords(input().text),
            matchedWords: 0,
            missingWords: 0,
            extraWords: 0,
            changedWords: 0,
            completed: true,
          },
        ],
      },
    });
    const renamed = await repo.update(value.id, 1, {
      ...value,
      title: "Renamed",
    });
    expect(renamed.study.sentenceChecks).toEqual([0]);
    const changed = await repo.update(value.id, 2, {
      ...renamed,
      text: "A completely different talk.",
    });
    expect(changed.study).toEqual(emptyStudy());
  });
  it("enforces twenty scripts without removing existing data", async () => {
    const repo = createLocalScriptRepository("default");
    for (let index = 0; index < 20; index++)
      await repo.create({ ...input(), title: `Talk ${index}` });
    await expect(repo.create(input())).rejects.toMatchObject({
      code: "SCRIPT_LIMIT",
    });
    expect(await repo.list()).toHaveLength(20);
  });
  it("never overwrites corrupt, duplicate, over-limit or oversized storage", async () => {
    const repo = createLocalScriptRepository("default"),
      key = getScriptStorageKey("default");
    const doc = await repo.create(input());
    for (const raw of [
      "broken",
      "{}",
      JSON.stringify({ version: 1, items: [doc, doc] }),
      JSON.stringify({ version: 1, items: Array(21).fill(doc) }),
      "x".repeat(2_000_001),
    ]) {
      localStorage.setItem(key, raw);
      await expect(repo.list()).rejects.toMatchObject({
        code: "SCRIPT_STORAGE_INVALID",
      });
      await expect(repo.create(input())).rejects.toThrow();
      expect(localStorage.getItem(key)).toBe(raw);
    }
  });
  it("surfaces denied reads/quota errors and fails closed without browser locking", async () => {
    const repo = createLocalScriptRepository("default");
    const write = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("quota", "QuotaExceededError");
      });
    await expect(repo.create(input())).rejects.toMatchObject({
      code: "SCRIPT_STORAGE_UNAVAILABLE",
    });
    write.mockRestore();
    const read = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    await expect(repo.list()).rejects.toMatchObject({
      code: "SCRIPT_STORAGE_UNAVAILABLE",
    });
    read.mockRestore();
    vi.stubGlobal("navigator", {});
    expect(await repo.list()).toEqual([]);
    await expect(repo.create(input())).rejects.toMatchObject({
      code: "SCRIPT_LOCK_UNAVAILABLE",
    });
  });
});
describe("authenticated cloud script repository", () => {
  it("carries a caller's durable request ID through a reconstructed cloud repository", async () => {
    const doc = await createLocalScriptRepository("default").create(input());
    const api = vi
      .fn()
      .mockRejectedValueOnce(new ApiError("NETWORK_ERROR", "offline"))
      .mockResolvedValue(doc);
    await expect(
      createCloudScriptRepository(api).create(input(), profile),
    ).rejects.toThrow();
    expect(
      await createCloudScriptRepository(api).create(input(), profile),
    ).toEqual(doc);
    expect(api.mock.calls.map((call) => call[1].body.requestId)).toEqual([
      profile,
      profile,
    ]);
    await expect(
      createCloudScriptRepository(api).create(input(), "bad"),
    ).rejects.toThrow();
    expect(api).toHaveBeenCalledTimes(2);
  });
  it("validates server data and CRUD requests, with no guest storage fallback", async () => {
    const doc = await createLocalScriptRepository("default").create(input());
    const api = vi.fn(async (path, options) =>
      options?.method === "DELETE"
        ? { deleted: true }
        : path.endsWith(doc.id) || options?.method === "POST"
          ? doc
          : { items: [doc] },
    );
    const repo = createCloudScriptRepository(api);
    expect(await repo.list()).toEqual([doc]);
    expect(await repo.create(input())).toEqual(doc);
    expect(api.mock.calls.at(-1)).toEqual([
      "/api/me/scripts",
      { method: "POST", body: { ...input(), requestId: expect.any(String) } },
    ]);
    expect(await repo.update(doc.id, 1, input())).toEqual(doc);
    expect(api.mock.calls.at(-1)).toEqual([
      `/api/me/scripts/${doc.id}`,
      { method: "PUT", body: { ...input(), expectedRevision: 1 } },
    ]);
    await repo.remove(doc.id, 1);
    expect(api.mock.calls.at(-1)).toEqual([
      `/api/me/scripts/${doc.id}`,
      { method: "DELETE", body: { expectedRevision: 1 } },
    ]);
    await expect(repo.update("bad", 1, input())).rejects.toThrow();
    await expect(repo.remove(doc.id, -1)).rejects.toThrow();
  });
  it("reuses a pending creation requestId after response loss, then issues a fresh one after success", async () => {
    const doc = await createLocalScriptRepository("default").create(input());
    const api = vi
      .fn()
      .mockRejectedValueOnce(new ApiError("NETWORK_ERROR", "offline"))
      .mockResolvedValue(doc);
    const repo = createCloudScriptRepository(api);
    await expect(repo.create(input())).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
    await repo.create(input());
    expect(api.mock.calls[0][1].body.requestId).toBe(
      api.mock.calls[1][1].body.requestId,
    );
    await repo.create(input());
    expect(api.mock.calls[1][1].body.requestId).not.toBe(
      api.mock.calls[2][1].body.requestId,
    );
  });
  it("rejects malformed/duplicate server responses without changing local data", async () => {
    const doc = await createLocalScriptRepository("default").create(input());
    for (const response of [
      null,
      {},
      { items: "bad" },
      { items: [doc, doc] },
      { items: [{ ...doc, revision: 0 }] },
    ])
      await expect(
        createCloudScriptRepository(async () => response).list(),
      ).rejects.toThrow();
    await expect(
      createCloudScriptRepository(async () => ({})).create(input()),
    ).rejects.toThrow();
    await expect(
      createCloudScriptRepository(async () => ({})).remove(doc.id, 1),
    ).rejects.toThrow();
    expect(await createLocalScriptRepository("default").list()).toEqual([doc]);
  });
});
