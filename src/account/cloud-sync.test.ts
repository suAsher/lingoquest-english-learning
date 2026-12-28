import { beforeEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { getProfileStorageKey, KNOWN_FIELDS } from "../learning/storage";
import { CloudSync, hasPendingAccountDraft } from "./cloud-sync";
let id = "11111111-1111-4111-8111-111111111111";
const progress = (name = "Cloud") => ({ ...createInitialProgress(), name });
const remote = (revision = 1, name = "Cloud") => ({
  revision,
  progress: progress(name),
  updatedAt: null,
});
beforeEach(() => {
  localStorage.clear();
  id = crypto.randomUUID();
});

it("does not remount a protected script when replacing learning progress", async () => {
  const api = vi.fn(async (_path: string, options?: { body?: unknown }) => {
    const body = options?.body as { progress?: unknown } | undefined;
    return body?.progress
      ? { revision: 2, progress: body.progress, updatedAt: null }
      : remote();
  });
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const protect = (event: Event) => event.preventDefault();
  window.addEventListener("lingoquest:before-leave-scripts", protect);
  try {
    await expect(sync.change(progress("Guest import"), true)).rejects.toThrow(
      "讲稿",
    );
    sync.useCloud();
    expect(sync.state.epoch).toBe(0);
    expect(sync.state.progress?.name).toBe("Cloud");
    expect(sync.state.status).toBe("conflict");
  } finally {
    window.removeEventListener("lingoquest:before-leave-scripts", protect);
    sync.dispose();
  }
});

it("checks script protection again after an asynchronous backup restore", async () => {
  let resolve!: (value: unknown) => void;
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const work = sync.restore("snapshot");
  const protect = (event: Event) => event.preventDefault();
  window.addEventListener("lingoquest:before-leave-scripts", protect);
  try {
    resolve(remote(2, "Restored"));
    await expect(work).rejects.toThrow("讲稿");
    expect(sync.state.epoch).toBe(0);
    expect(sync.state.progress?.name).toBe("Cloud");
    expect(sync.state.remote?.progress?.name).toBe("Restored");
    expect(sync.state.status).toBe("conflict");
  } finally {
    window.removeEventListener("lingoquest:before-leave-scripts", protect);
  }
  sync.useCloud();
  expect(sync.state.epoch).toBe(1);
  expect(sync.state.progress?.name).toBe("Restored");
  sync.dispose();
});

it("does not request a cloud restore while a script capture is protected", async () => {
  const api = vi.fn().mockResolvedValue(remote());
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const protect = (event: Event) => event.preventDefault();
  window.addEventListener("lingoquest:before-leave-scripts", protect);
  try {
    await expect(sync.restore("snapshot")).rejects.toThrow("讲稿");
    expect(api).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener("lingoquest:before-leave-scripts", protect);
    sync.dispose();
  }
});
it("loads cloud without touching guest progress", async () => {
  const api = vi.fn().mockResolvedValue(remote());
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  expect(sync.state.progress?.name).toBe("Cloud");
  expect(localStorage.getItem(getProfileStorageKey())).toBeNull();
  sync.dispose();
});
it("does not accept a delayed response after dispose", async () => {
  let resolve!: (v: unknown) => void;
  const api = vi.fn(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const sync = new CloudSync(id, api, vi.fn());
  const work = sync.initialize();
  sync.dispose();
  resolve(remote());
  await work;
  expect(
    localStorage.getItem(getProfileStorageKey(`account-${id}`)),
  ).toBeNull();
});
it("keeps offline local changes and retries against their known revision", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(remote(2, "Local"));
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.change(progress("Local"));
  expect(hasPendingAccountDraft(id)).toBe(true);
  expect(sync.state.status).toBe("offline");
  await sync.retry();
  expect(hasPendingAccountDraft(id)).toBe(false);
  expect(api.mock.calls[2]?.[1]).toMatchObject({
    body: { expectedRevision: 1 },
  });
  sync.dispose();
});
it("preserves both versions on conflict until an explicit choice", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce(
      Object.assign(new Error("conflict"), { status: 409 }),
    )
    .mockResolvedValueOnce(remote(2, "Other"));
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.change(progress("Local"));
  expect(sync.state.status).toBe("conflict");
  expect(sync.state.progress?.name).toBe("Local");
  expect(sync.state.remote?.progress?.name).toBe("Other");
  sync.useCloud();
  expect(sync.state.progress?.name).toBe("Other");
  expect(hasPendingAccountDraft(id)).toBe(false);
  sync.dispose();
});
it("detects a retained draft against a changed cloud on reload", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce(new Error("offline"));
  const first = new CloudSync(id, api, vi.fn());
  await first.initialize();
  await first.change(progress("Draft"));
  first.dispose();
  const second = new CloudSync(
    id,
    vi.fn().mockResolvedValue(remote(3, "Elsewhere")),
    vi.fn(),
  );
  await second.initialize();
  expect(second.state.status).toBe("conflict");
  expect(second.state.progress?.name).toBe("Draft");
  second.dispose();
});
it("creates an empty cloud account without importing guest data", async () => {
  localStorage.setItem(
    getProfileStorageKey(),
    JSON.stringify(progress("Guest")),
  );
  const api = vi
    .fn()
    .mockResolvedValueOnce({ revision: 0, progress: null, updatedAt: null })
    .mockImplementationOnce((_path, opts) =>
      Promise.resolve({
        revision: 1,
        progress: opts.body.progress,
        updatedAt: null,
      }),
    );
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  expect(sync.state.progress?.name).not.toBe("Guest");
  expect(sync.state.status).toBe("ready");
  sync.dispose();
});
it("uploads retained draft when cloud is still at the known base", async () => {
  const first = new CloudSync(
    id,
    vi
      .fn()
      .mockResolvedValueOnce(remote())
      .mockRejectedValueOnce(new Error("offline")),
    vi.fn(),
  );
  await first.initialize();
  await first.change(progress("Draft"));
  first.dispose();
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockResolvedValueOnce(remote(2, "Draft"));
  const second = new CloudSync(id, api, vi.fn());
  await second.initialize();
  expect(second.state.status).toBe("ready");
  expect(second.state.progress?.name).toBe("Draft");
  second.dispose();
});
it("uploads explicit local choice using the conflict revision", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce({ status: 409 })
    .mockResolvedValueOnce(remote(2, "Other"))
    .mockResolvedValueOnce(remote(3, "Local"));
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.change(progress("Local"));
  await sync.useLocal();
  expect(api.mock.calls[3]?.[1]).toMatchObject({
    body: { expectedRevision: 2 },
  });
  expect(sync.state.status).toBe("ready");
  sync.dispose();
});
it("queues edits made while an upload is in flight", async () => {
  let finish!: (value: unknown) => void;
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(remote(3, "Newest"));
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const pending = sync.change(progress("First"));
  await sync.change(progress("Newest"));
  finish(remote(2, "First"));
  await pending;
  expect(api).toHaveBeenCalledTimes(3);
  expect(sync.state.progress?.name).toBe("Newest");
  expect(hasPendingAccountDraft(id)).toBe(false);
  sync.dispose();
});
it("restores snapshots only after current edits have synced", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockResolvedValueOnce(remote(2, "Restored"));
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.restore("snapshot");
  expect(sync.state.progress?.name).toBe("Restored");
  expect(sync.state.epoch).toBe(1);
  sync.unsaved(progress("Unsaved"));
  expect(hasPendingAccountDraft(id)).toBe(true);
  await expect(sync.restore("snapshot")).rejects.toThrow("未同步");
  sync.dispose();
});
it("keeps in-memory drafts when browser writes fail", async () => {
  const sync = new CloudSync(id, vi.fn().mockResolvedValue(remote()), vi.fn());
  await sync.initialize();
  const fail = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  await sync.change(progress("Emergency"));
  expect(sync.state.status).toBe("offline");
  expect(hasPendingAccountDraft(id)).toBe(true);
  sync.useCloud();
  expect(sync.state.error).toContain("本机保存失败");
  fail.mockRestore();
  sync.dispose();
});
it("reports initialization and conflict-fetch failures without replacing data", async () => {
  const invalid = new CloudSync(
    id,
    vi.fn().mockResolvedValue({ revision: -1 }),
    vi.fn(),
  );
  await invalid.initialize();
  expect(invalid.state.status).toBe("error");
  invalid.dispose();
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockRejectedValueOnce({ status: 409 })
    .mockRejectedValueOnce("offline");
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.change(progress("Local"));
  expect(sync.state.status).toBe("offline");
  expect(sync.state.progress?.name).toBe("Local");
  sync.dispose();
});
it("does not apply a pending write or restore after account unmount", async () => {
  let finish!: (value: unknown) => void;
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const work = sync.change(progress("Pending"));
  await waitForCall(api, 2);
  sync.dispose();
  finish(remote(2, "Pending"));
  await work;
  expect(
    JSON.parse(localStorage.getItem(`lingoquest.account.${id}.cloud`)!)
      .revision,
  ).toBe(1);
  await sync.change(progress("Late"));
  sync.useCloud();
  await sync.useLocal();
});
it("preserves a new local edit arriving during snapshot restoration", async () => {
  let finish!: (value: unknown) => void;
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  const pending = sync.restore("old");
  sync.unsaved(progress("New local"));
  finish(remote(2, "Restored"));
  await pending;
  expect(sync.state.status).toBe("conflict");
  expect(sync.state.progress?.name).toBe("New local");
  expect(sync.state.remote?.progress?.name).toBe("Restored");
  sync.dispose();
});
it("recognizes local changes written by another tab", async () => {
  const sync = new CloudSync(id, vi.fn().mockResolvedValue(remote()), vi.fn());
  await sync.initialize();
  localStorage.setItem(
    getProfileStorageKey(`account-${id}`),
    JSON.stringify(progress("Other tab")),
  );
  expect(hasPendingAccountDraft(id)).toBe(true);
  sync.dispose();
});
it("keeps failed in-memory saves exportable while account settings replace the learning view", async () => {
  const first = new CloudSync(id, vi.fn().mockResolvedValue(remote()), vi.fn());
  await first.initialize();
  first.unsaved(progress("Emergency"));
  first.dispose();
  expect(hasPendingAccountDraft(id)).toBe(true);
  const second = new CloudSync(
    id,
    vi
      .fn()
      .mockResolvedValueOnce(remote())
      .mockRejectedValueOnce(new Error("offline")),
    vi.fn(),
  );
  await second.initialize();
  expect(second.state.progress?.name).toBe("Emergency");
  expect(hasPendingAccountDraft(id)).toBe(true);
  second.dispose();
});
it("retains the original cloud revision for in-memory drafts across settings navigation", async () => {
  const first = new CloudSync(id, vi.fn().mockResolvedValue(remote()), vi.fn());
  await first.initialize();
  first.unsaved(progress("Memory draft"));
  first.dispose();
  localStorage.setItem(
    `lingoquest.account.${id}.cloud`,
    JSON.stringify({ revision: 2, ack: JSON.stringify(persisted()) }),
  );
  function persisted() {
    return progress("Other device");
  }
  const second = new CloudSync(
    id,
    vi.fn().mockResolvedValue(remote(2, "Other device")),
    vi.fn(),
  );
  await second.initialize();
  expect(second.state.status).toBe("conflict");
  expect(second.state.progress?.name).toBe("Memory draft");
  second.dispose();
});
function mutableCloud() {
  let cloud = remote(1, "Old disk");
  const api = vi.fn(
    async (_path: string, options?: { method?: string; body?: unknown }) => {
      if (options?.method === "PUT") {
        const body = options.body as {
          expectedRevision: number;
          progress: ReturnType<typeof progress>;
        };
        if (body.expectedRevision !== cloud.revision) throw { status: 409 };
        cloud = {
          revision: cloud.revision + 1,
          progress: body.progress,
          updatedAt: null,
        };
      }
      return cloud;
    },
  );
  return { api, current: () => cloud };
}
it.each(["unsaved", "failed persist"] as const)(
  "persists a %s memory draft before acknowledging it and never replays old disk after a full reload",
  async (source) => {
    const cloud = mutableCloud();
    const first = new CloudSync(id, cloud.api, vi.fn());
    await first.initialize();
    const latest = progress("New learned data");
    if (source === "unsaved") first.unsaved(latest);
    else {
      const fail = vi
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
          throw new Error("quota");
        });
      await first.change(latest);
      fail.mockRestore();
    }
    await first.retry();
    expect(cloud.current().progress.name).toBe("New learned data");
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
        .name,
    ).toBe("New learned data");
    expect(hasPendingAccountDraft(id)).toBe(false);
    first.dispose();
    vi.resetModules();
    const { CloudSync: ReloadedCloudSync } = await import("./cloud-sync");
    const second = new ReloadedCloudSync(id, cloud.api, vi.fn());
    await second.initialize();
    expect(second.state.progress?.name).toBe("New learned data");
    expect(cloud.current().progress.name).toBe("New learned data");
    expect(
      cloud.api.mock.calls.filter(([, options]) => options?.method === "PUT"),
    ).toHaveLength(1);
    second.dispose();
  },
);
it("keeps an unpersistable draft pending and leaves durable acknowledgment unchanged", async () => {
  const cloud = mutableCloud();
  const sync = new CloudSync(id, cloud.api, vi.fn());
  await sync.initialize();
  const before = localStorage.getItem(`lingoquest.account.${id}.cloud`);
  sync.unsaved(progress("Cannot persist"));
  const fail = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  await sync.retry();
  fail.mockRestore();
  expect(sync.state.status).toBe("offline");
  expect(hasPendingAccountDraft(id)).toBe(true);
  expect(localStorage.getItem(`lingoquest.account.${id}.cloud`)).toBe(before);
  expect(cloud.current().revision).toBe(1);
  sync.dispose();
});
it("does not overwrite another tab disk change when retrying an in-memory draft", async () => {
  const cloud = mutableCloud();
  const sync = new CloudSync(id, cloud.api, vi.fn());
  await sync.initialize();
  sync.unsaved(progress("Memory draft"));
  localStorage.setItem(
    getProfileStorageKey(`account-${id}`),
    JSON.stringify(progress("Other tab saved")),
  );
  await sync.retry();
  expect(
    JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
      .name,
  ).toBe("Other tab saved");
  expect(sync.state.progress?.name).toBe("Memory draft");
  expect(hasPendingAccountDraft(id)).toBe(true);
  expect(cloud.current().revision).toBe(1);
  expect(sync.state.status).not.toBe("ready");
  sync.dispose();
});
it("persists a newer memory edit after an earlier upload without replacing it with the uploaded version", async () => {
  let finish!: (value: unknown) => void;
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote(1, "Old disk"))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(remote(3, "Newest memory"));
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  sync.unsaved(progress("First memory"));
  const uploading = sync.retry();
  await waitForCall(api, 2);
  sync.unsaved(progress("Newest memory"));
  finish(remote(2, "First memory"));
  await uploading;
  expect(sync.state.progress?.name).toBe("Newest memory");
  expect(
    JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
      .name,
  ).toBe("Newest memory");
  expect(
    JSON.parse(localStorage.getItem(`lingoquest.account.${id}.cloud`)!)
      .revision,
  ).toBe(3);
  expect(hasPendingAccountDraft(id)).toBe(false);
  sync.dispose();
});
async function waitForCall(api: ReturnType<typeof vi.fn>, count: number) {
  for (let step = 0; step < 20 && api.mock.calls.length < count; step++)
    await Promise.resolve();
  expect(api.mock.calls.length).toBe(count);
}
it("never replaces a newer cross-tab disk value when an upload completes", async () => {
  let finish!: (value: unknown) => void;
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote(1, "Old disk"))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  sync.unsaved(progress("Uploaded draft"));
  const uploading = sync.retry();
  await waitForCall(api, 2);
  localStorage.setItem(
    getProfileStorageKey(`account-${id}`),
    JSON.stringify(progress("Other tab new")),
  );
  finish(remote(2, "Uploaded draft"));
  await uploading;
  expect(
    JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
      .name,
  ).toBe("Other tab new");
  expect(hasPendingAccountDraft(id)).toBe(true);
  sync.dispose();
});
it("checks the expected disk inside the shared profile lock and leaves both drafts intact", async () => {
  const cloud = mutableCloud();
  const sync = new CloudSync(id, cloud.api, vi.fn());
  await sync.initialize();
  sync.unsaved(progress("Memory draft"));
  const previous = Object.getOwnPropertyDescriptor(navigator, "locks");
  let commit!: () => void;
  const request = vi.fn(
    (_name: string, callback: () => unknown) =>
      new Promise((resolve, reject) => {
        commit = () => {
          try {
            resolve(callback());
          } catch (error) {
            reject(error);
          }
        };
      }),
  );
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request },
  });
  try {
    const retry = sync.retry();
    localStorage.setItem(
      getProfileStorageKey(`account-${id}`),
      JSON.stringify(progress("Other locked writer")),
    );
    commit();
    await retry;
    expect(request).toHaveBeenCalledWith(
      `lingoquest-progress:account-${id}`,
      expect.any(Function),
    );
    expect(sync.state.status).toBe("offline");
    expect(sync.state.progress?.name).toBe("Memory draft");
    expect(
      JSON.parse(localStorage.getItem(getProfileStorageKey(`account-${id}`))!)
        .name,
    ).toBe("Other locked writer");
    expect(cloud.current().revision).toBe(1);
  } finally {
    if (previous) Object.defineProperty(navigator, "locks", previous);
    else Reflect.deleteProperty(navigator, "locks");
    sync.dispose();
  }
});

