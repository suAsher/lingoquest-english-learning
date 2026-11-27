import { useEffect, useRef, useState } from "react";
import { Download, Headphones, RefreshCw, Trash2 } from "lucide-react";
import { recordingFilename } from "../components/SpeakingRecorder";
import {
  deleteRecording,
  getRecording,
  getRecordingUsage,
  listRecordings,
  type RecordingSummary,
  type RecordingUsage,
} from "./storage";
import "./recordings.css";

const megabytes = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);
const message = (error: unknown) =>
  error instanceof Error ? error.message : "录音暂时无法读取，请重试。";

function RecordingItem({
  row,
  suspended,
  onDeleted,
  notify,
}: {
  row: RecordingSummary;
  suspended: boolean;
  onDeleted: () => void;
  notify: (text: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = useRef(new Set<string>());
  const mounted = useRef(true);
  const locked = useRef(false);
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      player.current?.pause();
      for (const objectUrl of urls.current) URL.revokeObjectURL(objectUrl);
      urls.current.clear();
    };
  }, []);
  useEffect(() => {
    if (suspended) player.current?.pause();
  }, [suspended]);

  const act = async (operation: "listen" | "download" | "delete") => {
    if (locked.current || suspended) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      if (operation === "delete") {
        await deleteRecording(row.profileId, row.id);
        if (mounted.current) {
          notify("录音已从本机录音库删除。");
          onDeleted();
        }
        return;
      }
      const clip = await getRecording(row.profileId, row.id);
      if (!mounted.current) return;
      if (!clip) throw new Error("这条录音已不存在，请刷新录音库。");
      const objectUrl = URL.createObjectURL(clip.blob);
      urls.current.add(objectUrl);
      if (operation === "listen") {
        if (url) {
          URL.revokeObjectURL(url);
          urls.current.delete(url);
        }
        setUrl(objectUrl);
        return;
      }
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = recordingFilename(
        `${row.title}-${row.createdAt.slice(0, 10)}-${row.id.slice(0, 8)}`,
        row.mime,
      );
      document.body.append(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => {
          URL.revokeObjectURL(objectUrl);
          urls.current.delete(objectUrl);
        }, 1000);
      }
      notify("已发起录音下载，请确认文件已保存。学习 JSON 备份不包含音频。");
    } catch (failure) {
      if (mounted.current) setError(message(failure));
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <article
      className="recording-item"
      aria-label={`${row.title} ${row.createdAt}`}
    >
      <div className="recording-item-meta">
        <time dateTime={row.createdAt}>
          {new Date(row.createdAt).toLocaleString("zh-CN", {
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </time>
        <span>{megabytes(row.bytes)} MB · 自主录音</span>
      </div>
      <p>{row.prompt}</p>
      {url && (
        <audio
          ref={player}
          controls
          src={url}
          aria-label={`回听${row.title}录音`}
          onPlay={(event) => {
            if (suspended || document.hidden) {
              event.currentTarget.pause();
              return;
            }
            event.currentTarget
              .closest(".recording-library")
              ?.querySelectorAll("audio")
              .forEach((audio) => {
                if (audio !== event.currentTarget) audio.pause();
              });
          }}
          onError={() =>
            setError("当前设备无法播放此音频格式，可下载后尝试播放。")
          }
        />
      )}
      <div className="recording-item-actions">
        {!url && (
          <button
            className="secondary-button"
            disabled={busy || suspended}
            onClick={() => void act("listen")}
          >
            <Headphones size={16} />
            回听录音
          </button>
        )}
        <button
          className="text-button"
          disabled={busy || suspended}
          onClick={() => void act("download")}
        >
          <Download size={16} />
          下载录音
        </button>
        {!confirmDelete && (
          <button
            className="text-button"
            disabled={busy || suspended}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={16} />
            删除录音
          </button>
        )}
      </div>
      {confirmDelete && (
        <div className="recording-delete-confirm">
          <p>删除后无法恢复。需要保留时，请先下载副本。</p>
          <button
            className="secondary-button"
            disabled={busy || suspended}
            onClick={() => void act("delete")}
          >
            确认删除录音
          </button>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => setConfirmDelete(false)}
          >
            取消删除
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="recording-error">
          {error}
        </p>
      )}
    </article>
  );
}

export default function RecordingLibrary({
  profileId,
  notify,
  suspended = false,
}: {
  profileId: string;
  notify: (message: string) => void;
  suspended?: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    profileId: string;
    rows: RecordingSummary[];
    usage: RecordingUsage;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const region = useRef<HTMLElement>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([listRecordings(profileId), getRecordingUsage(profileId)])
      .then(([rows, usage]) => {
        if (active) setResult({ profileId, rows, usage });
      })
      .catch((failure) => {
        if (active) setError(message(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profileId, revision]);
  useEffect(() => {
    const stop = () =>
      region.current
        ?.querySelectorAll("audio")
        .forEach((audio) => audio.pause());
    const hidden = () => {
      if (document.hidden) stop();
    };
    const changed = () => setRevision((value) => value + 1);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    window.addEventListener("lingoquest:prepare-update", stop);
    window.addEventListener("lingoquest:recordings-changed", changed);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("lingoquest:prepare-update", stop);
      window.removeEventListener("lingoquest:recordings-changed", changed);
    };
  }, []);
  const current = result?.profileId === profileId ? result : null;
  const groups = [...new Set(current?.rows.map((row) => row.taskId) ?? [])];
  return (
    <section ref={region} className="recording-library" aria-label="本机录音库">
      <header className="recording-library-heading">
        <div>
          <h2>本机录音库</h2>
          <p>听听自己第一次与重练后的表达。</p>
        </div>
        <button
          className="text-button"
          aria-label="刷新录音库"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw size={17} />
          刷新
        </button>
      </header>
      <p className="recording-privacy">
        仅保存在当前设备，按学习档案分开。不上传、不自动评分。清除浏览器数据会移除录音，重要样本请下载；学习
        JSON 备份不包含音频。
      </p>
      {current && (
        <p className="recording-usage">
          本档案 {current.usage.count} 条 ·{" "}
          {megabytes(current.usage.profileBytes)} MB；本机全部档案共用{" "}
          {megabytes(current.usage.totalBytes)} /{" "}
          {megabytes(current.usage.limitBytes)} MB。不会自动删除旧录音。
        </p>
      )}
      {loading && <p role="status">正在读取本机录音…</p>}
      {error && (
        <p role="alert" className="recording-error">
          {error}
        </p>
      )}
      {!loading && !error && current?.rows.length === 0 && (
        <p className="recording-empty">
          还没有保存录音。在开口练习中录好后，点“保存到本机录音库”。
        </p>
      )}
      {groups.map((taskId) => {
        const rows = current!.rows.filter((row) => row.taskId === taskId);
        return (
          <section
            key={`${profileId}:${taskId}`}
            className="recording-group"
            aria-label={rows[0].title}
          >
            <h3>
              {rows[0].title}
              <span>{rows.length} 次留声</span>
            </h3>
            {rows.map((row) => (
              <RecordingItem
                key={row.id}
                row={row}
                suspended={suspended}
                notify={notify}
                onDeleted={() => setRevision((value) => value + 1)}
              />
            ))}
          </section>
        );
      })}
    </section>
  );
}
