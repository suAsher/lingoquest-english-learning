import "./cloud-learning.css";
import { useEffect, useRef, useState } from "react";
import App from "../App";
import { loadProfileDirectoryWithStatus } from "../learning/profiles";
import { loadProgressWithStatus } from "../learning/storage";
import type { Progress } from "../learning/types";
import { getLearningDays } from "../learning/learning-days";
import {
  CloudSync,
  downloadAccountDraft,
  downloadProgress,
  type CloudApi,
  type CloudState,
} from "./cloud-sync";
export { hasPendingAccountDraft, downloadAccountDraft } from "./cloud-sync";
const labels = {
  loading: "正在读取云进度",
  ready: "云端已同步",
  saving: "正在同步",
  offline: "本机草稿待同步",
  conflict: "云端版本冲突",
  error: "云进度暂不可用",
};
interface Snapshot {
  id: string;
  createdAt: string;
  bytes: number;
}
export function CloudLearning({
  user,
  api,
  onOpenAccount,
}: {
  user: { id: string };
  api: CloudApi;
  onOpenAccount: () => void;
}) {
  const [state, setState] = useState<CloudState>({
    status: "loading",
    progress: null,
    remote: null,
    error: null,
    epoch: 0,
  });
  const controller = useRef<CloudSync | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [downloaded, setDownloaded] = useState(false);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [guest, setGuest] = useState<{ id: string; progress: Progress } | null>(
    null,
  );
  // Offered once per account: a new (empty) account and guest records on this device.
  const offerKey = `lq-guest-import-offered-${user.id}`;
  const [offer, setOffer] = useState<{
    id: string;
    name: string;
    days: number;
    progress: Progress;
  } | null>(null);
  useEffect(() => {
    if (state.status !== "ready" || !state.progress) return;
    try {
      if (localStorage.getItem(offerKey)) return;
    } catch {
      return;
    }
    if (getLearningDays(state.progress).length > 0 || state.progress.xp > 0)
      return;
    const candidates = loadProfileDirectoryWithStatus()
      .profiles.filter((item) => !item.readError)
      .map((item) => {
        const loaded = loadProgressWithStatus(item.id);
        return loaded.error
          ? null
          : {
              id: item.id,
              name: item.name,
              days: getLearningDays(loaded.progress).length,
              progress: loaded.progress,
            };
      })
      .filter((item) => item && (item.days > 0 || item.progress.xp > 0))
      .sort((a, b) => b!.days - a!.days);
    if (candidates[0]) setOffer(candidates[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, user.id]);
  const closeOffer = () => {
    try {
      localStorage.setItem(offerKey, new Date().toISOString());
    } catch {
      /* the offer may show again next time; harmless */
    }
    setOffer(null);
  };
  const [sources, setSources] = useState<ReturnType<
    typeof loadProfileDirectoryWithStatus
  > | null>(null);
  useEffect(() => {
    const sync = new CloudSync(user.id, api, setState);
    controller.current = sync;
    void sync.initialize();
    const saved = (event: Event) => {
      const detail = (
        event as CustomEvent<{ profileId: string; progress: Progress }>
      ).detail;
      if (detail.profileId === `account-${user.id}`)
        void sync.change(detail.progress);
    };
    const unsaved = (event: Event) => {
      const detail = (
        event as CustomEvent<{ profileId: string; progress: Progress }>
      ).detail;
      if (detail.profileId === `account-${user.id}`)
        sync.unsaved(detail.progress);
    };
    const online = () => {
      if (sync.state.status === "error") void sync.initialize();
      else void sync.retry();
    };
    const leaving = (event: BeforeUnloadEvent) => {
      if (sync.state.status !== "ready") {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("lingoquest:progress-saved", saved);
    window.addEventListener("lingoquest:progress-unsaved", unsaved);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", leaving);
    return () => {
      sync.dispose();
      window.removeEventListener("lingoquest:progress-saved", saved);
      window.removeEventListener("lingoquest:progress-unsaved", unsaved);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [user.id, api]);
  const action = async (task: () => Promise<unknown>, importing = false) => {
    try {
      await task();
      setMessage(
        importing
          ? "已载入游客进度，同步状态见上方。讲稿和录音仍在本机。请到「我的 → 我的讲稿」选择要复制的游客讲稿。"
          : "操作已完成。",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败，请重试。");
    }
  };
  return (
    <>
      <aside className="account-cloud-panel" aria-label="云进度状态">
        {offer && (
          <section className="account-guest-import" aria-label="导入游客记录">
            <p>
              这台设备上有未登录时的学习记录（{offer.name}，学过 {offer.days}{" "}
              天）。要把它们带到这个账号里吗？
            </p>
            <div>
              <button
                className="primary-button"
                onClick={() =>
                  void action(async () => {
                    await controller.current?.change(offer.progress, true);
                    closeOffer();
                  }, true)
                }
              >
                导入到账号
              </button>
              <button onClick={closeOffer}>不用了</button>
            </div>
            <small>
              仅导入学习进度。游客讲稿请在「我的讲稿」中逐篇复制，原稿和录音留在本机。也可以稍后在「云备份与导入」里导入。
            </small>
          </section>
        )}
        <span role="status">{labels[state.status]}</span>{" "}
        <button onClick={onOpenAccount}>账号与会员</button>{" "}
        <button onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起云备份" : "云备份与导入"}
        </button>
        {state.error && <p role="alert">{state.error}</p>}
        {(state.status === "offline" || state.status === "error") && (
          <button
            onClick={() =>
              void (state.progress
                ? controller.current?.retry()
                : controller.current?.initialize())
            }
          >
            重试云同步
          </button>
        )}
        {state.progress && (
          <button
            onClick={() => {
              downloadAccountDraft(user.id);
              setDownloaded(true);
            }}
          >
            导出本机账号进度
          </button>
        )}
        {state.status === "conflict" && (
          <section aria-label="解决云进度冲突">
            <p>
              本机与云端均已保留。请先下载本机备份，再明确选择使用哪个版本。
            </p>
            <p>
              本机：{state.progress?.name} · {state.progress?.xp} XP；云端：
              {state.remote?.progress?.name} · {state.remote?.progress?.xp} XP
            </p>
            <button
              disabled={!downloaded}
              onClick={() => {
                if (controller.current?.useCloud()) setDownloaded(false);
              }}
            >
              使用云端版本
            </button>
            <button onClick={() => void controller.current?.useLocal()}>
              将本机版本同步到云端
            </button>
            {state.remote?.progress && (
              <button
                onClick={() =>
                  downloadProgress(
                    state.remote!.progress!,
                    "lingoquest-cloud-conflict.json",
                  )
                }
              >
                下载云端版本
              </button>
            )}
          </section>
        )}
        {expanded && (
          <section aria-label="云备份管理">
            <p>
              只同步学习 JSON；本机录音不会上传。历史备份受套餐数量和每账号 20
              MiB 空间限制。
            </p>
            <button
              onClick={() =>
                void action(async () => {
                  await api("/api/me/snapshots", { method: "POST" });
                  setSnapshots((await api("/api/me/snapshots")).items);
                })
              }
            >
              创建历史备份
            </button>
            <button
              onClick={() =>
                void action(async () =>
                  setSnapshots((await api("/api/me/snapshots")).items),
                )
              }
            >
              查看历史备份
            </button>
            <ul>
              {snapshots.map((item) => (
                <li key={item.id}>
                  {new Date(item.createdAt).toLocaleString()} · {item.bytes}{" "}
                  字节{" "}
                  <button
                    onClick={() =>
                      void action(async () => {
                        await controller.current?.restore(item.id);
                      })
                    }
                  >
                    恢复此备份
                  </button>
                </li>
              ))}
            </ul>
            <button
              onClick={() =>
                void action(async () => {
                  const report = await api("/api/me/report");
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(report, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "lingoquest-learning-report.json";
                  link.click();
                  URL.revokeObjectURL(url);
                })
              }
            >
              导出服务端报告（Pro）
            </button>
            <button
              onClick={() => setSources(loadProfileDirectoryWithStatus())}
            >
              选择本机游客档案导入
            </button>
            {sources && (
              <div>
                {sources.error && <p>{sources.error}</p>}
                {sources.profiles.map((item) => (
                  <button
                    key={item.id}
                    disabled={!!item.readError}
                    onClick={() => {
                      const loaded = loadProgressWithStatus(item.id);
                      if (!loaded.error)
                        setGuest({ id: item.id, progress: loaded.progress });
                    }}
                  >
                    预览 {item.name} · {item.xp} XP
                  </button>
                ))}
              </div>
            )}
            {guest && (
              <div>
                <p>
                  导入预览：{guest.progress.name}，学习{" "}
                  {getLearningDays(guest.progress).length} 天，
                  {guest.progress.xp} XP，完成{" "}
                  {guest.progress.completedLessons.length}{" "}
                  课。确认后替换当前账号进度。原游客档案、讲稿和录音留在本机。讲稿可在「我的讲稿」中逐篇复制。
                </p>
                <button
                  onClick={() =>
                    void action(async () => {
                      if (state.progress) downloadAccountDraft(user.id);
                      await controller.current?.change(guest.progress, true);
                      setGuest(null);
                      setSources(null);
                    }, true)
                  }
                >
                  确认导入所选游客档案
                </button>
                <button onClick={() => setGuest(null)}>取消导入</button>
              </div>
            )}
          </section>
        )}
        {message && (
          <p role="status">
            {message}{" "}
            <button type="button" onClick={() => setMessage("")}>
              知道了
            </button>
          </p>
        )}
      </aside>
      {state.progress ? (
        <App
          key={`${user.id}-${state.epoch}`}
          account={{
            profileId: `account-${user.id}`,
            onOpenAccount,
            scriptsApi: api,
          }}
        />
      ) : (
        <p>验证并加载云进度后即可学习。原游客档案仍保留在本机。</p>
      )}
    </>
  );
}