it("sends exact canonical records, including drafts recovered from memory", async () => {
  const cloud = mutableCloud();
  const sync = new CloudSync(id, cloud.api, vi.fn());
  await sync.initialize();
  sync.unsaved({
    ...progress("  Trimmed  "),
    starter: { entries: {}, days: [] },
  });
  await sync.retry();
  expect(cloud.api.mock.calls[1][1]?.body).toEqual({
    expectedRevision: 1,
    requireExact: true,
    knows: KNOWN_FIELDS,
    progress: { ...progress("Trimmed"), starter: { entries: {}, days: [] } },
  });
  expect(hasPendingAccountDraft(id)).toBe(false);
  sync.dispose();
});
it("does not replay a legacy draft over a newer schema at the same revision", async () => {
  const legacy = new CloudSync(
    id,
    vi.fn().mockResolvedValue(remote()),
    vi.fn(),
  );
  await legacy.initialize();
  legacy.dispose();
  localStorage.setItem(
    getProfileStorageKey(`account-${id}`),
    JSON.stringify(progress("Local draft")),
  );
  const starter = { entries: { work: { choice: 0 } }, days: [] };
  const api = vi.fn().mockResolvedValue({
    ...remote(),
    progress: { ...progress(), starter },
  });
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.retry();
  expect(api).toHaveBeenCalledTimes(1);
  expect(sync.state.status).toBe("conflict");
  expect(sync.state.error).toContain("导出草稿");
  expect(sync.state.progress?.name).toBe("Local draft");
  expect(sync.state.remote?.progress?.starter).toEqual(starter);
  expect(sync.useCloud()).toBe(true);
  expect(hasPendingAccountDraft(id)).toBe(false);
  sync.dispose();
});
it("keeps an unsupported exact write offline instead of suggesting a revision conflict", async () => {
  const api = vi.fn().mockResolvedValueOnce(remote()).mockRejectedValueOnce({
    status: 409,
    code: "PROGRESS_UNSUPPORTED",
  });
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.change(progress("Draft"));
  expect(api).toHaveBeenCalledTimes(2);
  expect(sync.state.status).toBe("offline");
  expect(sync.state.error).toContain("服务更新");
  expect(hasPendingAccountDraft(id)).toBe(true);
  sync.dispose();
});
it("keeps a recoverable draft and stops on an older server that drops a section", async () => {
  const latest = {
    ...progress(),
    starter: {
      days: ["2026-12-12"],
      entries: { work: { choice: 0, finished: "2026-12-12" } },
    },
  };
  const api = vi
    .fn()
    .mockResolvedValueOnce(remote())
    .mockResolvedValueOnce(remote(2))
    .mockResolvedValueOnce({ ...remote(3), progress: latest });
  const sync = new CloudSync(id, api, vi.fn());
  await sync.initialize();
  await sync.change(latest);
  expect(api).toHaveBeenCalledTimes(2);
  expect(sync.state.error).toContain("未完整接收");
  expect(hasPendingAccountDraft(id)).toBe(true);
  await sync.retry();
  expect(sync.state.status).toBe("ready");
  expect(hasPendingAccountDraft(id)).toBe(false);
});

