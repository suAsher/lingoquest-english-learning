import { useEffect, useRef, useState } from "react";
import { Download, Mic, Save, Square, Trash2 } from "lucide-react";
import "../styles/speaking-recorder.css";

type Phase = "idle" | "requesting" | "recording" | "stopping" | "ready";
interface Recording {
  url: string;
  blob: Blob;
  mime: string;
}
interface Capture {
  id: number;
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  bytes: number;
  started: number;
  discard: boolean;
  timer?: ReturnType<typeof setInterval>;
}
const MAX_BYTES = 8 * 1024 * 1024;
const MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
];

export function recordingFilename(name: string, mime: string): string {
  const stem =
    Array.from(
      name
        .normalize("NFKC")
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, ""),
    )
      .slice(0, 64)
      .join("") || "speaking";
  const extension = mime.includes("webm")
    ? "webm"
    : mime.includes("mp4")
      ? mime.startsWith("audio/")
        ? "m4a"
        : "mp4"
      : mime.includes("ogg")
        ? "ogg"
        : mime.includes("wav")
          ? "wav"
          : mime.includes("mpeg")
            ? "mp3"
            : mime.includes("aac")
              ? "aac"
              : "bin";
  return `LingoQuest-${stem}.${extension}`;
}
function releaseStream(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}
function permissionMessage(error: unknown): string {
  const name =
    error && typeof error === "object" && "name" in error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "麦克风权限未开启。仍可对照范例朗读或文字练习，准备好后再试。";
  if (name === "NotFoundError")
    return "没有找到可用麦克风，仍可对照范例朗读或文字练习。";
  if (name === "NotReadableError")
    return "麦克风可能正被其他应用使用，请关闭占用后再试。";
  return "录音暂时无法开始，请检查设备的麦克风后再试。";
}

