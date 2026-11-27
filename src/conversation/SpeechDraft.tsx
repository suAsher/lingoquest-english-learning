import { useCallback, useEffect, useRef, useState } from "react";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results?: ArrayLike<{ 0?: { transcript?: unknown } }> }) => void) | null;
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
const getConstructor = () => (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;

/** Optional online recognition aid. Nothing is submitted before explicit confirmation. */
export default function SpeechDraft({
  onConfirm,
  onBeforeStart,
  notify,
  disabled = false,
  suspended = false,
  sessionKey,
}: {
  onConfirm: (value: string) => void;
  onBeforeStart?: () => void;
  notify?: (message: string) => void;
  disabled?: boolean;
  suspended?: boolean;
  sessionKey?: string | number;
}) {
  const [consent, setConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const capture = useRef<Recognition | null>(null);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const unavailable = !getConstructor();
  const blocked = disabled || suspended;

  const abort = useCallback(() => {
    generation.current += 1;
    clearTimeout(timer.current);
    const previous = capture.current;
    capture.current = null;
    if (!previous) return;
    previous.onresult = previous.onerror = previous.onend = null;
    try { previous.abort(); } catch { /* The browser may already have ended capture. */ }
  }, []);
  useEffect(() => {
    abort();
    setListening(false);
    setDraft("");
    setStatus("");
    setConsent(false);
    return abort;
  }, [abort, sessionKey, blocked]);
  useEffect(() => {
    const stop = () => {
      abort();
      setListening(false);
      setStatus("语音转写已停止，可检查文字后继续。");
    };
    const hidden = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    window.addEventListener("lingoquest:prepare-update", stop);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("lingoquest:prepare-update", stop);
      abort();
    };
  }, [abort]);

  const start = () => {
    if (!consent || blocked || listening) return;
    const Constructor = getConstructor();
    if (!Constructor) return;
    abort();
    const token = generation.current;
    const valid = () => generation.current === token;
    setDraft("");
    setStatus("正在听，请说英语。转写后需要你核对确认。");
    setListening(true);
    try {
      onBeforeStart?.();
      const recognition = new Constructor();
      capture.current = recognition;
      recognition.lang = "en-US";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        if (!valid() || !event.results) return;
        const length = Math.min(20, Number(event.results.length) || 0);
        const chunks = Array.from({ length }, (_, index) => event.results?.[index]?.[0]?.transcript);
        const text = chunks.filter((value): value is string => typeof value === "string").join(" ").slice(0, 500);
        setDraft(text);
      };
      recognition.onerror = (event) => {
        if (!valid()) return;
        const message = event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "麦克风权限或识别服务未开启，可以继续打字或录音自查。"
          : event.error === "no-speech"
            ? "没有识别到英语，可以重新说一次或直接打字。"
            : "语音转写暂时不可用，请检查网络或继续打字。";
        abort();
        setListening(false);
        setStatus(message);
        notify?.(message);
      };
      recognition.onend = () => {
        if (!valid()) return;
        abort();
        setListening(false);
        setStatus("请核对转写文字，确认后再填入回应。");
      };
      timer.current = setTimeout(() => {
        if (!valid()) return;
        abort();
        setListening(false);
        setStatus("本次转写时间已到，请检查已有文字或重试。");
      }, 45000);
      recognition.start();
    } catch {
      abort();
      setListening(false);
      setStatus("语音转写无法开始，可以继续打字或录音自查。");
    }
  };

  return (
    <section className="conversation-speech-draft" aria-label="语音转写辅助">
      <p className="practice-note">浏览器可能将声音发送到在线识别服务，联网和手机支持情况会影响可用性。转写只帮助核对文字，不评价发音。</p>
      {unavailable ? (
        <p className="practice-note">当前浏览器不支持语音转写，仍可打字或使用本机录音自查。</p>
      ) : (
        <>
          <label>
            <input type="checkbox" checked={consent} disabled={blocked || listening} onChange={(event) => setConsent(event.target.checked)} />
            我同意使用浏览器语音识别服务
          </label>
          <div className="practice-button-row">
            {listening ? (
              <button type="button" className="practice-soft-button" onClick={() => {
                try { capture.current?.stop(); } catch { abort(); setListening(false); setStatus("语音转写已停止，可检查文字后继续。"); }
              }}>结束转写</button>
            ) : (
              <button type="button" className="practice-soft-button" disabled={!consent || blocked} onClick={start}>开始语音转写</button>
            )}
          </div>
          {status && <p role="status" className="practice-note">{status}</p>}
          {draft && (
            <div className="practice-written">
              <label>核对转写文字
                <textarea lang="en" value={draft} maxLength={500} disabled={blocked || listening} onChange={(event) => setDraft(event.target.value)} />
              </label>
              <button type="button" className="practice-soft-button" disabled={blocked || listening || !draft.trim()} onClick={() => { onConfirm(draft.trim()); setDraft(""); }}>确认并填入回应</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
