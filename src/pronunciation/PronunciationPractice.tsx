import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type ApiCall } from "../account/api";
import { usePronunciationCapture } from "./usePronunciationCapture";
import type {
  PronunciationCapabilities,
  PronunciationKind,
  PronunciationRequest,
  PronunciationResult,
} from "./types";
import {
  targetIssue,
  targetKind as classifyTarget,
  validCapabilities,
  validResult,
} from "./result";
import PronunciationFeedback from "./PronunciationFeedback";
import "./pronunciation.css";

interface Props {
  referenceText: string;
  kind: PronunciationKind;
  sessionKey: string;
  api?: ApiCall;
  suspended?: boolean;
  onListen: (text: string, slow: boolean) => void;
  onBeforeRecord?: () => void;
  onBusyChange?: (busy: boolean) => void;
  /** Called with every validated result, including single-word retries. */
  onResult?: (result: PronunciationResult) => void;
}
interface Attempt {
  id: string;
  key: string;
  referenceText: string;
  kind: PronunciationKind;
  api: ApiCall;
  consentVersion: PronunciationRequest["consentVersion"];
}

export default function PronunciationPractice({
  referenceText,
  kind,
  sessionKey,
  api,
  suspended = false,
  onListen,
  onBeforeRecord,
  onBusyChange,
  onResult,
}: Props) {
  const [capabilities, setCapabilities] =
    useState<PronunciationCapabilities | null>(null);
  const [loading, setLoading] = useState(Boolean(api));
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [armed, setArmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [retryWord, setRetryWord] = useState<{
    parent: string;
    text: string;
  } | null>(null);
  const parentKey = JSON.stringify([sessionKey, referenceText, kind]);
  const word = retryWord?.parent === parentKey ? retryWord.text : null;
  const target = word ?? referenceText;
  const targetKind = word ? classifyTarget(word) : kind;
  const targetKey = JSON.stringify([parentKey, word]);
  const generation = useRef(0);
  const attempt = useRef<Attempt | null>(null);
  const request = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  const resultCallback = useRef(onResult);
  resultCallback.current = onResult;
  const cancelRequest = useCallback(() => {
    generation.current += 1;
    attempt.current = null;
    request.current?.abort();
    request.current = null;
    if (alive.current) {
      setArmed(false);
      setSubmitting(false);
    }
  }, []);
  const captured = useCallback(
    async (audioBase64: string) => {
      const active = attempt.current;
      if (
        !active ||
        active.key !== targetKey ||
        active.api !== api ||
        suspended
      )
        return;
      attempt.current = null;
      setArmed(false);
      const token = generation.current;
      const controller = new AbortController();
      request.current = controller;
      const valid = () =>
        alive.current &&
        token === generation.current &&
        !controller.signal.aborted;
      const body: PronunciationRequest = {
        requestId: active.id,
        referenceText: active.referenceText,
        kind: active.kind,
        audioBase64,
        consentVersion: active.consentVersion,
      };
      setSubmitting(true);
      try {
        const value = await active.api("/api/me/pronunciation/assess", {
          method: "POST",
          body,
          signal: controller.signal,
        });
        if (!valid()) return;
        if (!validResult(value, body)) throw new Error("invalid result");
        setResult(value);
        resultCallback.current?.(value);
      } catch (failure) {
        if (!valid()) return;
        setError(
          failure instanceof ApiError
            ? safeApiMessage(failure)
            : "这次评测未能得到可靠结果，请稍后重新跟读。",
        );
      } finally {
        if (valid()) {
          request.current = null;
          setSubmitting(false);
        }
      }
    },
    [api, suspended, targetKey],
  );
  const capture = usePronunciationCapture({
    sessionKey: targetKey,
    suspended,
    onCaptured: captured,
    onBeforeStart: onBeforeRecord,
    onActiveChange: (active) => {
      if (!active) setArmed(false);
    },
  });
  const cancel = useCallback(() => {
    cancelRequest();
    capture.cancel();
  }, [cancelRequest, capture.cancel]);
  const busy = armed || submitting || capture.phase !== "idle";
  useEffect(() => {
    busyCallback.current?.(busy);
  }, [busy]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelRequest();
      busyCallback.current?.(false);
    };
  }, [cancelRequest]);
  useEffect(() => {
    cancel();
    setResult(null);
    setError("");
    setNotice("");
  }, [targetKey, api, cancel]);
  useEffect(() => {
    setConsent(false);
    setRetryWord(null);
  }, [parentKey, api]);
  useEffect(() => {
    if (suspended) {
      const wasActive = Boolean(attempt.current || request.current);
      cancel();
      if (wasActive) setNotice("跟读已暂停，请准备好后重新开始。");
    }
  }, [suspended, cancel]);
  useEffect(() => {
    const stop = () => {
      cancel();
      setNotice("已停止本次跟读；未完成的录音不会继续提交。");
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
    };
  }, [cancel]);
  useEffect(() => {
    const controller = new AbortController();
    setCapabilities(null);
    setLoading(Boolean(api));
    if (api)
      void api("/api/me/pronunciation/capabilities", {
        signal: controller.signal,
      })
        .then((value) => {
          if (controller.signal.aborted) return;
          if (!validCapabilities(value))
            throw new Error("invalid capabilities");
          setCapabilities(value);
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setError("暂时无法连接发音校验服务，请重新打开练习后再试。");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    return () => controller.abort();
  }, [api]);
  const issue = targetIssue(target, targetKind);
  const canStart = Boolean(
    api &&
    capabilities?.enabled &&
    consent &&
    capture.supported &&
    !issue &&
    !suspended &&
    !busy,
  );
  const start = () => {
    if (!canStart || !api || !capabilities) return;
    cancelRequest();
    setError("");
    setNotice("");
    setResult(null);
    attempt.current = {
      id: crypto.randomUUID(),
      key: targetKey,
      referenceText: target,
      kind: targetKind,
      api,
      consentVersion: capabilities.consentVersion,
    };
    setArmed(true);
    void capture.start();
  };
  const retry = (text: string) => {
    if (busy || suspended) return;
    if (text === word || (text === referenceText && kind === "word")) {
      setResult(null);
      setError("");
      return;
    }
    setRetryWord({ parent: parentKey, text });
  };
  return (
    <section className="pronunciation-practice" aria-label="跟读校验">
      <h3>听一遍，跟读，再校验</h3>
      <p className="pronunciation-target" lang="en">
        当前跟读：{target}
      </p>
      {word && (
        <button disabled={busy || suspended} onClick={() => setRetryWord(null)}>
          返回原句
        </button>
      )}
      <div className="pronunciation-actions">
        <button
          disabled={busy || suspended || Boolean(issue)}
          onClick={() => onListen(target, false)}
        >
          听示范
        </button>
        <button
          disabled={busy || suspended || Boolean(issue)}
          onClick={() => onListen(target, true)}
        >
          慢速听
        </button>
      </div>
      {!api ? (
        <p>登录后可使用跟读校验；听示范仍可直接使用。</p>
      ) : loading ? (
        <p role="status">正在检查发音校验服务…</p>
      ) : !capabilities?.enabled ? (
        <p role="status">
          {capabilities?.reason === "quota_reached"
            ? capabilities.provider === "local"
              ? "本期跟读用量已达上限，请稍后再试；仍可听示范。"
              : "本期免费评测额度已用完，请稍后再试；仍可听示范。"
            : "发音校验服务尚未启用，当前不能自动判断发音。仍可听示范或录音回听。"}
        </p>
      ) : (
        <>
          <p>
            读完点“
            {capabilities.provider === "local" ? "结束校验" : "结束并评测"}
            ”，自动检查本次声音。每次最多 30 秒，长稿请逐句练。
          </p>
          <label className="pronunciation-consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy || suspended}
              onChange={(event) => setConsent(event.target.checked)}
            />
            {capabilities.provider === "local"
              ? "同意将本次录音和当前跟读文字上传到本站服务器，完成读音比对；不发送给第三方语音服务。"
              : "同意将本次录音和当前跟读文字发送给 Azure Speech 进行发音评测。"}
          </label>
          {!capture.supported && (
            <p role="status">
              此浏览器暂不支持跟读录音，请使用支持麦克风录音的浏览器。
            </p>
          )}
          <div className="pronunciation-actions">
            {capture.phase === "recording" ? (
              <button className="primary-button" onClick={capture.finish}>
                {capabilities.provider === "local" ? "结束校验" : "结束并评测"}
              </button>
            ) : (
              <button
                className="primary-button"
                disabled={!canStart}
                onClick={start}
              >
                {result ? "再读一次" : "开始跟读"}
              </button>
            )}
            {busy && (
              <button
                onClick={() => {
                  cancel();
                  setNotice("已取消本次跟读。");
                }}
              >
                取消
              </button>
            )}
          </div>
          {busy && (
            <p role="status">
              {submitting
                ? capabilities.provider === "local"
                  ? "正在比对听到的声音，请稍候…"
                  : "正在校验本次声音…"
                : capture.phase === "recording"
                  ? `正在听你读 · ${capture.elapsed} / 30 秒`
                  : capture.phase === "processing"
                    ? "正在整理录音…"
                    : "正在开启麦克风…"}
            </p>
          )}
        </>
      )}
      {issue && <p role="status">{issue}</p>}
      {(error || capture.error) && (
        <p className="pronunciation-error" role="alert">
          {error || capture.error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {result && (
        <PronunciationFeedback
          result={result}
          disabled={busy || suspended}
          onListen={onListen}
          onRetry={retry}
        />
      )}
    </section>
  );
}

function safeApiMessage(error: ApiError): string {
  if (error.code === "PRONUNCIATION_SILENCE")
    return "这次没有听到清晰的人声，请靠近麦克风重新跟读；没有生成分数。";
  if (error.status === 409)
    return "这次录音已提交过，未重复消耗额度。请重新跟读后再评测。";
  if (error.status === 429)
    return "评测正在使用中或免费额度已达上限，请稍后再试。";
  if (error.status === 401 || error.status === 403)
    return "登录状态或权限已变化，请重新登录后再跟读。";
  if (error.status === 503) return "发音校验服务暂不可用，请稍后再试。";
  if (error.status === 400 || error.status === 413)
    return "这次录音或文字不符合评测要求，请选择短句并重新录制。";
  return "这次评测未完成，请检查网络后重新跟读；不会自动重复提交。";
}
