import { useEffect, useMemo, useRef, useState } from "react";
import { Star, Volume2 } from "lucide-react";
import { ReportLink } from "../account/report-problem";
import { playExample, playWord, stopVocabAudio } from "./audio";
import SentenceBuilder from "./SentenceBuilder";
import {
  answer,
  distractors,
  introduce,
  markKnown,
  needsContext,
  requeueMiss,
  scoreAnswer,
  sessionQueue,
  sessionTally,
  swapKnown,
  shuffled,
  type SessionItem,
  type SessionPlan,
  type SessionTally,
  isSavedAs,
} from "./engine";
import type { Support } from "../study/support";
import type { ExerciseKind, VocabState, VocabWord } from "./types";

interface Props {
  words: VocabWord[];
  state: VocabState;
  plan: SessionPlan;
  today: string;
  seed: number;
  /** "en": English definitions replace Chinese glosses; Chinese stays one tap away. */
  support: Support;
  change: (update: (state: VocabState) => VocabState) => void;
  onStar: (rank: number) => void;
  notify: (message: string) => void;
  onDone: (summary: SessionTally) => void;
}

const kindLabel: Record<ExerciseKind, string> = {
  intro: "新词",
  sight: "看词选义",
  sound: "听音选义",
  cloze: "听句填词",
  recall: "看义选词",
  build: "听句排词",
};

function reviewLabel(item: SessionItem) {
  if (item.retry) return "错词重练";
  if (item.missed) return "上次答错";
  if (item.fromBook) return "生词本复习";
  return item.fresh ? "新词自测" : "到期复习";
}

