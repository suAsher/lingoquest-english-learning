import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiCall } from "../account/api";
import { useGuestSignIn } from "../account/guest-entry";
import {
  playPracticeSequence,
  registerNarration,
  stopPracticeAudio,
} from "../practice/audio";
import { sentenceAudioUrl } from "./audio";
import {
  EXAMPLES,
  lessonFor,
  lessonGroups,
  lessons,
  openLesson,
} from "./library";
import { MAX_SENTENCE, readInput, type SentenceAnalysis } from "./schema";
import SentenceView from "./SentenceView";
import "./sentence.css";

interface Capabilities {
  enabled: boolean;
  reason: "not_configured" | "quota_reached" | null;
  remaining: number;
  daily: number;
  consentVersion: string;
}
/** What another page hands over: a sentence to translate, or English that must stay as it is. */
export interface SentenceSource {
  zh: string;
  en?: string;
}
const AGREED = "lingoquest.sentence-consent";

export default function SentenceStudio({
  api,
  notify,
  source,
}: {
  api?: ApiCall;
  notify: (message: string) => void;
  source?: SentenceSource;
}) {
  const [text, setText] = useState(source?.zh ?? "");
  const [context, setContext] = useState("");
  const [shown, setShown] = useState<{
    analysis: SentenceAnalysis;
    generated: boolean;
  } | null>(null);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [agreed, setAgreed] = useState(
    () => localStorage.getItem(AGREED) === "1",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Only the latest request may fill the page. */
  const latest = useRef(0);
  const cancel = useRef<AbortController | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const openSignIn = useGuestSignIn();

  const refresh = useCallback(async () => {
    if (!api) return setCaps(null);
    try {
      setCaps(await api("/api/me/sentence/capabilities"));
    } catch {
      // The prepared sentences work without it.
      setCaps(null);
    }
  }, [api]);
  // Another account starts with an empty page and its own number of sentences.
  useEffect(() => {
    void refresh();
    return () => {
      latest.current += 1;
      cancel.current?.abort();
      stopPracticeAudio();
    };
  }, [refresh]);

  const speak = (line: string, slow = false) => {
    const url = sentenceAudioUrl(line);
    if (url) registerNarration([{ text: line, url }]);
    void playPracticeSequence([line], notify, slow);
  };
  const show = (analysis: SentenceAnalysis, generated: boolean) => {
    setShown({ analysis, generated });
    setError("");
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  const stop = () => {
    latest.current += 1;
    cancel.current?.abort();
    setBusy(false);
  };
  const open = (id: string) => {
    stop();
    const analysis = openLesson(id);
    if (!analysis) return;
    setText(analysis.originalText);
    show(analysis, false);
  };
  const analyse = async (
    value = text,
    en = source?.zh === value ? source.en : undefined,
  ) => {
    if (busy) return;
    const input = readInput(value);
    if (!input.ok) return setError(input.message);
    const known = en || context.trim() ? null : lessonFor(input.zh);
    if (known) return open(known);
    if (!api)
      return setError("拆自己写的句子要先登录。准备好的例句不登录也能看。");
    if (caps && !caps.enabled)
      return setError(
        caps.reason === "quota_reached"
          ? "今天的次数用完了，明天再来。准备好的例句随时可以看。"
          : "拆自己写的句子暂未开通，可以先看准备好的例句。",
      );
    if (!agreed)
      return setError("请先勾选下面的说明，同意把这句话发给分析服务。");
    const turn = (latest.current += 1);
    const controller = new AbortController();
    cancel.current = controller;
    setBusy(true);
    setError("");
    try {
      const analysis = (await api("/api/me/sentence", {
        method: "POST",
        body: {
          requestId: crypto.randomUUID(),
          zh: input.zh,
          consentVersion: caps?.consentVersion ?? "sentence-v1",
          ...(en ? { en } : {}),
          ...(context.trim() ? { context: context.trim() } : {}),
        },
        signal: controller.signal,
      })) as SentenceAnalysis;
      // The sentence was changed or another one opened in the meantime.
      if (turn !== latest.current) return;
      show(analysis, true);
    } catch (reason) {
      if (turn !== latest.current) return;
      setError(
        reason instanceof Error && reason.name !== "AbortError"
          ? reason.message
          : "这次没有分析成功，句子还在，请重试。",
      );
    } finally {
      if (turn === latest.current) setBusy(false);
      void refresh();
    }
  };

  return (
    <div className="lq-page sentence-studio" ref={top}>
      <header className="lq-heading">
        <h1>中英拆句</h1>
        <p>输入中文，看懂英语怎么说。</p>
      </header>

      {shown ? (
        <>
          <div className="lq-actions">
            <button type="button" onClick={() => setShown(null)}>
              换一句
            </button>
            {shown.generated && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void analyse()}
              >
                {busy ? "正在分析…" : "重新分析"}
              </button>
            )}
          </div>
          {error && (
            <p className="lq-error" role="alert">
              {error}
            </p>
          )}
          <SentenceView
            key={shown.analysis.originalText + shown.analysis.translation}
            analysis={shown.analysis}
            generated={shown.generated}
            speak={speak}
            notify={notify}
            onPractice={(zh) => {
              setText(zh);
              setContext("");
              setShown(null);
              void analyse(zh, undefined);
            }}
          />
        </>
      ) : (
        <>
          <section className="lq-card">
            <label className="sentence-input">
              <span>你想说的中文</span>
              <textarea
                value={text}
                rows={3}
                placeholder="输入一句你想用英语表达的话。"
                onChange={(event) => {
                  // A changed sentence makes the answer under way useless.
                  if (busy) stop();
                  setText(event.target.value);
                  setError("");
                }}
              />
              <small>
                {[...text.trim()].length}/{MAX_SENTENCE}
              </small>
            </label>
            {source?.en && source.zh === text && (
              <p className="lq-note">
                会按这句英文来讲，不重新翻译：<span lang="en">{source.en}</span>
              </p>
            )}
            <details>
              <summary>补充是什么场合（可不填）</summary>
              <input
                aria-label="场合"
                value={context}
                maxLength={100}
                placeholder="比如：对老板说，想客气一点"
                onChange={(event) => setContext(event.target.value)}
              />
            </details>
            {error && (
              <p className="lq-error" role="alert">
                {error}
              </p>
            )}
            <div className="lq-actions">
              <button
                type="button"
                className="lq-primary"
                disabled={busy || !text.trim()}
                onClick={() => void analyse()}
              >
                {busy
                  ? "正在分析，大约半分钟…"
                  : error
                    ? "再试一次"
                    : "翻译并拆解"}
              </button>
              {busy ? (
                <button type="button" onClick={stop}>
                  停止
                </button>
              ) : (
                text && (
                  <button
                    type="button"
                    onClick={() => {
                      setText("");
                      setError("");
                    }}
                  >
                    清空
                  </button>
                )
              )}
            </div>
            {api ? (
              caps?.enabled && (
                <label className="sentence-consent">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(event) => {
                      setAgreed(event.target.checked);
                      localStorage.setItem(
                        AGREED,
                        event.target.checked ? "1" : "0",
                      );
                    }}
                  />
                  <span>
                    同意把这句话发给 AI
                    分析服务（DeepSeek）。本站不保存句子和结果。请不要写真实姓名、电话、密码等私人信息。今天还可以分析{" "}
                    {caps.remaining} 句。
                  </span>
                </label>
              )
            ) : (
              <p className="lq-note">
                拆自己写的句子要先登录。下面准备好的句子可以直接看。
                {openSignIn && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={openSignIn}
                  >
                    登录 / 注册
                  </button>
                )}
              </p>
            )}
            <div className="sentence-examples" role="group" aria-label="示例">
              {EXAMPLES.map((id) => (
                <button key={id} type="button" onClick={() => open(id)}>
                  {lessons.find((item) => item.id === id)!.zh}
                </button>
              ))}
            </div>
          </section>
          <section className="lq-card">
            <h2>准备好的句子</h2>
            <p className="lq-note">
              {lessons.length} 句，讲解都事先写好并校对过，不用等，也不算次数。
            </p>
            {(["scene", "grammar"] as const).map((by) => (
              <div key={by}>
                <h3>{by === "scene" ? "按场景" : "按语法"}</h3>
                {lessonGroups[by].map((group) => (
                  <details key={group}>
                    <summary>{group}</summary>
                    <ul className="sentence-lessons">
                      {lessons
                        .filter((item) => item.group === group)
                        .map((item) => (
                          <li key={item.id}>
                            <button type="button" onClick={() => open(item.id)}>
                              <strong>{item.zh}</strong>
                              <small lang="en">{item.en}</small>
                            </button>
                          </li>
                        ))}
                    </ul>
                  </details>
                ))}
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
