import { useEffect, useMemo, useRef, useState } from "react";
import { Star, Volume2 } from "lucide-react";
import { playExample, playWord, stopVocabAudio } from "./audio";
import SentenceBuilder from "./SentenceBuilder";
import {
  answer,
  distractors,
  introduce,
  markKnown,
  shuffled,
  toggleBook,
  type SessionItem,
  type SessionPlan,
} from "./engine";
import type { Support } from "../study/support";
import type { ExerciseKind, VocabState, VocabWord } from "./types";

interface QueueItem extends SessionItem {
  /** A repeat after a wrong answer: it must be answered, but is not scored again. */
  retry?: boolean;
}

interface Props {
  words: VocabWord[];
  state: VocabState;
  plan: SessionPlan;
  today: string;
  seed: number;
  /** "en": English definitions replace Chinese glosses; Chinese stays one tap away. */
  support: Support;
  change: (update: (state: VocabState) => VocabState) => void;
  notify: (message: string) => void;
  onDone: (summary: {
    fresh: number;
    reviews: number;
    correct: number;
  }) => void;
}

const kindLabel: Record<ExerciseKind, string> = {
  intro: "新词",
  sight: "看词选义",
  sound: "听音选义",
  cloze: "听句填词",
  recall: "看义选词",
  build: "听句排词",
};

/** One sitting: due reviews first, then new words, each new word checked once before the end. */
export default function VocabSession({
  words,
  state,
  plan,
  today,
  seed,
  support,
  change,
  notify,
  onDone,
}: Props) {
  const english = support === "en";
  const [showGloss, setShowGloss] = useState(false);
  const initial = useMemo<QueueItem[]>(
    () => [
      ...plan.reviews,
      ...plan.fresh.map((rank) => ({ rank, kind: "intro" as const })),
    ],
    [plan],
  );
  const [queue, setQueue] = useState<QueueItem[]>(initial);
  const [position, setPosition] = useState(0);
  const [picked, setPicked] = useState<number | "unknown" | null>(null);
  const [showZh, setShowZh] = useState(false);
  const tally = useRef({ fresh: 0, reviews: 0, correct: 0 });
  const feedback = useRef<HTMLDivElement | null>(null);
  // On phones the "next" button can sit below the fold once feedback appears.
  useEffect(() => {
    if (picked !== null)
      feedback.current?.scrollIntoView?.({
        block: "nearest",
        behavior: "smooth",
      });
  }, [picked]);

  const item = queue[position];
  const word = item ? words[item.rank - 1] : undefined;

  const options = useMemo(() => {
    if (!item || !word || item.kind === "intro" || item.kind === "build")
      return [];
    const byWord = item.kind === "cloze" || item.kind === "recall";
    const keyOf = (rank: number) =>
      byWord
        ? words[rank - 1].word.toLowerCase()
        : english
          ? words[rank - 1].def
          : words[rank - 1].zh;
    const others = distractors(item.rank, seed + position, keyOf);
    return shuffled([item.rank, ...others], seed + position * 31 + item.rank);
  }, [item, word, words, seed, position]);

  // Sound-first: the audio plays before anything can be read.
  useEffect(() => {
    if (!item || !word) return;
    if (item.kind === "intro" || item.kind === "sound") playWord(word, notify);
    else if (item.kind === "cloze" || item.kind === "build")
      playExample(word, notify);
    return stopVocabAudio;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, queue.length]);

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
  const requeue = (entry: QueueItem) =>
    setQueue((list) => {
      const copy = [...list];
      // Come back after a few other cards, not immediately.
      copy.splice(Math.min(copy.length, position + 4), 0, entry);
      return copy;
    });

  const choose = (choice: number | "unknown") => {
    if (picked !== null) return;
    setPicked(choice);
    const correct = choice === item.rank;
    if (!item.retry) {
      tally.current.reviews += 1;
      if (correct) tally.current.correct += 1;
      change((current) => answer(current, item.rank, correct, today));
    }
    if (!correct) requeue({ rank: item.rank, kind: "sight", retry: true });
    if (item.kind !== "sound") playWord(word, notify);
  };

  const starred = state.book.includes(item.rank);
  const star = (
    <button
      type="button"
      className="vocab-star"
      aria-pressed={starred}
      aria-label={starred ? "从生词本移除" : "加入生词本"}
      onClick={() => change((current) => toggleBook(current, item.rank))}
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
          <small>新词 · 第 {word.rank} 常用</small>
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
              setQueue((list) => [...list, { rank: item.rank, kind: "sight" }]);
              next();
            }}
          >
            学这个词
          </button>
          <button
            type="button"
            onClick={() => {
              change((current) => markKnown(current, item.rank, today));
              next();
            }}
          >
            我已经会了
          </button>
        </div>
        <p className="script-note">
          选“我已经会了”会跳过练习，两周后抽查一次确认。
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
          {kindLabel[item.kind]}
          {item.retry ? " · 再来一次" : ""}
        </small>
        {star}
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
        </div>
      )}
    </section>
  );
}
