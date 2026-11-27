import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeLesson, createInitialProgress } from "./engine";
import {
  LEGACY_STORAGE_KEY,
  getPreviousProfileStorageKey,
  loadProgress,
  loadProgressWithStatus,
  saveProgress,
  SaveConflictError,
  STORAGE_KEY,
} from "./storage";
import {
  createProfile,
  DEFAULT_PROFILE_ID,
  getProfileLockName,
  getProfileStorageKey,
  getRememberedProfileId,
  isProfileProgressEvent,
  loadProfileDirectoryWithStatus,
  PROFILE_DIRECTORY_KEY,
  PROFILE_LAST_ACTIVE_KEY,
  PROFILE_SESSION_KEY,
  rememberProfile,
} from "./profiles";

const firstId = "11111111-1111-4111-8111-111111111111";
const secondId = "22222222-2222-4222-8222-222222222222";
const date = new Date(2026, 9, 27);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.spyOn(crypto, "randomUUID").mockReturnValue(firstId);
});
afterEach(() => vi.unstubAllGlobals());

describe("local learner directories", () => {
  it("implicitly exposes the original profile without writing or moving its save", () => {
    const progress = completeLesson(
      createInitialProgress(),
      "hello",
      4,
      4,
      date,
    );
    saveProgress(progress);
    const write = vi.spyOn(Storage.prototype, "setItem");
    const directory = loadProfileDirectoryWithStatus();
    expect(directory.error).toBeNull();
    expect(directory.profiles).toEqual([
      {
        id: "default",
        name: progress.name,
        xp: 30,
        createdAt: null,
        readError: null,
      },
    ]);
    expect(write).not.toHaveBeenCalled();
    expect(getProfileStorageKey("default")).toBe(STORAGE_KEY);
    expect(getProfileLockName("default")).toBe("lingoquest-progress");
  });

  it("creates a named empty profile and isolates learning and settings from the original", async () => {
    const original = completeLesson(
      createInitialProgress(),
      "hello",
      4,
      4,
      date,
    );
    saveProgress(original);
    const id = await createProfile("  小禾  ");
    expect(id).toBe(firstId);
    expect(loadProgress(id)).toEqual({
      ...createInitialProgress(),
      name: "小禾",
    });
    const next = completeLesson(loadProgress(id), "hello", 4, 4, date);
    saveProgress(next, loadProgress(id), id);
    expect(loadProgress()).toEqual(original);
    expect(loadProgress(id)).toEqual(next);
    expect(
      loadProfileDirectoryWithStatus().profiles.map((p) => p.name),
    ).toEqual(["旅行者", "小禾"]);
    const raw = JSON.parse(localStorage.getItem(PROFILE_DIRECTORY_KEY)!);
    expect(raw.version).toBe(1);
    expect(raw.profiles[0]).toEqual({ id, createdAt: expect.any(String) });
    expect(getProfileLockName(id)).toBe(`lingoquest-progress:${id}`);
  });

  it("retains legacy storage and does not use it for additional learners", async () => {
    const { experience, ...v2 } = createInitialProgress();
    const legacy = { ...v2, version: 1, name: "原先的我" };
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacy));
    await createProfile("小禾");
    expect(loadProgress().name).toBe("原先的我");
    expect(loadProgress(firstId).name).toBe("小禾");
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe(
      JSON.stringify(legacy),
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it.each(["", "  ", "长".repeat(25)])(
    "rejects invalid names before writing: %s",
    async (name) => {
      await expect(createProfile(name)).rejects.toThrow("1–24");
      expect(localStorage.length).toBe(0);
    },
  );

  it.each([
    "../progress",
    "default.other",
    "",
    "__proto__",
    "11111111-1111-1111-1111-111111111111",
  ])("rejects invalid storage identities %s", (id) => {
    expect(() => getProfileStorageKey(id)).toThrow();
    expect(() =>
      saveProgress(createInitialProgress(), undefined, id),
    ).toThrow();
    expect(loadProgressWithStatus(id).error).toBeTruthy();
  });

  it.each([
    "{bad",
    JSON.stringify({ version: 2, profiles: [] }),
    JSON.stringify({
      version: 1,
      profiles: [{ id: "default", createdAt: new Date().toISOString() }],
    }),
    JSON.stringify({
      version: 1,
      profiles: [{ id: firstId, createdAt: "tomorrow" }],
    }),
    JSON.stringify({
      version: 1,
      profiles: [
        { id: firstId, createdAt: new Date().toISOString() },
        { id: firstId, createdAt: new Date().toISOString() },
      ],
    }),
    JSON.stringify({
      version: 1,
      profiles: Array(8).fill({
        id: firstId,
        createdAt: new Date().toISOString(),
      }),
    }),
  ])("preserves an invalid directory and blocks creation", async (raw) => {
    localStorage.setItem(PROFILE_DIRECTORY_KEY, raw);
    expect(loadProfileDirectoryWithStatus().error).toBeTruthy();
    await expect(createProfile("新人")).rejects.toThrow();
    expect(localStorage.getItem(PROFILE_DIRECTORY_KEY)).toBe(raw);
    expect(localStorage.length).toBe(1);
  });

  it.each([
    " ".repeat(10_001),
    "null",
    "[]",
    JSON.stringify({ version: 1, profiles: [null] }),
    JSON.stringify({ version: 1, profiles: ["invalid"] }),
    JSON.stringify({ version: 1, profiles: [{ id: firstId, createdAt: 123 }] }),
  ])("rejects malformed or oversized directory boundaries", async (raw) => {
    localStorage.setItem(PROFILE_DIRECTORY_KEY, raw);
    expect(loadProfileDirectoryWithStatus().error).toBeTruthy();
    await expect(createProfile("新人")).rejects.toThrow();
    expect(localStorage.getItem(PROFILE_DIRECTORY_KEY)).toBe(raw);
  });

  it("shows a damaged learner separately while the original remains usable", async () => {
    await createProfile("小禾");
    localStorage.setItem(getProfileStorageKey(firstId), "{bad");
    const directory = loadProfileDirectoryWithStatus();
    expect(directory.error).toBeNull();
    expect(directory.profiles[1].readError).toBeTruthy();
    expect(directory.profiles[0].readError).toBeNull();
    expect(() =>
      saveProgress(createInitialProgress(), createInitialProgress(), firstId),
    ).toThrow();
    expect(localStorage.getItem(getProfileStorageKey(firstId))).toBe("{bad");
  });

  it("treats a missing additional save as an error rather than silently rebuilding it", async () => {
    await createProfile("小禾");
    localStorage.removeItem(getProfileStorageKey(firstId));
    expect(loadProgressWithStatus(firstId).error).toBeTruthy();
    expect(() =>
      saveProgress(createInitialProgress(), undefined, firstId),
    ).toThrow();
    expect(localStorage.getItem(getProfileStorageKey(firstId))).toBeNull();
  });

  it("does not make an incomplete profile visible when saving its data fails", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    await expect(createProfile("小禾")).rejects.toThrow();
    expect(loadProfileDirectoryWithStatus().profiles).toHaveLength(1);
  });

  it("keeps the old directory intact when committing the directory fails", async () => {
    const originalSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key === PROFILE_DIRECTORY_KEY) throw new Error("quota");
      originalSet.call(this, key, value);
    });
    await expect(createProfile("小禾")).rejects.toThrow();
    expect(loadProfileDirectoryWithStatus().profiles).toHaveLength(1);
    expect(localStorage.getItem(getProfileStorageKey(firstId))).not.toBeNull();
    expect(localStorage.getItem(PROFILE_DIRECTORY_KEY)).toBeNull();
  });

  it("does not overwrite an orphaned save when a generated identity collides", async () => {
    localStorage.setItem(getProfileStorageKey(firstId), "preserved");
    vi.mocked(crypto.randomUUID)
      .mockReturnValueOnce(firstId)
      .mockReturnValueOnce(secondId);
    expect(await createProfile("新人")).toBe(secondId);
    expect(localStorage.getItem(getProfileStorageKey(firstId))).toBe(
      "preserved",
    );
  });

  it("stops creating after repeated generated identity collisions", async () => {
    localStorage.setItem(getProfileStorageKey(firstId), "preserved");
    await expect(createProfile("新人")).rejects.toThrow();
    expect(crypto.randomUUID).toHaveBeenCalledTimes(5);
    expect(localStorage.getItem(getProfileStorageKey(firstId))).toBe(
      "preserved",
    );
    expect(localStorage.getItem(PROFILE_DIRECTORY_KEY)).toBeNull();
  });

  it("enforces the maximum of eight learners including the original", async () => {
    for (let i = 1; i <= 7; i++) {
      vi.mocked(crypto.randomUUID).mockReturnValue(
        `${String(i).repeat(8)}-${String(i).repeat(4)}-4${String(i).repeat(3)}-8${String(i).repeat(3)}-${String(i).repeat(12)}` as `${string}-${string}-${string}-${string}-${string}`,
      );
      await createProfile(`同学${i}`);
    }
    await expect(createProfile("第九人")).rejects.toThrow("8");
    expect(loadProfileDirectoryWithStatus().profiles).toHaveLength(8);
  });

  it("serializes profile creation with the shared directory lock", async () => {
    let pending = Promise.resolve();
    const request = vi.fn((_name, callback) => {
      const next = pending.then(callback);
      pending = next.then(() => undefined);
      return next;
    });
    vi.stubGlobal("navigator", { locks: { request } });
    vi.mocked(crypto.randomUUID)
      .mockReturnValueOnce(firstId)
      .mockReturnValueOnce(secondId);
    const ids = await Promise.all([createProfile("甲"), createProfile("乙")]);
    expect(new Set(ids).size).toBe(2);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][0]).toBe("lingoquest-profile-directory");
    expect(loadProfileDirectoryWithStatus().profiles).toHaveLength(3);
  });

  it("preserves profile-specific conflict detection without reading other profiles", async () => {
    await createProfile("小禾");
    const first = loadProgress(firstId);
    const stale = loadProgress(firstId);
    saveProgress({ ...first, dailyGoal: 60 }, first, firstId);
    expect(() =>
      saveProgress({ ...stale, name: "旧窗口" }, stale, firstId),
    ).toThrow(SaveConflictError);
    expect(loadProgress(firstId).dailyGoal).toBe(60);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("reports inaccessible directory reads without mutating existing data", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(loadProfileDirectoryWithStatus().error).toBeTruthy();
    expect(getRememberedProfileId()).toBe(DEFAULT_PROFILE_ID);
    await expect(createProfile("新人")).rejects.toThrow();
  });
});

