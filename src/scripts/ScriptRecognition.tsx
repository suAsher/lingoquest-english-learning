import { useCallback, useEffect, useRef, useState } from "react";
import { countWords as wordCount } from "./model";

export type TranscriptSource = "recognition" | "edited" | "typed";
interface RecognitionResult {
  0?: { transcript?: unknown };
  isFinal?: boolean;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: { results?: ArrayLike<RecognitionResult> }) => void)
    | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const constructor = () =>
  (window as SpeechWindow).SpeechRecognition ??
  (window as SpeechWindow).webkitSpeechRecognition;
const withinLimit = (text: string) =>
  text.length <= 10000 && wordCount(text) <= 1500;
function limitText(text: string) {
  const bounded = text.slice(0, 10000).trim();
  if (wordCount(bounded) <= 1500) return bounded;
  let lower = 0,
    upper = bounded.length;
  while (lower < upper) {
    const middle = Math.ceil((lower + upper) / 2);
    if (wordCount(bounded.slice(0, middle)) <= 1500) lower = middle;
    else upper = middle - 1;
  }
  return bounded.slice(0, lower).trim();
}

/** Browser recognition is optional; its transcript is never a pronunciation grade. */
export default function ScriptRecognition({
  onConfirm,
  onBeforeStart,
  onListeningChange,
  onDraftDirtyChange,
  disabled = false,
  suspended = false,
  sessionKey,
}: {
  onConfirm: (
    text: string,
    source: TranscriptSource,
  ) => void | boolean | Promise<void | boolean>;
  onBeforeStart?: () => void;
  onListeningChange?: (active: boolean) => void;
  onDraftDirtyChange?: (dirty: boolean) => void;
  disabled?: boolean;
  suspended?: boolean;
  sessionKey?: string | number;
}) {
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState<TranscriptSource>("typed");
  const [interim, setInterim] = useState("");
  const [status, setStatus] = useState("");
  const [consent, setConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const confirmingRef = useRef(false);
  const mounted = useRef(true);
  const draftVersion = useRef(0);
  const dirty = useRef(false);
  const dirtyCallback = useRef(onDraftDirtyChange);
  dirtyCallback.current = onDraftDirtyChange;
  const markDirty = useCallback((value: boolean) => {
    if (dirty.current === value) return;
    dirty.current = value;
    dirtyCallback.current?.(value);
  }, []);
  const changeDraft = useCallback(
    (value: string) => {
      draftVersion.current += 1;
      setDraft(value);
      markDirty(Boolean(value.trim()));
    },
    [markDirty],
  );
  const active = useRef(false);
  const capture = useRef<Recognition | null>(null);
  const generation = useRef(0);
  const callback = useRef(onListeningChange);
  callback.current = onListeningChange;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const blocked = disabled || suspended;
  const abort = useCallback(() => {
    generation.current += 1;
    clearTimeout(timer.current);
    clearTimeout(stopTimer.current);
    const previous = capture.current;
    capture.current = null;
    if (previous) {
      previous.onresult = previous.onerror = previous.onend = null;
      try {
        previous.abort();
      } catch {
        /* A browser may have already ended capture. */
      }
    }
    if (active.current) {
      active.current = false;
      callback.current?.(false);
    }
  }, []);
  const finish = useCallback(
    (message: string) => {
      abort();
      setListening(false);
      setStopping(false);
      setInterim("");
      setStatus(message);
    },
    [abort],
  );
  useEffect(() => {
    finish("");
    changeDraft("");
    confirmingRef.current = false;
    setConfirming(false);
    setSource("typed");
    setConsent(false);
    return abort;
  }, [sessionKey, finish, abort, changeDraft]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      markDirty(false);
    };
  }, [markDirty]);
  useEffect(() => {
    if (blocked) finish("已暂停转写，已确认的文字仍保留。");
  }, [blocked, finish]);
  useEffect(() => {
    const stop = () => {
      if (active.current) finish("已停止采集，请检查已有文字后继续。");
    };
    const hidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    window.addEventListener("lingoquest:prepare-update", stop);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("lingoquest:prepare-update", stop);
      abort();
    };
  }, [abort, finish]);

  const requestStop = (
    message = "转写已结束，请检查已有文字；姓名和缩写可能被识别错。",
  ) => {
    if (!active.current || stopping) return;
    setStopping(true);
    clearTimeout(timer.current);
    const token = generation.current;
    // stop() may deliver a final result asynchronously. A bounded grace period prevents a stuck microphone UI.
    stopTimer.current = setTimeout(() => {
      if (generation.current === token) finish(message);
    }, 2000);
    try {
      capture.current?.stop();
    } catch {
      finish(message);
    }
  };
  const start = () => {
    if (
      !consent ||
      blocked ||
      active.current ||
      confirmingRef.current ||
      !withinLimit(draft)
    )
      return;
    const Constructor = constructor();
    if (!Constructor) return;
    abort();
    const token = generation.current;
    const valid = () => token === generation.current;
    const base = draft.trim();
    const baseSource: TranscriptSource = base
      ? source === "typed"
        ? "edited"
        : source
      : "recognition";
    setInterim("");
    setStatus("正在听英语。浏览器可能提前结束，结束后可继续转写并追加文字。");
    try {
      onBeforeStart?.();
      const recognition = new Constructor();
      capture.current = recognition;
      recognition.lang = "en-US";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        if (!valid() || !event.results) return;
        const chunks = Array.from(
          { length: Math.min(2000, Number(event.results.length) || 0) },
          (_, index) => event.results?.[index],
        );
        const final = chunks
          .filter((item) => item?.isFinal === true)
          .map((item) =>
            typeof item?.[0]?.transcript === "string" ? item[0].transcript : "",
          )
          .filter(Boolean)
          .join(" ");
        const partial = chunks
          .filter((item) => item?.isFinal !== true)
          .map((item) =>
            typeof item?.[0]?.transcript === "string" ? item[0].transcript : "",
          )
          .filter(Boolean)
          .join(" ");
        setInterim(limitText(partial));
        if (!final) return;
        const next = [base, final].filter(Boolean).join(" ").trim();
        changeDraft(limitText(next));
        setSource(baseSource);
        if (!withinLimit(next)) {
          finish(
            "已达到 10000 字符或 1500 词上限；当前仅保留上限内文字，请拆分稿件后继续。",
          );
        }
      };
      recognition.onerror = (event) => {
        if (!valid()) return;
        finish(
          event.error === "not-allowed" || event.error === "service-not-allowed"
            ? "麦克风权限或识别服务未开启，可以继续打字或录音自查。"
            : event.error === "no-speech"
              ? "没有识别到英语，可以重新说一次，已有文字仍保留。"
              : "语音转写暂时不可用，请检查网络或继续打字，已有文字仍保留。",
        );
      };
      recognition.onend = () => {
        if (valid())
          finish(
            "本次转写已结束。可继续追加，或核对文字后提交；未确认的临时识别不计入文字。",
          );
      };
      active.current = true;
      setListening(true);
      setStopping(false);
      callback.current?.(true);
      timer.current = setTimeout(() => {
        if (!valid()) return;
        requestStop("已到 10 分钟，请核对已有文字；可以另开一轮继续。");
      }, 600_000);
      recognition.start();
    } catch {
      finish("语音转写无法开始，可以继续打字或录音自查。");
    }
  };
  const confirm = () => {
    if (
      blocked ||
      listening ||
      confirmingRef.current ||
      !draft.trim() ||
      !withinLimit(draft)
    )
      return;
    const version = draftVersion.current;
    confirmingRef.current = true;
    setConfirming(true);
    const settled = (consumed: boolean, message?: string) => {
      if (!mounted.current || draftVersion.current !== version) return;
      confirmingRef.current = false;
      setConfirming(false);
      if (consumed) markDirty(false);
      if (message) setStatus(message);
    };
    try {
      const outcome = onConfirm(draft.trim(), source);
      if (outcome && typeof outcome === "object" && "then" in outcome)
        void outcome.then(
          (value) => settled(value !== false),
          () => settled(false, "文字核对尚未完成，输入仍保留，可以重试。"),
        );
      else settled(outcome !== false);
    } catch {
      settled(false, "文字核对尚未完成，输入仍保留，可以重试。");
    }
  };
  return (
    <section className="script-recognition" aria-label="讲稿语音与文字核对">
      <p className="practice-note">
        转写仅用于文字核对，不评价发音。浏览器可能将声音发送到在线识别服务，支持情况因设备和网络而异。
      </p>
      {!constructor() ? (
        <p className="practice-note">
          当前浏览器不支持语音转写，仍可打字核对或录音回听。
        </p>
      ) : (
        <>
          <label>
            <input
              type="checkbox"
              checked={consent}
              disabled={blocked || listening}
              onChange={(event) => setConsent(event.target.checked)}
            />
            我同意使用浏览器语音识别服务
          </label>
          <div className="practice-button-row">
            {listening ? (
              <button
                type="button"
                className="practice-soft-button"
                disabled={stopping}
                onClick={() => requestStop()}
              >
                {stopping ? "正在结束转写…" : "结束转写"}
              </button>
            ) : (
              <button
                type="button"
                className="practice-soft-button"
                disabled={
                  !consent || blocked || confirming || !withinLimit(draft)
                }
                onClick={start}
              >
                开始语音转写
              </button>
            )}
          </div>
        </>
      )}
      {status && (
        <p role="status" className="practice-note">
          {status}
        </p>
      )}
      {interim && (
        <p className="practice-note" lang="en" aria-label="尚未确认的临时识别">
          {interim}
        </p>
      )}
      <label>
        核对文字
        <textarea
          lang="en"
          aria-label="核对文字"
          value={draft}
          maxLength={10000}
          disabled={blocked || listening || confirming}
          placeholder="语音转写会显示在这里，也可以手动输入想核对的英文。"
          onChange={(event) => {
            changeDraft(event.target.value);
            setSource((current) => (current === "typed" ? "typed" : "edited"));
          }}
        />
      </label>
      <p className="practice-note">
        来源：
        {source === "recognition"
          ? "语音转写"
          : source === "edited"
            ? "编辑过的转写"
            : "手动输入"}{" "}
        · {wordCount(draft)} / 1500 词
      </p>
      {!withinLimit(draft) && (
        <p role="alert">文字超过上限，请缩短至 10000 字符、1500 词以内。</p>
      )}
      <div className="practice-button-row">
        <button
          type="button"
          className="practice-soft-button"
          disabled={
            blocked ||
            listening ||
            confirming ||
            !draft.trim() ||
            !withinLimit(draft)
          }
          onClick={confirm}
        >
          核对这段文字
        </button>
        <button
          type="button"
          className="practice-text-button"
          disabled={blocked || listening || confirming || !draft}
          onClick={() => {
            changeDraft("");
            setSource("typed");
            setInterim("");
            setStatus("");
          }}
        >
          清空文字
        </button>
      </div>
    </section>
  );
}
