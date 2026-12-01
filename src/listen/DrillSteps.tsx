import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Volume2 } from "lucide-react";
import SpeechDraft from "../conversation/SpeechDraft";
import { useSupport } from "../study/support";
import { loadLookup } from "../vocab/lookup";
import SentenceBuilder from "../vocab/SentenceBuilder";
import {
  answerTokens,
  compareToReference,
  keywordCoverage,
  type Verdict,
} from "./answers";
import type { ListenEpisode, ListenEpisodeExtra } from "./types";

type Source = "typed" | "transcript";
type Same = (a: string, b: string) => boolean;

/** Inflected forms count as the same word once the lemma list has loaded. */
function useSameWord(): Same {
  const [same, setSame] = useState<Same>(
    () => (a: string, b: string) => a === b,
  );
  useEffect(() => {
    let alive = true;
    void loadLookup().then((find) => {
      if (!alive) return;
      setSame(() => (a: string, b: string) => {
        if (a === b) return true;
        const left = find(a),
          right = find(b);
        return Boolean(left && right && left.rank === right.rank);
      });
    });
    return () => {
      alive = false;
    };
  }, []);
  return same;
}

/** Bring feedback into view once it appears (it can be below the fold on phones). */
function useReveal(shown: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (shown)
      ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [shown]);
  return ref;
}

