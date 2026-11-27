import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Headphones,
  RotateCcw,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { Exercise } from "../learning/types";
import { speak } from "./ui";

export function ActivityOutcome({
  title,
  message,
  emoji,
  awardedXP,
  phraseCount,
  onClose,
  onRestart,
  busy,
}: {
  title: string;
  message: string;
  emoji: string;
  awardedXP: number;
  phraseCount: number;
  onClose: () => void;
  onRestart: () => void;
  busy: boolean;
}) {
  return (
    <section className="activity-outcome">
      <span className="activity-outcome-art" aria-hidden="true">
        {emoji}
        <i>✦</i>
      </span>
      <div className="eyebrow">ONE MORE THING YOU CAN SAY</div>
      <h2>{title}</h2>
      <p>{message}</p>
      <div className="activity-outcome-stats">
        <span>
          <strong>+{awardedXP} XP</strong>
          <small>{awardedXP ? "本次获得经验" : "本次未新增经验"}</small>
        </span>
        <span>
          <strong>{phraseCount} 个词句</strong>
          <small>可以在背包里温习</small>
        </span>
      </div>
      <p className="activity-outcome-note">
        试着合上屏幕，把刚刚的句子说给自己听。
        <br />
        经验记录练习，开口才让表达越来越熟悉。
      </p>
      <button className="primary-button" onClick={onClose}>
        带着这个表达，继续探索
        <ArrowRight size={17} />
      </button>
      <button
        className="text-button activity-replay"
        disabled={busy}
        onClick={onRestart}
      >
        <RotateCcw size={15} />
        再练一次
      </button>
    </section>
  );
}

export function ActivityRecovery({ onSync }: { onSync: () => void }) {
  return (
    <section className="activity-recovery" role="status">
      <RotateCcw size={28} />
      <h2>学习记录刚刚更新了</h2>
      <p>可能有另一个窗口正在学习。同步最新进度，再从保存的位置继续。</p>
      <button className="primary-button" onClick={onSync}>
        同步最新进度
      </button>
    </section>
  );
}

export function useActivityAudio() {
  useEffect(() => {
    const stop = () => {
      if (document.hidden) window.speechSynthesis?.cancel();
    };
    document.addEventListener("visibilitychange", stop);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      window.speechSynthesis?.cancel();
    };
  }, []);
}

export default function ActivityQuestion({
  exercise,
  answer,
  onChange,
  disabled,
  notify,
}: {
  exercise: Exercise;
  answer: string;
  onChange: (answer: string) => void;
  disabled: boolean;
  notify: (message: string) => void;
}) {
  const [tokens, setTokens] = useState<number[]>([]);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    setTokens([]);
    setReading(false);
  }, [exercise.id]);
  useEffect(() => {
    if (!answer) setTokens([]);
  }, [answer]);
  const select = (next: number[]) => {
    setTokens(next);
    onChange(next.map((index) => exercise.options[index]).join(" "));
  };
  return (
    <div className="activity-question">
      <div className="activity-kicker">
        {exercise.type === "listen" ? (
          <Headphones size={15} />
        ) : (
          <Sparkles size={15} />
        )}
        {exercise.type === "listen"
          ? "听懂一句"
          : exercise.type === "build"
            ? "自己组一句"
            : "换个场景，试试看"}
      </div>
      <h2>{exercise.prompt}</h2>
      {exercise.type === "listen" ? (
        <div className="activity-listen">
          <button
            className="activity-audio-button"
            onClick={() => speak(exercise.english, notify)}
            aria-label="播放题目音频"
          >
            <Volume2 size={30} />
          </button>
          <button
            className="text-button"
            onClick={() => speak(exercise.english, notify, true)}
          >
            听慢一点
          </button>
          <button className="text-button" onClick={() => setReading(!reading)}>
            {reading ? "收起原句" : "无法播放？查看原句"}
          </button>
          {reading && <p lang="en">{exercise.english}</p>}
        </div>
      ) : (
        <div className="activity-example">
          <p>
            {exercise.type === "build"
              ? exercise.translation
              : exercise.english}
          </p>
          <button
            className="icon-button"
            aria-label="朗读例句"
            onClick={() => speak(exercise.english, notify)}
          >
            <Volume2 size={19} />
          </button>
        </div>
      )}
      {exercise.type === "build" ? (
        <>
          <div className="activity-sentence" aria-label="你的句子">
            {tokens.length ? (
              tokens.map((index, position) => (
                <button
                  key={position}
                  disabled={disabled}
                  onClick={() =>
                    select(tokens.filter((_, n) => n !== position))
                  }
                >
                  {exercise.options[index]}
                </button>
              ))
            ) : (
              <span>点选词块，拼成你想说的话</span>
            )}
          </div>
          <div className="activity-word-bank">
            {exercise.options
              .map((word, index) => (
                <button
                  key={index}
                  disabled={disabled || tokens.includes(index)}
                  onClick={() => select([...tokens, index])}
                >
                  {word}
                </button>
              ))
              .reverse()}
            <button
              className="icon-button"
              disabled={disabled || !tokens.length}
              aria-label="重新拼句"
              onClick={() => select([])}
            >
              <RotateCcw size={17} />
            </button>
          </div>
        </>
      ) : (
        <div className="activity-choice-list">
          {exercise.options.map((option, index) => (
            <button
              key={option}
              className={answer === option ? "selected" : ""}
              disabled={disabled}
              onClick={() => onChange(option)}
            >
              <span>{String.fromCharCode(65 + index)}</span>
              <strong>{option}</strong>
              {answer === option && <Check size={17} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
