import { useEffect, useRef, useState } from "react";
import type { ApiCall } from "../account/api";
import SpeechDraft from "../conversation/SpeechDraft";
import PronunciationPractice from "../pronunciation/PronunciationPractice";
import { marksFromPronunciation, marksFromTranscript } from "./align";
import { segmentText } from "./content";
import type { ReaderCheckSource, ReaderPassage, WordMark } from "./types";

export interface SegmentResult {
  source: ReaderCheckSource;
  marks: WordMark[];
}

interface Props {
  passage: ReaderPassage;
  segment: number;
  results: Readonly<Record<number, SegmentResult>>;
  api?: ApiCall;
  suspended: boolean;
  notify: (message: string) => void;
  onSegment: (segment: number) => void;
  onResult: (segment: number, result: SegmentResult) => void;
  onListen: (text: string, slow: boolean) => void;
  onBeforeRecord: () => void;
  onFinish: () => void;
}

/** Read the passage part by part; each part fits one existing 30-second check. */
export default function ReaderCheck({
  passage,
  segment,
  results,
  api,
  suspended,
  notify,
  onSegment,
  onResult,
  onListen,
  onBeforeRecord,
  onFinish,
}: Props) {
  const total = passage.checkSegments.length;
  const text = segmentText(passage, passage.checkSegments[segment]);
  const done = Object.keys(results).length;
  const [busy, setBusy] = useState(false);

  return (
    <section className="reader-check" aria-label="朗读校验">
      <div className="reader-segments" role="group" aria-label="选择朗读段落">
        {passage.checkSegments.map((_, index) => (
          <button
            key={index}
            type="button"
            className={`reader-segment-chip${index === segment ? " is-current" : ""}${results[index] ? " is-done" : ""}`}
            aria-current={index === segment ? "step" : undefined}
            disabled={busy}
            onClick={() => onSegment(index)}
          >
            第 {index + 1} 段{results[index] ? " ✓" : ""}
          </button>
        ))}
      </div>
      <p className="script-note">
        全文分 {total} 段朗读，每段约 15–25
        秒。读完的段落会在上方原文里标出结果；可以只读其中几段，也可以重读，以最近一次为准。
      </p>

      {api ? (
        <PronunciationPractice
          referenceText={text}
          kind="sentence"
          sessionKey={`reader:${passage.id}:${segment}`}
          api={api}
          suspended={suspended}
          onListen={onListen}
          onBeforeRecord={onBeforeRecord}
          onBusyChange={setBusy}
          onResult={(result) => {
            if (result.referenceText === text)
              onResult(segment, {
                source: "phoneme",
                marks: marksFromPronunciation(text, result),
              });
          }}
        />
      ) : (
        <p className="script-note">
          登录后可以使用跟读校验，结果会直接标在原文上。现在可以用下面的方法自查。
        </p>
      )}

      <details className="reader-fallback" open={!api}>
        <summary>没有校验服务时：识别文字对照 / 录音回听</summary>
        <p className="script-note">
          识别文字对照只看浏览器识别出的文字是否包含原文的词，
          <strong>不判断读音</strong>；识别本身也可能出错。
        </p>
        <SpeechDraft
          sessionKey={`reader:${passage.id}:${segment}`}
          suspended={suspended}
          disabled={busy}
          notify={notify}
          onBeforeStart={onBeforeRecord}
          onConfirm={(transcript) =>
            onResult(segment, {
              source: "transcript",
              marks: marksFromTranscript(text, transcript),
            })
          }
        />
        <SelfRecorder
          key={`${passage.id}:${segment}`}
          disabled={busy || suspended}
          onBeforeRecord={onBeforeRecord}
          onDone={() =>
            onResult(segment, {
              source: "self",
              marks: [],
            })
          }
        />
      </details>

      <div className="reader-actions">
        <button
          type="button"
          disabled={busy || segment === 0}
          onClick={() => onSegment(segment - 1)}
        >
          上一段
        </button>
        {segment < total - 1 ? (
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={() => onSegment(segment + 1)}
          >
            下一段
          </button>
        ) : null}
        <button
          type="button"
          className={segment === total - 1 ? "primary-button" : undefined}
          disabled={busy || done === 0}
          onClick={onFinish}
        >
          完成，看小结（已读 {done}/{total} 段）
        </button>
      </div>
    </section>
  );
}

/** In-memory recording for listening back; nothing is uploaded or saved. */
function SelfRecorder({
  disabled,
  onBeforeRecord,
  onDone,
}: {
  disabled: boolean;
  onBeforeRecord: () => void;
  onDone: () => void;
}) {
  const [state, setState] = useState<"idle" | "recording" | "ready">("idle");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const supported =
    typeof MediaRecorder !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(
    () => () => {
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  if (!supported) return null;
  const start = async () => {
    setError("");
    onBeforeRecord();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const next = new MediaRecorder(stream);
      next.ondataavailable = (event) => chunks.push(event.data);
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setUrl(URL.createObjectURL(new Blob(chunks, { type: next.mimeType })));
        setState("ready");
      };
      recorder.current = next;
      next.start();
      setState("recording");
    } catch {
      setError("麦克风没有打开，请允许访问麦克风后重试。");
    }
  };
  return (
    <div className="reader-self">
      {state === "recording" ? (
        <button type="button" onClick={() => recorder.current?.stop()}>
          停止录音
        </button>
      ) : (
        <button type="button" disabled={disabled} onClick={() => void start()}>
          {state === "ready" ? "重新录这一段" : "录下这一段，自己回听"}
        </button>
      )}
      {url && (
        <>
          <audio controls src={url} />
          <button type="button" onClick={onDone}>
            我对照原文听过了
          </button>
        </>
      )}
      {error && (
        <p className="pronunciation-error" role="alert">
          {error}
        </p>
      )}
      <p className="script-note">录音只在本页面播放，不上传、不保存。</p>
    </div>
  );
}
