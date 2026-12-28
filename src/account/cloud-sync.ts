import { createInitialProgress } from "../learning/engine";
import {
  KNOWN_FIELDS,
  getProfileStorageKey,
  getProfileLockName,
  SaveConflictError,
  parseProgress,
  serializeProgress,
} from "../learning/storage";
import type { Progress } from "../learning/types";
import { canLeaveScripts } from "../learning/leave-scripts";
export type CloudApi = (
  path: string,
  options?: { method?: string; body?: unknown },
) => Promise<any>;
export interface CloudVersion {
  revision: number;
  progress: Progress | null;
  updatedAt: string | null;
}
export interface CloudState {
  status: "loading" | "ready" | "saving" | "offline" | "conflict" | "error";
  progress: Progress | null;
  remote: CloudVersion | null;
  error: string | null;
  epoch: number;
}
interface Metadata {
  revision: number;
  ack: string | null;
}
const metadataKey = (id: string) => `lingoquest.account.${id}.cloud`;
const storageKey = (id: string) => getProfileStorageKey(`account-${id}`);
interface MemoryDraft {
  progress: Progress;
  base: Metadata;
  expectedDisk: string | null | undefined;
}
const liveDrafts = new Map<string, MemoryDraft>();
function metadata(id: string): Metadata {
  try {
    const raw = JSON.parse(localStorage.getItem(metadataKey(id)) ?? "null");
    if (
      Number.isSafeInteger(raw?.revision) &&
      raw.revision >= 0 &&
      (typeof raw.ack === "string" || raw.ack === null)
    )
      return raw;
  } catch {
    /* Unknown metadata is treated as unacknowledged. */
  }
  return { revision: 0, ack: null };
}
export function accountDraft(id: string): Progress | null {
  const live = liveDrafts.get(id);
  if (live) return live.progress;
  const raw = localStorage.getItem(storageKey(id));
  return raw ? parseProgress(raw) : null;
}
export function hasPendingAccountDraft(id: string): boolean {
  try {
    const draft = accountDraft(id);
    return !!draft && serializeProgress(draft) !== metadata(id).ack;
  } catch {
    return true;
  }
}
export function downloadProgress(progress: Progress, filename: string) {
  const url = URL.createObjectURL(
    new Blob([serializeProgress(progress)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
export function downloadAccountDraft(id: string) {
  const draft = accountDraft(id);
  if (draft) downloadProgress(draft, `lingoquest-account-${id}.json`);
}
function version(value: CloudVersion): CloudVersion {
  if (!value || !Number.isSafeInteger(value.revision) || value.revision < 0)
    throw new Error("云端记录格式无效。");
  return {
    ...value,
    progress: value.progress
      ? parseProgress(JSON.stringify(value.progress))
      : null,
  };
}
export class CloudSync {
  state: CloudState = {
    status: "loading",
    progress: null,
    remote: null,
    error: null,
    epoch: 0,
  };
  private disposed = false;
  private sending = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private base: Metadata;
  private expectedDisk: string | null | undefined;
  constructor(
    readonly id: string,
    private api: CloudApi,
    private notify: (state: CloudState) => void,
  ) {
    const memory = liveDrafts.get(id);
    this.base = memory?.base ?? metadata(id);
    this.expectedDisk = memory?.expectedDisk;
  }
  private publish(patch: Partial<CloudState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.notify(this.state);
    window.dispatchEvent(
      new CustomEvent("lingoquest:cloud-status", {
        detail: { userId: this.id, pending: hasPendingAccountDraft(this.id) },
      }),
    );
  }
  private persist(progress: Progress) {
    const key = storageKey(this.id);
    const serialized = serializeProgress(progress);
    const current = localStorage.getItem(key);
    if (
      current !== serialized &&
      this.expectedDisk !== undefined &&
      current !== this.expectedDisk
    )
      throw new SaveConflictError();
    if (current !== serialized) localStorage.setItem(key, serialized);
    this.expectedDisk = serialized;
    liveDrafts.delete(this.id);
  }
  private async persistCurrentDraft(): Promise<Progress | null> {
    const commit = () => {
      if (this.disposed || !this.state.progress) return null;
      const progress = this.state.progress;
      const before = this.expectedDisk;
      this.persist(progress);
      if (before !== this.expectedDisk)
        window.dispatchEvent(
          new CustomEvent("lingoquest:progress-recovered", {
            detail: { profileId: `account-${this.id}`, progress },
          }),
        );
      return progress;
    };
    if (navigator.locks?.request)
      return navigator.locks.request(
        getProfileLockName(`account-${this.id}`),
        commit,
      );
    return commit();
  }
  private rememberDraft(progress: Progress) {
    liveDrafts.set(this.id, {
      progress,
      base: this.base,
      expectedDisk: this.expectedDisk,
    });
  }
  private acknowledge(remote: CloudVersion) {
    const next = {
      revision: remote.revision,
      ack: remote.progress ? serializeProgress(remote.progress) : null,
    };
    localStorage.setItem(metadataKey(this.id), JSON.stringify(next));
    this.base = next;
  }
  /**
   * The browser says "online" once, and the first request after it often still fails. Tries
   * again after 3 s, 6 s and so on up to 2 min, but only for failures that waiting can cure.
   */
  private later(error: unknown) {
    const { status } = (error ?? {}) as { status?: number };
    if (this.disposed || (status && status < 500 && status !== 429)) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () =>
        void (this.state.status === "error" ? this.initialize() : this.retry()),
      Math.min(120, 3 * 2 ** this.failures) * 1000,
    );
    this.failures += 1;
  }
  async initialize() {
    try {
      const remote = version(await this.api("/api/me/progress"));
      if (this.disposed) return;
      this.failures = 0;
      if (this.expectedDisk === undefined)
        this.expectedDisk = localStorage.getItem(storageKey(this.id));
      const local = accountDraft(this.id);
      const dirty = local && serializeProgress(local) !== this.base.ack;
      if (dirty) {
        // A legacy tab may have acknowledged only part of this same revision.
        // Do not silently replay its stripped draft after the user upgrades.
        const sameRevision = remote.revision === this.base.revision;
        const sameBase =
          sameRevision &&
          this.base.ack ===
            (remote.progress ? serializeProgress(remote.progress) : null);
        this.publish({
          progress: local,
          remote,
          status: sameBase ? "ready" : "conflict",
          error:
            sameRevision && !sameBase
              ? "本机草稿来自旧版，可能缺少云端记录。请先导出草稿，再选择保留的版本。"
              : null,
        });
        if (sameBase) await this.retry();
      } else {
        const progress = remote.progress ?? createInitialProgress();
        this.persist(progress);
        this.acknowledge(remote);
        this.publish({ progress, remote, status: "ready" });
        if (!remote.progress) await this.retry();
      }
    } catch (error) {
      this.publish({
        status: "error",
        error:
          error instanceof Error
            ? error.message
            : "无法加载账号进度，请联网重试。",
      });
      this.later(error);
    }
  }
  async change(progress: Progress, reload = false) {
    if (this.disposed) return;
    if (reload && !canLeaveScripts())
      throw new Error("请先保存或处理当前讲稿，再导入学习记录。");
    const normalized = parseProgress(JSON.stringify(progress));
    try {
      this.persist(normalized);
      this.publish({
        progress: normalized,
        error: null,
        epoch: this.state.epoch + (reload ? 1 : 0),
      });
    } catch {
      this.rememberDraft(normalized);
      this.publish({
        progress: normalized,
        status: "offline",
        error: "本机存储不可用，请立即导出备份。",
      });
      return;
    }
    if (this.state.status !== "conflict") await this.retry();
  }
  unsaved(progress: Progress) {
    this.rememberDraft(progress);
    this.publish({
      progress,
      status: "offline",
      error: "本机尚未保存，请先导出备份或重试保存。",
    });
  }
  async retry() {
    if (
      this.disposed ||
      this.sending ||
      !this.state.progress ||
      this.state.status === "conflict"
    )
      return;
    this.sending = true;
    try {
      while (
        !this.disposed &&
        this.state.progress &&
        serializeProgress(this.state.progress) !== this.base.ack
      ) {
        // Disk and its acknowledged cloud base must advance in that order.
        // A reload must never mistake an older disk value for a new draft.
        const progress = await this.persistCurrentDraft();
        if (!progress || this.disposed) return;
        const sent = serializeProgress(progress);
        this.publish({ status: "saving", error: null });
        const remote = version(
          await this.api("/api/me/progress", {
            method: "PUT",
            body: {
              expectedRevision: this.base.revision,
              requireExact: true,
              knows: KNOWN_FIELDS,
              progress: JSON.parse(sent),
            },
          }),
        );
        if (this.disposed) return;
        this.acknowledge(remote);
        // Compare to the exact revision sent. A newer local change is still queued.
        // A server with an older schema may return 200 while stripping newer records.
        if (this.base.ack !== sent) {
          this.publish({
            remote,
            status: "offline",
            error:
              "云端未完整接收这次学习记录。本机草稿已保留，请在服务更新后重试。",
          });
          return;
        }
        this.publish({ remote });
      }
      this.publish({ status: "ready", error: null });
      this.failures = 0;
      clearTimeout(this.timer);
    } catch (error) {
      if (this.disposed) return;
      if ((error as { code?: string }).code === "PROGRESS_UNSUPPORTED") {
        this.publish({
          status: "offline",
          error: "云端暂不支持完整记录。本机草稿已保留，请在服务更新后重试。",
        });
      } else if ((error as { status?: number }).status === 409) {
        try {
          const remote = version(await this.api("/api/me/progress"));
          this.publish({
            status: "conflict",
            remote,
            error: "另一个设备已更新云端。请选择要保留的版本。",
          });
        } catch {
          this.publish({
            status: "offline",
            error: "无法读取冲突版本，请联网重试。",
          });
        }
      } else {
        this.publish({
          status: "offline",
          error:
            error instanceof Error
              ? error.message
              : "网络不可用；本机学习记录已保留。",
        });
        this.later(error);
      }
    } finally {
      this.sending = false;
    }
  }
  useCloud() {
    if (this.disposed || !this.state.remote) return false;
    if (!canLeaveScripts()) {
      this.publish({
        status: "conflict",
        error:
          "当前讲稿尚有未保留内容。云端结果已保留，请处理讲稿后再选择使用云端版本。",
      });
      return false;
    }
    try {
      const remote = this.state.remote;
      const progress = remote.progress ?? createInitialProgress();
      this.persist(progress);
      this.acknowledge(remote);
      this.publish({
        progress,
        status: "ready",
        error: null,
        epoch: this.state.epoch + 1,
      });
      return true;
    } catch {
      if (this.state.progress) this.rememberDraft(this.state.progress);
      this.publish({ error: "本机保存失败，未切换版本；请先导出备份。" });
      return false;
    }
  }
  async useLocal() {
    if (this.disposed || !this.state.remote) return;
    this.base = { ...this.base, revision: this.state.remote.revision };
    this.publish({ status: "ready" });
    await this.retry();
  }
  async restore(snapshotId: string) {
    if (!canLeaveScripts())
      throw new Error("请先保存或处理当前讲稿，再恢复学习备份。");
    if (hasPendingAccountDraft(this.id))
      throw new Error("请先同步或导出并处理未同步记录。");
    const previous = this.state.progress
      ? serializeProgress(this.state.progress)
      : null;
    const revision = this.base.revision;
    const remote = version(
      await this.api(
        `/api/me/snapshots/${encodeURIComponent(snapshotId)}/restore`,
        { method: "POST", body: { expectedRevision: this.base.revision } },
      ),
    );
    if (this.disposed) return;
    if (
      revision !== this.base.revision ||
      (this.state.progress &&
        serializeProgress(this.state.progress) !== previous)
    ) {
      this.publish({
        remote,
        status: "conflict",
        error: "恢复期间产生了新学习记录，请保留两份并选择版本。",
      });
      return;
    }
    this.publish({ remote });
    if (!this.useCloud())
      throw new Error(
        "云端恢复结果已保留，当前页面尚未切换。请处理讲稿或本机保存问题后，再选择使用云端版本。",
      );
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
  }
}
