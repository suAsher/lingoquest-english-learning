import { useEffect, useRef, useState } from "react";
import { getRecording } from "../recordings/storage";
import type { ConversationSession } from "./types";
export default function ConversationRecordings({
  profileId,
  session,
  suspended = false,
}: {
  profileId?: string;
  session: ConversationSession;
  suspended?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const current = useRef<string | null>(null),
    generation = useRef(0),
    player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    setUrl(null);
    setError("");
    const stop = () => {
      generation.current += 1;
      player.current?.pause();
      setBusy(false);
    };
    const hidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("lingoquest:prepare-update", stop);
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      if (current.current) URL.revokeObjectURL(current.current);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("lingoquest:prepare-update", stop);
      window.removeEventListener("pagehide", stop);
    };
  }, [profileId, session.id]);
  useEffect(() => {
    if (suspended) {
      generation.current += 1;
      player.current?.pause();
      setBusy(false);
    }
  }, [suspended]);
  const listen = async (id: string) => {
    if (suspended || document.hidden) return;
    const token = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const row = await getRecording(profileId!, id);
      if (token !== generation.current) return;
      if (!row) {
        setError(
          "当前设备找不到这段录音，可能已删除或来自另一台设备。文字记录仍保留。",
        );
        return;
      }
      player.current?.pause();
      if (current.current) URL.revokeObjectURL(current.current);
      current.current = URL.createObjectURL(row.blob);
      setUrl(current.current);
    } catch {
      if (token === generation.current)
        setError("录音暂时无法读取，请稍后重试。");
    } finally {
      if (token === generation.current) setBusy(false);
    }
  };
  if (!profileId || !session.recordings.length)
    return (
      <p className="practice-note">
        这次没有关联录音。之后可在练习中主动保存。
      </p>
    );
  return (
    <div className="conversation-recordings">
      <p>回听当时的表达</p>
      <div>
        {session.recordings.map((record, index) => (
          <button
            className="practice-soft-button"
            disabled={busy || suspended}
            key={record.nodeId}
            onClick={() => void listen(record.recordingId)}
          >
            回听第 {index + 1} 段
          </button>
        ))}
      </div>
      {url && (
        <audio
          ref={player}
          controls
          src={url}
          aria-label="一周对照录音"
          onPlay={(event) => {
            if (suspended || document.hidden) {
              event.currentTarget.pause();
              return;
            }
            event.currentTarget
              .closest(".conversation-week")
              ?.querySelectorAll("audio")
              .forEach((audio) => {
                if (audio !== event.currentTarget) audio.pause();
              });
          }}
          onError={() =>
            setError("当前设备无法播放此格式，请到本机录音库下载。")
          }
        />
      )}{" "}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