/** Type an answer, or dictate one and confirm the transcript. Nothing is sent to a model. */
function AnswerBox({
  label,
  rows = 2,
  disabled,
  sessionKey,
  notify,
  onBeforeSpeech,
  onSubmit,
}: {
  label: string;
  rows?: number;
  disabled: boolean;
  sessionKey: string;
  notify: (message: string) => void;
  onBeforeSpeech: () => void;
  onSubmit: (text: string, source: Source) => void;
}) {
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source>("typed");
  return (
    <div className="listen-answer">
      <label>
        <span>{label}</span>
        <textarea
          lang="en"
          rows={rows}
          value={text}
          maxLength={600}
          disabled={disabled}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="用英文写下你会怎么说"
          onChange={(event) => {
            setText(event.target.value);
            setSource("typed");
          }}
        />
      </label>
      {!disabled && (
        <>
          <details className="listen-speech">
            <summary>改用语音输入</summary>
            <SpeechDraft
              sessionKey={sessionKey}
              notify={notify}
              onBeforeStart={onBeforeSpeech}
              onConfirm={(value) => {
                setText(value);
                setSource("transcript");
              }}
            />
          </details>
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              disabled={answerTokens(text).length === 0}
              onClick={() => onSubmit(text, source)}
            >
              核对
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onSubmit("", "typed")}
            >
              说不出来，看参考
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const verdictText: Record<Verdict, string> = {
  match: "和参考说法一致。",
  close: "意思接近，对照参考看看差在哪几个词。",
  differs: "和参考说法差得比较多，先看参考，再自己说一遍。",
};

interface DrillItem {
  pattern: number;
  kind: "arrange" | "translate" | "situation";
}

export function PatternStep({
  episode,
  extra,
  repeat,
  sessionKey,
  notify,
  onPlay,
  onStop,
  onFinish,
}: {
  episode: ListenEpisode;
  extra: ListenEpisodeExtra;
  /** A later visit gets the second situation for each pattern. */
  repeat: boolean;
  sessionKey: string;
  notify: (message: string) => void;
  onPlay: (name: string, text: string, slow?: boolean) => void;
  onStop: () => void;
  onFinish: (items: number, firstTry: number) => void;
}) {
  const items = useMemo<DrillItem[]>(
    () =>
      episode.patterns.flatMap((_, pattern) =>
        (["arrange", "translate", "situation"] as const).map((kind) => ({
          pattern,
          kind,
        })),
      ),
    [episode],
  );
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<ReactNode | null>(null);
  const [seed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const firstTry = useRef(0);
  const reveal = useReveal(result !== null);
  const english = useSupport() === "en";
  const same = useSameWord();

  const item = items[index];
  const pattern = episode.patterns[item.pattern];
  const drill = extra.patterns[item.pattern];
  const situation = drill.situations[repeat ? 1 : 0];
  const exampleAudio = (example: number) =>
    `p${episode.n}-${item.pattern}-${example}`;
  const situationAudio = `s${episode.n}-${item.pattern}-${repeat ? 1 : 0}`;

  useEffect(() => {
    if (item.kind === "arrange")
      onPlay(exampleAudio(0), pattern.examples[0].en);
    else if (item.kind === "translate" && english)
      onPlay(exampleAudio(1), pattern.examples[1].en);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const next = () => {
    onStop();
    setResult(null);
    if (index + 1 < items.length) setIndex(index + 1);
    else onFinish(items.length, firstTry.current);
  };
  const reference = (text: string, zh: string, audio: string) => (
    <p className="listen-reference">
      <span lang="en">{text}</span>
      <button
        type="button"
        className="lq-icon"
        aria-label="听参考说法"
        onClick={() => onPlay(audio, text)}
      >
        <Volume2 size={17} aria-hidden="true" />
      </button>
      <small>{zh}</small>
    </p>
  );

  return (
    <section className="lq-card" aria-label="句型练习">
      <div
        className="vocab-progress"
        aria-label={`第 ${index + 1} 项，共 ${items.length} 项`}
      >
        <span style={{ width: `${(index / items.length) * 100}%` }} />
      </div>
      <header className="listen-pattern-head">
        <small>
          句型 {item.pattern + 1}/3 ·{" "}
          {
            { arrange: "照样说", translate: "换词说", situation: "看情境说" }[
              item.kind
            ]
          }
        </small>
        <strong lang="en">{pattern.en}</strong>
        <span>{pattern.zh}</span>
      </header>

      {item.kind === "arrange" && (
        <>
          <div className="listen-toolbar">
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onPlay(exampleAudio(0), pattern.examples[0].en)}
            >
              <Volume2 size={15} aria-hidden="true" /> 再听一遍
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() =>
                onPlay(exampleAudio(0), pattern.examples[0].en, true)
              }
            >
              慢速
            </button>
          </div>
          <p className="lq-note">
            听这句话，把词排成句子，然后自己出声说一遍。
          </p>
          <SentenceBuilder
            key={index}
            sentence={pattern.examples[0].en}
            seed={seed + index}
            disabled={result !== null}
            onSubmit={(correct) => {
              if (correct) firstTry.current += 1;
              setResult(
                <>
                  <p role="status">
                    {correct ? "排对了。" : "顺序不对，看看参考："}
                  </p>
                  {reference(
                    pattern.examples[0].en,
                    pattern.examples[0].zh,
                    exampleAudio(0),
                  )}
                </>,
              );
            }}
          />
        </>
      )}

      {item.kind === "translate" && (
        <>
          {english ? (
            <div className="listen-toolbar">
              <button
                type="button"
                className="lq-secondary"
                onClick={() => onPlay(exampleAudio(1), pattern.examples[1].en)}
              >
                <Volume2 size={15} aria-hidden="true" /> 听这句话
              </button>
              <button
                type="button"
                className="lq-secondary"
                onClick={() =>
                  onPlay(exampleAudio(1), pattern.examples[1].en, true)
                }
              >
                慢速
              </button>
            </div>
          ) : (
            <p className="listen-cue">{pattern.examples[1].zh}</p>
          )}
          <AnswerBox
            key={index}
            label={
              english
                ? "听完后不看文字，凭记忆把这句话说出来"
                : "用这个句型说出上面的意思"
            }
            disabled={result !== null}
            sessionKey={`${sessionKey}:p${index}`}
            notify={notify}
            onBeforeSpeech={onStop}
            onSubmit={(text) => {
              const check = compareToReference(pattern.examples[1].en, text);
              if (check.verdict === "match") firstTry.current += 1;
              setResult(
                <>
                  <p role="status">
                    {text
                      ? verdictText[check.verdict]
                      : "没关系，先看参考说法："}
                    {text && check.missing.length > 0 && (
                      <> 没用到：{check.missing.join("、")}</>
                    )}
                  </p>
                  {reference(
                    pattern.examples[1].en,
                    pattern.examples[1].zh,
                    exampleAudio(1),
                  )}
                  <p className="lq-note">
                    这里只对比用词；意思相同的其他说法也可能是对的。
                  </p>
                </>,
              );
            }}
          />
        </>
      )}

      {item.kind === "situation" && (
        <>
          <p
            className="listen-cue"
            lang={english && situation.en ? "en" : undefined}
          >
            {(english && situation.en) || situation.zh}
          </p>
          <AnswerBox
            key={index}
            label="这个情境下你会怎么说？"
            disabled={result !== null}
            sessionKey={`${sessionKey}:s${index}`}
            notify={notify}
            onBeforeSpeech={onStop}
            onSubmit={(text) => {
              const check = keywordCoverage(drill.frame, text, same);
              if (text && check.missed.length === 0) firstTry.current += 1;
              setResult(
                <>
                  <p role="status">
                    {!text
                      ? "没关系，先看一种说法："
                      : check.missed.length === 0
                        ? "用上了这个句型。对照一种参考说法："
                        : `还没用上句型里的：${check.missed.join("、")}。参考：`}
                  </p>
                  {reference(situation.sample, "", situationAudio)}
                  <p className="lq-note">
                    情境题没有唯一答案，这里只检查是否用到了句型的固定词。AI
                    改写建议尚未开通。
                  </p>
                </>,
              );
            }}
          />
        </>
      )}

      {result && (
        <div className="listen-result" ref={reveal}>
          {result}
          <div className="lq-actions">
            <button type="button" className="lq-primary" onClick={next}>
              {index + 1 < items.length ? "下一项" : "去开口回答"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function SpeakStep({
  episode,
  extra,
  sessionKey,
  notify,
  shadow,
  onPlay,
  onStop,
  onFinish,
}: {
  episode: ListenEpisode;
  extra: ListenEpisodeExtra;
  sessionKey: string;
  notify: (message: string) => void;
  /** Optional shadowing block shown once the answers are done. */
  shadow: ReactNode;
  onPlay: (name: string, text: string, slow?: boolean) => void;
  onStop: () => void;
  onFinish: (result: {
    answers: number;
    keywordHits: number;
    keywordTotal: number;
    selfOk: number;
  }) => void;
}) {
  const total = extra.speak.length + 1;
  const [index, setIndex] = useState(0);
  const [showQuestion, setShowQuestion] = useState(false);
  const [answer, setAnswer] = useState<{
    text: string;
    hit: string[];
    missed: string[];
  } | null>(null);
  const tally = useRef({
    answers: 0,
    keywordHits: 0,
    keywordTotal: 0,
    selfOk: 0,
  });
  const [finished, setFinished] = useState(false);
  const reveal = useReveal(answer !== null);
  const same = useSameWord();

  const question = extra.speak[index];
  const retelling = index >= extra.speak.length;

  useEffect(() => {
    if (!retelling && !finished) onPlay(`q${episode.n}-${index}`, question.qEn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const submit = (keywords: string[]) => (text: string) => {
    const check = keywordCoverage(keywords, text, same);
    if (text) tally.current.answers += 1;
    tally.current.keywordHits += check.hit.length;
    tally.current.keywordTotal += keywords.length;
    setAnswer({ text, ...check });
  };
  const rate = (ok: boolean) => {
    if (ok && answer?.text) tally.current.selfOk += 1;
    onStop();
    setAnswer(null);
    setShowQuestion(false);
    if (index + 1 < total) setIndex(index + 1);
    else {
      setFinished(true);
      onFinish(tally.current);
    }
  };

  if (finished)
    return (
      <section className="lq-card" aria-label="开口">
        <h2>开口部分完成了</h2>
        <p className="lq-note">
          回答了 {tally.current.answers}/{total} 题，用到关键词{" "}
          {tally.current.keywordHits}/{tally.current.keywordTotal}{" "}
          个。这是文字层面的核对，不是口语评分。
        </p>
        {shadow}
      </section>
    );

  const keywords = retelling ? extra.retell.keywords : question.keywords;
  const sample = retelling ? extra.retell.sample : question.sample;
  const sampleAudio = retelling ? `r${episode.n}` : `a${episode.n}-${index}`;

  return (
    <section className="lq-card" aria-label="开口">
      <div
        className="vocab-progress"
        aria-label={`第 ${index + 1} 题，共 ${total} 题`}
      >
        <span style={{ width: `${(index / total) * 100}%` }} />
      </div>
      {retelling ? (
        <>
          <header className="listen-pattern-head">
            <small>复述 · 用自己的话讲这一集</small>
            <span>看着下面的关键词，用 3–5 句话把这一集讲出来。</span>
          </header>
          <ul className="listen-keywords" lang="en" aria-label="关键词">
            {extra.retell.keywords.map((word) => (
              <li key={word}>{word}</li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <header className="listen-pattern-head">
            <small>
              回答问题 {index + 1}/{extra.speak.length}
            </small>
          </header>
          <div className="listen-toolbar">
            <button
              type="button"
              className="lq-secondary"
              onClick={() => onPlay(`q${episode.n}-${index}`, question.qEn)}
            >
              <Volume2 size={15} aria-hidden="true" /> 再听问题
            </button>
            {!showQuestion && (
              <button
                type="button"
                className="lq-secondary"
                onClick={() => setShowQuestion(true)}
              >
                看问题文字
              </button>
            )}
          </div>
          {showQuestion && (
            <p className="listen-cue">
              <span lang="en">{question.qEn}</span>
              <small>{question.qZh}</small>
            </p>
          )}
        </>
      )}

      <AnswerBox
        key={index}
        label={retelling ? "你的复述" : "你的回答"}
        rows={retelling ? 5 : 2}
        disabled={answer !== null}
        sessionKey={`${sessionKey}:q${index}`}
        notify={notify}
        onBeforeSpeech={onStop}
        onSubmit={submit(keywords)}
      />

      {answer && (
        <div className="listen-result" ref={reveal}>
          <p role="status">
            {!answer.text
              ? "没关系，先看参考："
              : `用到关键词 ${answer.hit.length}/${keywords.length} 个${
                  answer.missed.length
                    ? `，没用到：${answer.missed.join("、")}`
                    : ""
                }。`}
          </p>
          <p className="listen-reference">
            <span lang="en">{sample}</span>
            <button
              type="button"
              className="lq-icon"
              aria-label="听参考说法"
              onClick={() => onPlay(sampleAudio, sample)}
            >
              <Volume2 size={17} aria-hidden="true" />
            </button>
            {retelling && <small>{extra.retell.sampleZh}</small>}
          </p>
          <p className="lq-note">
            关键词只说明内容大致对上了，不判断语法和发音。AI
            改写建议尚未开通。对照参考，自己判断：
          </p>
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              onClick={() => rate(true)}
            >
              我说出来了
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => rate(false)}
            >
              还不行，下次再练
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