/** One sitting: due reviews first, then new words, each new word checked once before the end. */
export default function VocabSession({
  words,
  state,
  plan,
  today,
  seed,
  support,
  change,
  onStar,
  notify,
  onDone,
}: Props) {
  const english = support === "en";
  const [showGloss, setShowGloss] = useState(false);
  const [queue, setQueue] = useState<SessionItem[]>(() => sessionQueue(plan));
  const [position, setPosition] = useState(0);
  const [picked, setPicked] = useState<number | "unknown" | null>(null);
  const [showZh, setShowZh] = useState(false);
  const tally = useRef(sessionTally());
  const known = useRef<number[]>([]);
  const feedback = useRef<HTMLDivElement | null>(null);
  // On phones the "next" button can sit below the fold once feedback appears.
  useEffect(() => {
    if (picked !== null)
      feedback.current?.scrollIntoView?.({
        block: "nearest",
        behavior: "smooth",
      });
  }, [picked]);

  // "in" fits several glosses alone. Ask it in its example, and retry it as a blank.
  const queued = queue[position];
  const grammar =
    queued?.kind === "sight" && needsContext(words[queued.rank - 1].word);
  const item: SessionItem | undefined =
    grammar && queued.retry ? { ...queued, kind: "cloze" } : queued;
  const word = item ? words[item.rank - 1] : undefined;

  const options = useMemo(() => {
    if (!item || !word || item.kind === "intro" || item.kind === "build")
      return [];
    const byWord = item.kind === "cloze" || item.kind === "recall";
    const keyOf = (rank: number) =>
      byWord
        ? (item.kind === "cloze" && rank === item.rank
            ? word.form
            : words[rank - 1].word
          ).toLowerCase()
        : english
          ? words[rank - 1].def
          : words[rank - 1].zh;
    const others = distractors(
      item.rank,
      seed + position,
      keyOf,
      (rank) => words[rank - 1].zh,
    );
    return shuffled([item.rank, ...others], seed + position * 31 + item.rank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued, word, words, seed, position, english]);

  // Sound-first: the audio plays before anything can be read.
  useEffect(() => {
    if (!item || !word) return;
    if (item.kind === "intro" || item.kind === "sound") playWord(word, notify);
    else if (item.kind === "cloze" || item.kind === "build")
      playExample(word, notify);
    return stopVocabAudio;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, item?.rank]);

  useEffect(() => {
    if (position >= queue.length) onDone(tally.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, queue.length]);

  if (!item || !word) return null;

  const next = () => {
    setPicked(null);
    setShowZh(false);
    setShowGloss(false);
    setPosition((value) => value + 1);
  };
  const choose = (choice: number | "unknown") => {
    if (picked !== null) return;
    setPicked(choice);
    const correct = choice === item.rank;
    tally.current = scoreAnswer(tally.current, item, correct);
    if (!item.retry)
      change((current) => answer(current, item.rank, correct, today));
    if (!correct) setQueue((list) => requeueMiss(list, position));
    if (item.kind !== "sound") playWord(word, notify);
  };

  const starred = isSavedAs(state, item.rank);
  const star = (
    <button
      type="button"
      className="vocab-star"
      aria-pressed={starred}
      aria-label={starred ? "从生词本移除" : "加入生词本"}
      title={starred ? "从生词本移除" : "加入生词本，明天复习"}
      onClick={() => onStar(item.rank)}
    >
      <Star
        size={18}
        aria-hidden="true"
        fill={starred ? "currentColor" : "none"}
      />
    </button>
  );
  const exampleParts = word.example.split(
    new RegExp(`\\b(${word.form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\b`),
  );
  const progress = (
    <div
      className="vocab-progress"
      aria-label={`第 ${position + 1} 项，共 ${queue.length} 项`}
    >
      <span style={{ width: `${(position / queue.length) * 100}%` }} />
    </div>
  );

  if (item.kind === "intro")
    return (
      <section className="vocab-card" aria-label="新词">
        {progress}
        <header>
          <small>
            新词 · 第 {position + 1} / {queue.length} 项
          </small>
          {star}
        </header>
        <h2 lang="en">{word.word}</h2>
        <p className="vocab-ipa" lang="en">
          /{word.ipa}/
          <button
            type="button"
            aria-label={`听 ${word.word}`}
            onClick={() => playWord(word, notify)}
          >
            <Volume2 size={17} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => playWord(word, notify, true)}>
            慢速
          </button>
        </p>
        {english ? (
          <p className="vocab-zh">
            <span lang="en">{word.def}</span>
            {showGloss ? (
              <small className="vocab-gloss-zh">{word.zh}</small>
            ) : (
              <button
                type="button"
                className="text-button"
                onClick={() => setShowGloss(true)}
              >
                看中文
              </button>
            )}
          </p>
        ) : (
          <p className="vocab-zh">{word.zh}</p>
        )}
        <div className="vocab-example">
          <p lang="en">
            {exampleParts.map((part, index) =>
              part === word.form ? <strong key={index}>{part}</strong> : part,
            )}
            <button
              type="button"
              aria-label="听例句"
              onClick={() => playExample(word, notify)}
            >
              <Volume2 size={15} aria-hidden="true" />
            </button>
          </p>
          {showZh ? (
            <p>{word.exampleZh}</p>
          ) : (
            <button
              type="button"
              className="text-button"
              onClick={() => setShowZh(true)}
            >
              看例句中文
            </button>
          )}
        </div>
        <div className="lq-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              tally.current.fresh += 1;
              change((current) => introduce(current, item.rank, today));
              next();
            }}
          >
            学这个词
          </button>
          <button
            type="button"
            onClick={() => {
              tally.current.known += 1;
              change((current) => markKnown(current, item.rank, today));
              known.current.push(item.rank);
              // Saving takes a moment, so quick taps count from what was tapped.
              const after = known.current.reduce(
                (current, rank) => markKnown(current, rank, today),
                state,
              );
              setQueue((list) => swapKnown(list, position, after, today));
              setShowZh(false);
              setShowGloss(false);
            }}
          >
            我已经会了
          </button>
        </div>
        <p className="script-note">
          选“我已经会了”会换成下一个生词，不占今天的份量，两周后抽查一次。
        </p>
      </section>
    );

  const answered = picked !== null;
  const byWord = item.kind === "cloze" || item.kind === "recall";
  return (
    <section className="vocab-card" aria-label={kindLabel[item.kind]}>
      {progress}
      <header>
        <small>
          {reviewLabel(item)} · {kindLabel[item.kind]} · 第 {position + 1} /{" "}
          {queue.length} 项
        </small>
        {(!item.fromBook || answered) && star}
      </header>

      {item.kind === "sight" && (
        <h2 lang="en">
          {word.word}
          <button
            type="button"
            aria-label={`听 ${word.word}`}
            onClick={() => playWord(word, notify)}
          >
            <Volume2 size={18} aria-hidden="true" />
          </button>
        </h2>
      )}
      {item.kind === "sight" && grammar && (
        <div className="vocab-example">
          <p lang="en">
            {exampleParts.map((part, index) =>
              part === word.form ? <strong key={index}>{part}</strong> : part,
            )}
          </p>
        </div>
      )}
      {item.kind === "sound" && (
        <div className="vocab-listen">
          <button
            type="button"
            className="primary-button"
            onClick={() => playWord(word, notify)}
          >
            <Volume2 size={18} aria-hidden="true" /> 再听一遍
          </button>
          <button type="button" onClick={() => playWord(word, notify, true)}>
            慢速
          </button>
          {answered && <h2 lang="en">{word.word}</h2>}
        </div>
      )}
      {item.kind === "cloze" && (
        <div className="vocab-example">
          <p lang="en">
            {exampleParts.map((part, index) =>
              part === word.form ? (
                <strong key={index}>{answered ? part : "＿＿＿"}</strong>
              ) : (
                part
              ),
            )}
            <button
              type="button"
              aria-label="听例句"
              onClick={() => playExample(word, notify)}
            >
              <Volume2 size={15} aria-hidden="true" />
            </button>
          </p>
          {answered && !english && <p>{word.exampleZh}</p>}
        </div>
      )}
      {item.kind === "recall" && (
        <h2 className="vocab-zh-prompt" lang={english ? "en" : undefined}>
          {english ? word.def : word.zh}
        </h2>
      )}
      {item.kind === "build" && (
        <>
          <div className="vocab-listen">
            <button
              type="button"
              className="primary-button"
              onClick={() => playExample(word, notify)}
            >
              <Volume2 size={18} aria-hidden="true" /> 再听一遍
            </button>
            <button
              type="button"
              onClick={() => playExample(word, notify, true)}
            >
              慢速
            </button>
            {!answered && !showZh && (
              <button
                type="button"
                className="text-button"
                onClick={() => setShowZh(true)}
              >
                看中文提示
              </button>
            )}
          </div>
          {(showZh || (answered && !english)) && (
            <p className="vocab-zh">{word.exampleZh}</p>
          )}
          <SentenceBuilder
            key={`${position}:${item.rank}`}
            sentence={word.example}
            seed={seed + position}
            disabled={answered}
            onSubmit={(correct) => choose(correct ? item.rank : "unknown")}
          />
        </>
      )}

      {item.kind !== "build" && (
        <div className="vocab-options" role="group" aria-label="选项">
          {options.map((rank) => {
            const option = words[rank - 1];
            const label = byWord
              ? rank === item.rank && item.kind === "cloze"
                ? word.form.toLowerCase()
                : option.word
              : english
                ? option.def
                : option.zh;
            const status = !answered
              ? ""
              : rank === item.rank
                ? " is-right"
                : picked === rank
                  ? " is-wrong"
                  : "";
            return (
              <button
                key={rank}
                type="button"
                lang={byWord || english ? "en" : undefined}
                className={`vocab-option${status}`}
                disabled={answered}
                onClick={() => choose(rank)}
              >
                {answered &&
                  (rank === item.rank
                    ? "正确答案 · "
                    : picked === rank
                      ? "你选了 · "
                      : "")}
                {label}
              </button>
            );
          })}
          <button
            type="button"
            className={`vocab-option is-unknown${picked === "unknown" ? " is-wrong" : ""}`}
            disabled={answered}
            onClick={() => choose("unknown")}
          >
            不认识
          </button>
        </div>
      )}

      {answered && (
        <div className="vocab-feedback" role="status" ref={feedback}>
          <p className={picked === item.rank ? "vocab-hit" : "vocab-miss"}>
            {picked === item.rank
              ? item.retry
                ? "这次答对了，明天再巩固。"
                : "答对了！"
              : `${picked === "unknown" ? "这题还没掌握" : "答错了"}，本组会再练一次。`}
          </p>
          <p>
            <strong lang="en">{word.word}</strong>{" "}
            <span lang="en">/{word.ipa}/</span>{" "}
            {english ? <span lang="en">{word.def}</span> : word.zh}
            {english &&
              (showGloss ? (
                <small className="vocab-gloss-zh"> {word.zh}</small>
              ) : (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setShowGloss(true)}
                >
                  看中文
                </button>
              ))}
          </p>
          {item.kind !== "cloze" && (
            <p lang="en" className="vocab-feedback-example">
              {item.kind === "build" && <strong lang="zh">正确语序 · </strong>}
              {word.example}
              <button
                type="button"
                aria-label="听例句"
                onClick={() => playExample(word, notify)}
              >
                <Volume2 size={15} aria-hidden="true" />
              </button>
            </p>
          )}
          <button type="button" className="primary-button" onClick={next}>
            {picked === item.rank ? "下一个" : "记住了，下一个"}
          </button>
          <ReportLink where={`词汇 · ${word.word} · ${kindLabel[item.kind]}`} />
        </div>
      )}
    </section>
  );
}