it("tries again by itself when the first request after a lost connection fails too", async () => {
  vi.useFakeTimers();
  let down = 0;
  let status: number | undefined;
  const api = vi.fn(async (_path: string, options?: { body?: unknown }) => {
    if (down > 0) {
      down -= 1;
      throw Object.assign(new Error("无法连接"), { status });
    }
    const body = options?.body as { progress?: unknown } | undefined;
    return body?.progress
      ? { revision: 2, progress: body.progress, updatedAt: null }
      : remote();
  });
  const sync = new CloudSync(id, api, vi.fn());
  try {
    down = 1;
    await sync.initialize();
    expect(sync.state.status).toBe("error");
    await vi.advanceTimersByTimeAsync(3000);
    expect(sync.state.status).toBe("ready");
    down = 2;
    await sync.change(progress("Written offline"));
    expect(sync.state.status).toBe("offline");
    await vi.advanceTimersByTimeAsync(3000);
    expect(sync.state.status).toBe("offline");
    await vi.advanceTimersByTimeAsync(6000);
    expect(sync.state.status).toBe("ready");
    expect(hasPendingAccountDraft(id)).toBe(false);
    // Signed out: waiting does not help, so nothing is repeated.
    down = 1;
    status = 401;
    await sync.change(progress("Signed out"));
    const calls = api.mock.calls.length;
    await vi.advanceTimersByTimeAsync(300_000);
    expect(api.mock.calls.length).toBe(calls);
  } finally {
    sync.dispose();
    vi.useRealTimers();
  }
});
