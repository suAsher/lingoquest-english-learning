import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_RECORDING_BYTES,
  recordingToWavBase64,
  supportsPronunciationAudio,
} from "./audio";

type Phase = "idle" | "requesting" | "recording" | "processing";
interface Capture {
  token: number;
  sessionKey: string;
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  bytes: number;
  approved: boolean;
  finished: boolean;
  controller: AbortController;
  clock?: ReturnType<typeof setInterval>;
  deadline?: ReturnType<typeof setTimeout>;
  stopDeadline?: ReturnType<typeof setTimeout>;
}
const mimeTypes = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
];
function release(capture: Capture) {
  clearInterval(capture.clock);
  clearTimeout(capture.deadline);
  clearTimeout(capture.stopDeadline);
  capture.stream.getTracks().forEach((track) => track.stop());
}
function permissionError(error: unknown): string {
  const name =
    error && typeof error === "object" && "name" in error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "麦克风权限未开启，请允许访问麦克风后再跟读。";
  if (name === "NotFoundError") return "没有找到麦克风，请连接麦克风后再跟读。";
  if (name === "NotReadableError")
    return "麦克风可能被其他应用占用，请结束占用后再跟读。";
  return "录音暂时无法开始，请检查麦克风后重试。";
}

export function usePronunciationCapture({
  sessionKey,
  suspended = false,
  onCaptured,
  onBeforeStart,
  onActiveChange,
}: {
  sessionKey: string;
  suspended?: boolean;
  onCaptured: (audioBase64: string) => void | Promise<void>;
  onBeforeStart?: () => void;
  onActiveChange?: (active: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const alive = useRef(true),
    generation = useRef(0),
    phaseRef = useRef<Phase>("idle");
  const capture = useRef<Capture | null>(null);
  const callbacks = useRef({
    sessionKey,
    onCaptured,
    onBeforeStart,
    onActiveChange,
    suspended,
  });
  callbacks.current = {
    sessionKey,
    onCaptured,
    onBeforeStart,
    onActiveChange,
    suspended,
  };
  const supported =
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined" &&
    supportsPronunciationAudio();
  const changePhase = useCallback((next: Phase) => {
    const changedActive = (phaseRef.current === "idle") !== (next === "idle");
    phaseRef.current = next;
    if (alive.current) setPhase(next);
    if (changedActive) callbacks.current.onActiveChange?.(next !== "idle");
  }, []);
  const cancel = useCallback(() => {
    generation.current += 1;
    const previous = capture.current;
    capture.current = null;
    if (previous) {
      previous.approved = false;
      previous.controller.abort();
      previous.recorder.ondataavailable =
        previous.recorder.onstop =
        previous.recorder.onerror =
          null;
      try {
        if (previous.recorder.state !== "inactive") previous.recorder.stop();
      } catch {
        /* Always release tracks. */
      }
      release(previous);
    }
    changePhase("idle");
  }, [changePhase]);
  const fail = useCallback(
    (message: string) => {
      cancel();
      if (alive.current) setError(message);
    },
    [cancel],
  );
  const valid = useCallback(
    (item: Capture) =>
      alive.current &&
      capture.current === item &&
      callbacks.current.sessionKey === item.sessionKey &&
      generation.current === item.token &&
      !callbacks.current.suspended,
    [],
  );

  const process = useCallback(
    async (item: Capture) => {
      if (!valid(item) || item.finished) return;
      if (!item.approved) {
        fail("录音意外结束，请重新跟读。");
        return;
      }
      item.finished = true;
      release(item);
      if (!item.chunks.length) {
        fail("没有收到录音，请检查麦克风后重新跟读。");
        return;
      }
      let submitting = false;
      try {
        const blob = new Blob(item.chunks, {
          type: item.recorder.mimeType || item.chunks[0].type,
        });
        const data = await recordingToWavBase64(blob, item.controller.signal);
        if (!valid(item)) return;
        submitting = true;
        await callbacks.current.onCaptured(data);
        if (valid(item)) {
          capture.current = null;
          changePhase("idle");
        }
      } catch (error) {
        if (!valid(item)) return;
        fail(
          !submitting && error instanceof Error
            ? error.message
            : "本次跟读未能提交，请稍后重试。",
        );
      }
    },
    [changePhase, fail, valid],
  );
  const finish = useCallback(() => {
    const item = capture.current;
    if (!item || !valid(item) || phaseRef.current !== "recording") return;
    item.approved = true;
    clearInterval(item.clock);
    clearTimeout(item.deadline);
    changePhase("processing");
    item.stopDeadline = setTimeout(() => {
      if (valid(item) && !item.finished) fail("录音整理超时，请重新跟读。");
    }, 5000);
    try {
      item.recorder.stop();
      item.stream.getTracks().forEach((track) => track.stop());
    } catch {
      fail("录音未能完成，请重新跟读。");
    }
  }, [changePhase, fail, valid]);

  const start = useCallback(async () => {
    if (
      !alive.current ||
      callbacks.current.suspended ||
      phaseRef.current !== "idle"
    )
      return;
    if (
      typeof navigator.mediaDevices?.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined" ||
      !supportsPronunciationAudio()
    ) {
      setError(
        "这个浏览器暂不支持跟读录音，请使用新版 Chrome、Edge 或 Safari。",
      );
      return;
    }
    cancel();
    setError("");
    setElapsed(0);
    const token = generation.current;
    const key = callbacks.current.sessionKey;
    const current = () =>
      alive.current &&
      generation.current === token &&
      callbacks.current.sessionKey === key &&
      !callbacks.current.suspended;
    changePhase("requesting");
    let stream: MediaStream | undefined;
    try {
      callbacks.current.onBeforeStart?.();
      if (!current()) return;
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: false,
      });
      if (!current()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = mimeTypes.find((mime) =>
        MediaRecorder.isTypeSupported?.(mime),
      );
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 64000,
      });
      const item: Capture = {
        token,
        sessionKey: key,
        stream,
        recorder,
        chunks: [],
        bytes: 0,
        approved: false,
        finished: false,
        controller: new AbortController(),
      };
      capture.current = item;
      recorder.ondataavailable = ({ data }) => {
        if (!valid(item) || item.finished || !data.size) return;
        if (item.bytes + data.size > MAX_RECORDING_BYTES) {
          fail("录音过大，已停止；请缩短句子后重新跟读。");
          return;
        }
        item.chunks = [...item.chunks, data];
        item.bytes += data.size;
      };
      recorder.onstop = () => {
        void process(item);
      };
      recorder.onerror = () => {
        if (valid(item)) fail("录音发生错误，请检查麦克风后重新跟读。");
      };
      recorder.start(250);
      changePhase("recording");
      const started = Date.now();
      item.clock = setInterval(() => {
        if (valid(item)) setElapsed(Math.floor((Date.now() - started) / 1000));
      }, 250);
      // Leave codec padding room; never crop a longer decoded recording to fit the service.
      item.deadline = setTimeout(finish, 29000);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (current()) fail(permissionError(error));
    }
  }, [cancel, changePhase, fail, finish, process, valid]);

  useEffect(() => {
    cancel();
    setError("");
    setElapsed(0);
  }, [sessionKey, suspended, cancel]);
  useEffect(() => {
    alive.current = true;
    const hidden = () => {
      if (document.hidden) cancel();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", cancel);
    window.addEventListener("lingoquest:prepare-update", cancel);
    return () => {
      alive.current = false;
      cancel();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("lingoquest:prepare-update", cancel);
    };
  }, [cancel]);
  return { phase, elapsed, error, supported, start, finish, cancel };
}
export default usePronunciationCapture;
