import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Volume2 } from "lucide-react";
import { ReportLink } from "../account/report-problem";
import type { Aid, Changed } from "../learning/evidence";
import SpeechDraft from "../conversation/SpeechDraft";
import KeepAnswer from "../study/KeepAnswer";
import type { Cause } from "../study/causes";
import type { KeptEntry } from "../study/kept";
import { useSupport } from "../study/support";
import { loadLookup } from "../vocab/lookup";
import SentenceBuilder from "../vocab/SentenceBuilder";
import {
  answerTokens,
  checkPattern,
  patternTitle,
  settingText,
  checkRetelling,
  isPersonalQuestion,
  certain,
  contradiction,
  keywordCoverage,
  needsFix,
  type PatternCheck,
} from "./answers";
import { grammarSlip, slipText } from "../study/grammar";
import { stanceOf } from "../study/stance";
import { orderFeedback } from "./spelling";
import type { ListenEpisode, ListenEpisodeExtra, ListenReview } from "./types";

type Source = "typed" | "transcript";
type Same = (a: string, b: string) => boolean;

/** Inflected forms count as the same word once the lemma list has loaded. */
function useSameWord(): Same {
  const [same, setSame] = useState<Same>(
    () => (a: string, b: string) => a === b,
  );
  useEffect(() => {
    let alive = true;
    void loadLookup()
      .then((find) => {
        if (!alive) return;
        setSame(() => (a: string, b: string) => {
          if (a === b) return true;
          const left = find(a),
            right = find(b);
          return Boolean(left && right && left.rank === right.rank);
        });
      })
      .catch(() => {
        // Exact words still work while the optional forms dictionary is offline.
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
  notice = "",
  sessionKey,
  notify,
  onBeforeSpeech,
  onSubmit,
}: {
  label: string;
  rows?: number;
  disabled: boolean;
  /** Asks for the rest of an unfinished answer. */
  notice?: string;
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
          {notice && (
            <p role="status" className="lq-note">
              {notice}
            </p>
          )}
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

/** One submission. `ok` is null where only the learner can judge, with their verdict in `self`. */
export type OnTry = (
  index: number,
  ok: boolean | null,
  more?: {
    self?: boolean;
    aids?: Aid[];
    variant?: number;
    cause?: Cause;
    changed?: Changed;
  },
) => void;

interface ReviewProps {
  onTry: OnTry;
  review?: ListenReview;
  onResult: (index: number, label: string, ok: boolean) => void;
}

interface DrillItem {
  pattern: number;
  kind: "arrange" | "translate" | "situation";
}

export function PatternStep({
  profileId,
  episode,
  extra,
  review,
  onResult,
  onTry,
  onPeek,
  repeat,
  sessionKey,
  notify,
  onPlay,
  onStop,
  onFinish,
}: ReviewProps & {
  /** Whose kept answers these join. */
  profileId?: string;
  /** The reference is on the screen before the learner has judged their sentence. */
  onPeek?: (index: number, aid: Aid, variant?: number) => void;
  episode: ListenEpisode;
  extra: ListenEpisodeExtra;
  /** A later visit gets the second situation for each pattern. */
  repeat: boolean;
  sessionKey: string;
  notify: (message: string) => void;
  onPlay: (name: string, text: string, slow?: boolean) => void;
  onStop: () => void;
  onFinish: (items: number, firstTry: number, self: number) => void;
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
  const [index, setIndex] = useState(review?.index ?? 0);
  const [result, setResult] = useState<ReactNode | null>(null);
  // Another wording can be just as good, so the learner decides before it is saved.
  const [judge, setJudge] = useState<string | null>(null);
  // What the app can name as off is changed first. The reference waits for a tap.
  const [fix, setFix] = useState(false);
  const [sampleShown, setSampleShown] = useState<ReactNode | null>(null);
  const [open, setOpen] = useState(false);
  const revising = useRef(false);
  /** The reference had been on the screen before the sentence was changed. */
  const peeked = useRef(false);
  const [unfinished, setUnfinished] = useState("");
  const [written, setWritten] = useState<KeptEntry | null>(null);
  const [seed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const firstTry = useRef(0);
  const selfJudged = useRef(0);
  const reveal = useReveal(result !== null);
  const english = useSupport() === "en";

  const item = items[index];
  const pattern = episode.patterns[item.pattern];
  const drill = extra.patterns[item.pattern];
  const variant = review
    ? (review.variant ?? Number(drill.situations[1].zh === review.label))
    : Number(repeat);
  const situation = drill.situations[variant];
  const exampleAudio = (example: number) => {
    const { take } = pattern.examples[example];
    return `p${episode.n}-${item.pattern}-${example}${take ? `v${take}` : ""}`;
  };
  const { take } = situation;
  const situationAudio = `s${episode.n}-${item.pattern}-${variant}${take ? `v${take}` : ""}`;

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
    setJudge(null);
    setFix(false);
    revising.current = false;
    peeked.current = false;
    setWritten(null);
    if (!review && index + 1 < items.length) setIndex(index + 1);
    else onFinish(items.length, firstTry.current, selfJudged.current);
  };
  const slot = item.kind === "situation" ? { variant } : {};
  /** The app compared the answer. An empty one means the reference was shown first. */
  const record = (
    ok: boolean,
    label: string,
    given: boolean,
    cause?: Cause,
  ) => {
    if (ok) firstTry.current += 1;
    onTry(index, ok, {
      ...slot,
      ...(given ? {} : { aids: ["answer"] }),
      ...(cause ? { cause } : {}),
    });
    onResult(index, label, ok);
  };
  /** The learner compared it. That is worth keeping, but it is not a checked answer. */
  const judged = (ok: boolean, label: string, changed?: Changed) => {
    onTry(index, null, {
      ...slot,
      self: ok,
      ...(changed ? { changed } : {}),
      ...(revising.current
        ? { aids: [peeked.current ? "answer" : "hint"] }
        : {}),
    });
    // After a correction the first try stays what it was, and the question comes back tomorrow.
    if (revising.current) return;
    if (ok) selfJudged.current += 1;
    onResult(index, label, ok);
  };
  /** Back to the same sentence, with the learner's words still in the box. */
  const revise = () => {
    // Going back to a sentence is no verdict on it.
    if (judge !== null) judged(false, judge, fix ? "told" : "edit");
    if (open) peeked.current = true;
    revising.current = true;
    setResult(null);
    setJudge(null);
    setFix(false);
    setWritten(null);
  };
  /** Shows feedback, or keeps the box open while the sentence is unfinished. */
  const answer = (
    kind: "translate" | "situation",
    text: string,
    sample: string,
    zh: string,
    shown: ReactNode,
  ) => {
    const check: PatternCheck = text
      ? checkPattern(
          kind,
          drill.frame,
          sample,
          text,
          kind === "situation"
            ? settingText(situation.en ?? "", situation.zh)
            : "",
          pattern.en,
        )
      : { outcome: "wrong", message: "没关系，先看参考说法。" };
    if (check.outcome === "incomplete") return setUnfinished(check.message);
    setUnfinished("");
    const off = Boolean(text) && needsFix(check);
    setFix(off);
    setOpen(!off);
    setSampleShown(shown);
    // Compared but not judged yet: leaving now must not hide what was on the screen.
    if (check.outcome === "self")
      onPeek?.(
        index,
        off ? "hint" : "answer",
        item.kind === "situation" ? variant : undefined,
      );
    if (check.outcome === "self") setJudge(zh);
    else if (revising.current)
      onTry(index, check.outcome === "match", {
        ...slot,
        aids: [text && !peeked.current ? "hint" : "answer"],
      });
    else record(check.outcome === "match", zh, Boolean(text), check.cause);
    if (text)
      setWritten({
        title: `句型 · ${pattern.en}`,
        prompt: zh,
        answer: text,
        sample,
      });
    setResult(<p role="status">{check.message}</p>);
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
            { arrange: "照样说", translate: "换词说", situation: "看情景说" }[
              item.kind
            ]
          }
        </small>
        <strong lang="en">
          {item.kind === "translate"
            ? patternTitle(pattern.en, drill.frame, pattern.examples[1].en)
            : pattern.en}
        </strong>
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
            onSubmit={(correct, text) => {
              record(
                correct,
                pattern.examples[0].zh,
                Boolean(text),
                correct || !text ? undefined : "order",
              );
              setResult(
                <>
                  <p role="status">
                    {correct
                      ? "排对了。"
                      : text
                        ? orderFeedback(pattern.examples[0].en, text)
                        : "没关系，对照参考再听一遍。"}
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
            notice={unfinished}
            onSubmit={(text) =>
              answer(
                "translate",
                text,
                pattern.examples[1].en,
                pattern.examples[1].zh,
                reference(
                  pattern.examples[1].en,
                  pattern.examples[1].zh,
                  exampleAudio(1),
                ),
              )
            }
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
            label="这个情景下你会怎么说？"
            disabled={result !== null}
            sessionKey={`${sessionKey}:s${index}`}
            notify={notify}
            onBeforeSpeech={onStop}
            notice={unfinished}
            onSubmit={(text) =>
              answer(
                "situation",
                text,
                situation.sample,
                situation.zh,
                reference(situation.sample, "", situationAudio),
              )
            }
          />
        </>
      )}

      {result && (
        <div className="listen-result" ref={reveal}>
          {result}
          {item.kind !== "arrange" && open && sampleShown}
          {written && profileId && open && (
            <KeepAnswer profile={profileId} entry={written} />
          )}
          <div className="lq-actions">
            {fix && (!open || judge !== null) ? (
              <>
                <button type="button" className="lq-primary" onClick={revise}>
                  修改后再试
                </button>
                {!open ? (
                  <button
                    type="button"
                    className="lq-secondary"
                    onClick={() => setOpen(true)}
                  >
                    看参考说法
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="lq-secondary"
                      onClick={() => {
                        judged(false, judge!);
                        next();
                      }}
                    >
                      明天再练这题
                    </button>
                    <button
                      type="button"
                      className="lq-secondary"
                      onClick={() => {
                        judged(true, judge!);
                        next();
                      }}
                    >
                      我的意思也对
                    </button>
                  </>
                )}
              </>
            ) : judge !== null ? (
              <>
                <button
                  type="button"
                  className="lq-primary"
                  onClick={() => {
                    judged(true, judge);
                    next();
                  }}
                >
                  意思对，算会了
                </button>
                <button type="button" className="lq-secondary" onClick={revise}>
                  再改一改
                </button>
                <button
                  type="button"
                  className="lq-secondary"
                  onClick={() => {
                    judged(false, judge);
                    next();
                  }}
                >
                  明天再练这题
                </button>
              </>
            ) : (
              <button type="button" className="lq-primary" onClick={next}>
                {review
                  ? "返回小结"
                  : index + 1 < items.length
                    ? "下一项"
                    : "去开口回答"}
              </button>
            )}
          </div>
          <ReportLink
            where={`句型 · 第 ${episode.n} 集《${episode.titleZh}》第 ${index + 1} 题 · ${pattern.en}`}
          />
        </div>
      )}
    </section>
  );
}

export function SpeakStep({
  episode,
  extra,
  review,
  onResult,
  onTry,
  sessionKey,
  notify,
  shadow,
  onPlay,
  onStop,
  onFinish,
}: ReviewProps & {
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
  const [index, setIndex] = useState(review?.index ?? 0);
  const [showQuestion, setShowQuestion] = useState(false);
  /** The same answer is being added to, so it is not counted a second time. */
  const extend = () => {
    tally.current.answers -= 1;
    tally.current.keywordHits -= answer!.hit.length;
    tally.current.keywordTotal -= extra.retell.keywords.length;
    setAnswer(null);
  };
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
  const personal = !retelling && isPersonalQuestion(question.qEn);

  useEffect(() => {
    if (!retelling && !finished) onPlay(`q${episode.n}-${index}`, question.qEn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const [unfinished, setUnfinished] = useState("");
  const submit = (keywords: string[]) => (text: string) => {
    const retold = retelling && text ? checkRetelling(keywords, text) : null;
    if (retold?.incomplete) return setUnfinished(retold.message);
    setUnfinished("");
    const named = keywordCoverage(keywords, text, same);
    // "not by the window" does not use the window as the answer does.
    const ruledOut = named.hit.filter((word) => stanceOf(text, word) === "no");
    const check = {
      hit: named.hit.filter((word) => !ruledOut.includes(word)),
      missed: [...named.missed, ...ruledOut],
    };
    if (text) tally.current.answers += 1;
    tally.current.keywordHits += check.hit.length;
    tally.current.keywordTotal += keywords.length;
    if (!text) onTry(index, false, { aids: ["answer"] });
    setAnswer({ text, ...check });
  };
  const rate = (ok: boolean) => {
    if (ok && answer?.text) tally.current.selfOk += 1;
    if (answer?.text) onTry(index, null, { self: ok });
    onResult(
      index,
      retelling ? "用自己的话复述这一集" : question.qZh,
      Boolean(ok && answer?.text),
    );
    onStop();
    setAnswer(null);
    setShowQuestion(false);
    if (!review && index + 1 < total) setIndex(index + 1);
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
          回答了 {tally.current.answers} 题，自己觉得能说出来的有{" "}
          {tally.current.selfOk} 题。
        </p>
        {shadow}
      </section>
    );

  const keywords = retelling
    ? extra.retell.keywords
    : personal
      ? []
      : question.keywords;
  const sample = retelling ? extra.retell.sample : question.sample;
  // The sample is one possible answer. Only the same sentence turned round is pointed out.
  const turned =
    answer?.text && !retelling && !personal
      ? certain(contradiction(sample, answer.text))
      : null;
  const slip = answer?.text && !turned ? grammarSlip(answer.text) : null;
  const against = turned ?? (slip ? { message: slipText(slip) } : null);
  /** Back to the sentence. It was one answer, so it is not counted twice. */
  const revise = () => {
    tally.current.answers -= 1;
    tally.current.keywordHits -= answer!.hit.length;
    tally.current.keywordTotal -= keywords.length;
    onTry(index, null, { self: false, changed: "told" });
    setAnswer(null);
  };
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
            <span>
              用 3–5
              句话讲清谁在什么地方、发生了什么、最后怎样。下面的词只作提示。
            </span>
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
        notice={unfinished}
        sessionKey={`${sessionKey}:q${index}`}
        notify={notify}
        onBeforeSpeech={onStop}
        onSubmit={submit(keywords)}
      />

      {answer && (
        <div className="listen-result" ref={reveal}>
          <p role="status">
            {!answer.text
              ? "先听听参考说法，再试一次。"
              : personal
                ? "这是开放题。说出自己的想法就好，可以和示例完全不同。"
                : retelling
                  ? checkRetelling(keywords, answer.text).message
                  : (against?.message ??
                    "对照参考，检查有没有答到问题的重点。不同说法也可以。")}
          </p>
          {answer.text && !personal && answer.hit.length > 0 && (
            <p className="lq-note">
              你用到了 {answer.hit.join("、")}。也可以用近义词。
            </p>
          )}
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
            请自己判断能否独立说出。这次自评不代表语法或发音成绩。
          </p>
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              onClick={() =>
                against ? revise() : answer.text ? rate(true) : setAnswer(null)
              }
            >
              {against ? "修改后再试" : answer.text ? "我说出来了" : "再试一次"}
            </button>
            {retelling && answer.text && (
              <button type="button" className="lq-secondary" onClick={extend}>
                继续补写
              </button>
            )}
            {against && (
              <button
                type="button"
                className="lq-secondary"
                onClick={() => rate(true)}
              >
                我的意思也对
              </button>
            )}
            <button
              type="button"
              className="lq-secondary"
              onClick={() => rate(false)}
            >
              还不行，下次再练
            </button>
          </div>
          <ReportLink
            where={`开口说 · 第 ${episode.n} 集《${episode.titleZh}》第 ${index + 1} 题`}
          />
        </div>
      )}
    </section>
  );
}