describe("tab-specific remembered learner", () => {
  it("prefers this tab, then last used learner, then original and validates membership", async () => {
    await createProfile("小禾");
    expect(rememberProfile(firstId)).toEqual({ rememberedForNewTabs: true });
    expect(getRememberedProfileId()).toBe(firstId);
    sessionStorage.setItem(PROFILE_SESSION_KEY, "default");
    expect(getRememberedProfileId()).toBe("default");
    sessionStorage.removeItem(PROFILE_SESSION_KEY);
    expect(getRememberedProfileId()).toBe(firstId);
    localStorage.setItem(PROFILE_LAST_ACTIVE_KEY, secondId);
    expect(getRememberedProfileId()).toBe("default");
    expect(() => rememberProfile(secondId)).toThrow();
  });

  it("reports when only the current tab could remember the selection", async () => {
    await createProfile("小禾");
    const originalSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (this === localStorage && key === PROFILE_LAST_ACTIVE_KEY)
        throw new Error("quota");
      originalSet.call(this, key, value);
    });
    expect(rememberProfile(firstId)).toEqual({ rememberedForNewTabs: false });
    expect(sessionStorage.getItem(PROFILE_SESSION_KEY)).toBe(firstId);
    expect(getRememberedProfileId()).toBe(firstId);
  });

  it("does not claim selection is remembered when session storage rejects writing", async () => {
    await createProfile("小禾");
    const originalSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (this === sessionStorage) throw new Error("denied");
      originalSet.call(this, key, value);
    });
    expect(() => rememberProfile(firstId)).toThrow();
    expect(localStorage.getItem(PROFILE_LAST_ACTIVE_KEY)).toBeNull();
  });

  it("falls back to local remembered selection if tab storage cannot be read", async () => {
    await createProfile("小禾");
    localStorage.setItem(PROFILE_LAST_ACTIVE_KEY, firstId);
    const originalGet = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (
      this: Storage,
      key,
    ) {
      if (this === sessionStorage) throw new Error("denied");
      return originalGet.call(this, key);
    });
    expect(getRememberedProfileId()).toBe(firstId);
  });

  it("keeps the original usable when selection history cannot be read", () => {
    const originalGet = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (
      this: Storage,
      key,
    ) {
      if (key === PROFILE_LAST_ACTIVE_KEY) throw new Error("denied");
      return originalGet.call(this, key);
    });
    expect(getRememberedProfileId()).toBe(DEFAULT_PROFILE_ID);
  });

  it("allows choosing the original despite a damaged additional-profile directory", () => {
    localStorage.setItem(PROFILE_DIRECTORY_KEY, "{bad");
    expect(rememberProfile("default")).toEqual({ rememberedForNewTabs: true });
    expect(() => rememberProfile(firstId)).toThrow();
    expect(localStorage.getItem(PROFILE_DIRECTORY_KEY)).toBe("{bad");
  });

  it("only treats this profile's storage or clearing storage as relevant events", () => {
    expect(isProfileProgressEvent(STORAGE_KEY, "default")).toBe(true);
    expect(isProfileProgressEvent(LEGACY_STORAGE_KEY, "default")).toBe(true);
    expect(
      isProfileProgressEvent(getProfileStorageKey(firstId), "default"),
    ).toBe(false);
    expect(isProfileProgressEvent(STORAGE_KEY, firstId)).toBe(false);
    expect(isProfileProgressEvent(getProfileStorageKey(firstId), firstId)).toBe(
      true,
    );
    expect(isProfileProgressEvent(PROFILE_DIRECTORY_KEY, firstId)).toBe(false);
    expect(isProfileProgressEvent(null, firstId)).toBe(true);
  });
  it("migrates existing v2 directory members without changing the directory or source", () => {
    const old = { ...createInitialProgress(), version: 2, name: "原来的小禾" };
    const raw = JSON.stringify(old);
    const directory = JSON.stringify({
      version: 1,
      profiles: [{ id: firstId, createdAt: "2026-10-27T00:00:00.000Z" }],
    });
    localStorage.setItem(PROFILE_DIRECTORY_KEY, directory);
    localStorage.setItem(`lingoquest.profile.${firstId}.progress.v2`, raw);
    expect(loadProfileDirectoryWithStatus().profiles[1].name).toBe(
      "原来的小禾",
    );
    expect(loadProfileDirectoryWithStatus().profiles[1].readError).toBeNull();
    const loaded = loadProgress(firstId);
    saveProgress({ ...loaded, name: "新版小禾" }, loaded, firstId);
    expect(localStorage.getItem(PROFILE_DIRECTORY_KEY)).toBe(directory);
    expect(
      localStorage.getItem(`lingoquest.profile.${firstId}.progress.v2`),
    ).toBe(raw);
    expect(loadProfileDirectoryWithStatus().profiles[1].name).toBe("新版小禾");
  });
  it("does not reuse a generated ID belonging to an orphaned v2 save", async () => {
    const raw = JSON.stringify({
      ...createInitialProgress(),
      version: 2,
      name: "保留的旧档案",
    });
    localStorage.setItem(`lingoquest.profile.${firstId}.progress.v2`, raw);
    vi.spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(firstId)
      .mockReturnValueOnce(secondId);
    expect(await createProfile("新人")).toBe(secondId);
    expect(
      localStorage.getItem(`lingoquest.profile.${firstId}.progress.v2`),
    ).toBe(raw);
  });
  it("does not reuse a generated ID belonging to an orphaned v3 save", async () => {
    const old = {
      ...createInitialProgress(),
      version: 3,
      name: "保留的v3档案",
    };
    const raw = JSON.stringify(old);
    localStorage.setItem(`lingoquest.profile.${firstId}.progress.v3`, raw);
    vi.spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(firstId)
      .mockReturnValueOnce(secondId);
    expect(await createProfile("新人")).toBe(secondId);
    expect(
      localStorage.getItem(`lingoquest.profile.${firstId}.progress.v3`),
    ).toBe(raw);
  });
});