/** Capture stays local; optional persistence occurs only after an explicit save click. */
export default function SpeakingRecorder({
  prompt,
  filename,
  maxSeconds,
  suspended = false,
  onSave,
  onReadyChange,
  onBeforeRecord,
  onCaptureChange,
  onPreserved,
}: {
  prompt: string;
  filename: string;
  maxSeconds: number;
  suspended?: boolean;
  onSave?: (blob: Blob, mime: string) => Promise<boolean>;
  onReadyChange?: (ready: boolean) => void;
  onBeforeRecord?: () => void;
  onCaptureChange?: (active: boolean) => void;
  onPreserved?: (reason: "saved" | "download-requested") => void;
}) {
  const limit = Number.isFinite(maxSeconds)
    ? Math.max(15, Math.min(600, Math.floor(maxSeconds)))
    : 60;
  const supported =
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined";
  const [phase, setPhase] = useState<Phase>("idle");
  const [recording, setRecording] = useState<Recording | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savePhase, setSavePhase] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const saving = useRef(false);
  const readyCallback = useRef(onReadyChange);
  readyCallback.current = onReadyChange;
  const captureCallback = useRef(onCaptureChange);
  captureCallback.current = onCaptureChange;
  const preservedCallback = useRef(onPreserved);
  preservedCallback.current = onPreserved;
  const captureActive = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  const current = useRef<Capture | null>(null);
  const ready = useRef<Recording | null>(null);
  const generation = useRef(0);
  const alive = useRef(true);
  const player = useRef<HTMLAudioElement>(null);
  const interrupt = useRef<() => void>(() => {});

  const changePhase = (next: Phase) => {
    phaseRef.current = next;
    const active = ["requesting", "recording", "stopping"].includes(next);
    if (captureActive.current !== active) {
      captureActive.current = active;
      captureCallback.current?.(active);
    }
    if (alive.current) setPhase(next);
  };
  const clearPlayback = () => {
    player.current?.pause();
    if (ready.current) URL.revokeObjectURL(ready.current.url);
    ready.current = null;
    if (alive.current) {
      setRecording(null);
      setSavePhase("idle");
      readyCallback.current?.(false);
    }
  };
  const dispose = () => {
    generation.current += 1;
    if (captureActive.current) {
      captureActive.current = false;
      captureCallback.current?.(false);
    }
    const capture = current.current;
    current.current = null;
    if (capture) {
      capture.discard = true;
      clearInterval(capture.timer);
      try {
        if (capture.recorder.state !== "inactive") capture.recorder.stop();
      } catch {
        /* Tracks are released even if the device rejects stop(). */
      }
      releaseStream(capture.stream);
    }
  };
  const finish = (capture: Capture) => {
    clearInterval(capture.timer);
    releaseStream(capture.stream);
    if (current.current === capture) current.current = null;
    if (capture.discard || !alive.current || capture.id !== generation.current)
      return;
    if (!capture.chunks.length) {
      setError("没有收到可回听的声音，请检查麦克风后再试。");
      changePhase(ready.current ? "ready" : "idle");
      return;
    }
    try {
      const mime = capture.recorder.mimeType || capture.chunks[0].type;
      const blob = new Blob(capture.chunks, { type: mime });
      const result = { url: URL.createObjectURL(blob), blob, mime };
      ready.current = result;
      setRecording(result);
      setSavePhase("idle");
      readyCallback.current?.(true);
      changePhase("ready");
    } catch {
      setError("这次录音暂时无法回听，请重新录制。");
      changePhase("idle");
    }
  };
  const stop = (notice?: string) => {
    const capture = current.current;
    if (!capture || phaseRef.current !== "recording") return;
    clearInterval(capture.timer);
    changePhase("stopping");
    if (notice) setMessage(notice);
    try {
      if (capture.recorder.state !== "inactive") capture.recorder.stop();
      else finish(capture);
    } catch {
      capture.discard = true;
      current.current = null;
      setError("录音未能整理完成，请重新录制。");
      changePhase("idle");
    } finally {
      releaseStream(capture.stream);
    }
  };
  const cancelWaiting = () => {
    generation.current += 1;
    changePhase(ready.current ? "ready" : "idle");
    setMessage("已取消等待。之后到达的麦克风授权不会开始录音。");
  };
  interrupt.current = () => {
    player.current?.pause();
    if (phaseRef.current === "requesting") cancelWaiting();
    else stop("离开练习时已停止采集，可以回来回听这次录音。");
  };
  useEffect(() => {
    alive.current = true;
    const hidden = () => {
      if (document.hidden) interrupt.current();
    };
    const pageHide = () => interrupt.current();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", pageHide);
    window.addEventListener("lingoquest:prepare-update", pageHide);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", pageHide);
      window.removeEventListener("lingoquest:prepare-update", pageHide);
      dispose();
      clearPlayback();
    };
  }, []);
  useEffect(() => {
    setError(null);
    setMessage(null);
    setElapsed(0);
    setSavePhase("idle");
    saving.current = false;
    readyCallback.current?.(false);
    changePhase("idle");
    return () => {
      dispose();
      clearPlayback();
    };
  }, [prompt, filename, limit]);
  useEffect(() => {
    if (suspended) interrupt.current();
  }, [suspended]);

  const start = async () => {
    if (
      !supported ||
      suspended ||
      saving.current ||
      ["requesting", "recording", "stopping"].includes(phaseRef.current)
    )
      return;
    const id = ++generation.current;
    changePhase("requesting");
    setError(null);
    setMessage(null);
    try {
      onBeforeRecord?.();
    } catch {
      setError("示范音频暂时无法停止，请暂停播放后再开始录音。");
      changePhase(ready.current ? "ready" : "idle");
      return;
    }
    let acquired: MediaStream | null = null;
    try {
      acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current || id !== generation.current) {
        releaseStream(acquired);
        return;
      }
      let mime: string | undefined;
      try {
        mime = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported?.(type));
      } catch {
        /* Let the recorder choose its device-native format. */
      }
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(acquired, {
          ...(mime ? { mimeType: mime } : {}),
          audioBitsPerSecond: 64_000,
        });
      } catch {
        // Some mobile encoders reject a bitrate hint; retain the actual format and size cap.
        recorder = new MediaRecorder(
          acquired,
          mime ? { mimeType: mime } : undefined,
        );
      }
      const capture: Capture = {
        id,
        stream: acquired,
        recorder,
        chunks: [],
        bytes: 0,
        started: Date.now(),
        discard: false,
      };
      current.current = capture;
      recorder.ondataavailable = ({ data }) => {
        if (!data.size || capture.discard || capture.id !== generation.current)
          return;
        capture.bytes += data.size;
        if (capture.bytes > MAX_BYTES) {
          capture.discard = true;
          setError("这次录音超过 8 MB，已停止采集。请缩短内容后重新录制。");
          stop();
          changePhase("idle");
          return;
        }
        capture.chunks.push(data);
      };
      recorder.onstop = () => finish(capture);
      recorder.onerror = () => {
        if (capture.id !== generation.current || !alive.current) return;
        capture.discard = true;
        setError("录音设备发生错误，已停止采集。可以重新录制或继续文字练习。");
        stop();
        changePhase("idle");
      };
      recorder.start(250);
      clearPlayback();
      setElapsed(0);
      changePhase("recording");
      capture.timer = setInterval(() => {
        if (!alive.current || capture.id !== generation.current) return;
        const seconds = Math.min(
          limit,
          Math.floor((Date.now() - capture.started) / 1000),
        );
        setElapsed(seconds);
        if (seconds >= limit) stop(`已到 ${limit} 秒，录音已自动停止。`);
      }, 250);
    } catch (failure) {
      const failed = current.current;
      if (failed?.id === id) {
        failed.discard = true;
        clearInterval(failed.timer);
        try {
          if (failed.recorder.state !== "inactive") failed.recorder.stop();
        } catch {
          /* The stream is always released below, including failed starts. */
        }
        current.current = null;
      }
      if (acquired) releaseStream(acquired);
      if (!alive.current || id !== generation.current) return;
      current.current = null;
      setError(permissionMessage(failure));
      changePhase(ready.current ? "ready" : "idle");
    }
  };
  const download = () => {
    if (!ready.current) return;
    try {
      const link = document.createElement("a");
      link.href = ready.current.url;
      link.download = recordingFilename(filename, ready.current.mime);
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
      }
      setMessage("已发起下载，请确认录音文件已经保存。");
      preservedCallback.current?.("download-requested");
    } catch {
      setError("暂时无法下载，请检查浏览器下载权限。录音仍可在这里回听。");
    }
  };
  const save = async () => {
    const recording = ready.current;
    if (
      !recording ||
      !onSave ||
      saving.current ||
      suspended ||
      savePhase === "saved"
    )
      return;
    const id = generation.current;
    saving.current = true;
    setSavePhase("saving");
    setError(null);
    try {
      const saved = await onSave(recording.blob, recording.mime);
      if (
        !alive.current ||
        id !== generation.current ||
        ready.current !== recording
      )
        return;
      setSavePhase(saved ? "saved" : "idle");
      if (saved) {
        preservedCallback.current?.("saved");
        setMessage(
          "已保存到本机录音库。可在“我的”中回听；学习备份文件不包含录音。",
        );
      } else setError("录音尚未保存，可以重试或先下载这次录音。");
    } catch (error) {
      if (
        !alive.current ||
        id !== generation.current ||
        ready.current !== recording
      )
        return;
      setSavePhase("idle");
      setError(
        error instanceof Error
          ? error.message
          : "录音尚未保存，可以重试或先下载。",
      );
    } finally {
      if (id === generation.current) saving.current = false;
    }
  };
  const busy =
    phase === "requesting" || phase === "recording" || phase === "stopping";
  return (
    <section
      className="speaking-recorder"
      aria-label="自主表达录音"
      aria-description={prompt}
    >
      <div className="recorder-heading">
        <Mic size={18} />
        <strong>说给自己听，再回听一次。</strong>
      </div>
      <p className="recorder-description">
        {onSave
          ? "录音不上传、不自动评分。可主动保存到本机录音库或下载；学习备份文件不包含录音。"
          : "录音只暂存在本次练习，不上传、不自动评分。下载后才能另存；学习备份文件不包含录音。"}
      </p>
      {!supported && (
        <p className="recorder-message">
          此设备暂不支持录音，仍可对照范例朗读或进行文字练习。
        </p>
      )}
      <div className="recorder-state" role="status">
        {phase === "requesting"
          ? "正在等待麦克风授权…"
          : phase === "recording"
            ? "正在录音，只采集麦克风声音"
            : phase === "stopping"
              ? "正在整理这次录音…"
              : phase === "ready"
                ? "这次录音可以回听或下载。"
                : `准备好后开始，单次最多 ${limit} 秒。`}
      </div>
      {phase === "recording" && (
        <p className="recorder-timer" aria-live="off">
          已录 {elapsed} / {limit} 秒
        </p>
      )}
      <div className="recorder-actions">
        <button
          className="secondary-button"
          disabled={!supported || suspended || busy || savePhase === "saving"}
          onClick={() => void start()}
        >
          <Mic size={16} />
          开始录音
        </button>
        {phase === "requesting" && (
          <button className="secondary-button" onClick={cancelWaiting}>
            取消等待
          </button>
        )}
        {phase === "recording" && (
          <button className="primary-button" onClick={() => stop()}>
            <Square size={15} />
            停止录音
          </button>
        )}
      </div>
      {recording && (
        <div className="recorder-playback">
          <audio
            ref={player}
            controls
            src={recording.url}
            aria-label="回听这次录音"
            onPlay={() => {
              if (suspended || document.hidden) player.current?.pause();
            }}
            onError={() =>
              setError("这台设备暂时无法回听该格式，可下载录音后尝试播放。")
            }
          />
          <div className="recorder-actions">
            {onSave && (
              <button
                className="primary-button"
                disabled={busy || suspended || savePhase !== "idle"}
                onClick={() => void save()}
              >
                <Save size={15} />
                {savePhase === "saving"
                  ? "正在保存录音…"
                  : savePhase === "saved"
                    ? "已保存这次录音"
                    : "保存到本机录音库"}
              </button>
            )}
            <button
              className="secondary-button"
              onClick={download}
              disabled={busy}
            >
              <Download size={15} />
              下载这次录音
            </button>
            <button
              className="text-button"
              disabled={busy || savePhase === "saving"}
              onClick={() => {
                clearPlayback();
                changePhase("idle");
                setMessage(
                  savePhase === "saved"
                    ? "已移除本次预览。保存的副本仍在本机录音库，可到“我的”管理。"
                    : null,
                );
              }}
            >
              <Trash2 size={15} />
              删除这次录音
            </button>
          </div>
        </div>
      )}
      {message && <p className="recorder-message">{message}</p>}
      {error && (
        <p className="recorder-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
