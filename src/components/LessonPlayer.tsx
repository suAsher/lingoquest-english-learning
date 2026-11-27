import { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Headphones,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { Lesson } from "../learning/types";
import { isCorrect } from "../learning/engine";
import { Dialog, speak } from "./ui";
import { Fox } from "./Art";

export default function LessonPlayer({
  lesson,
  onClose,
  onFinish,
  notify,
}: {
  lesson: Lesson;
  onClose: () => void;
  onFinish: (correct: number, total: number) => Promise<number | null>;
  notify: (message: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState("");
  const [tokens, setTokens] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);
  const [reward, setReward] = useState<number | null>(null);
  const exercise = lesson.exercises[step];
  const correct = isCorrect(answer, exercise.answer);
  const check = () => {
    if (!answer.trim()) return;
    setChecked(true);
    setResults([...results, correct]);
  };
  const next = async () => {
    if (saving) return;
    if (step === lesson.exercises.length - 1) {
      setSaving(true);
      try {
        const result = await onFinish(
          results.filter(Boolean).length,
          results.length,
        );
        if (result !== null) setReward(result);
      } finally {
        setSaving(false);
      }
      return;
    }
    setStep(step + 1);
    setAnswer("");
    setTokens([]);
    setChecked(false);
    setReading(false);
  };
  const selectToken = (index: number) => {
    const nextTokens = [...tokens, index];
    setTokens(nextTokens);
    setAnswer(nextTokens.map((i) => exercise.options[i]).join(" "));
  };
  return (
    <Dialog
      onClose={onClose}
      title={reward === null ? `${lesson.title} · 练习` : "冒险完成"}
      wide
    >
      {reward !== null ? (
        <div className="lesson-result">
          <span className="eyebrow">ONE SMALL STEP, ONE BIG SMILE</span>
          <div className="result-art">
            <Fox />
            <span>✦</span>
          </div>
          <h2>这一步，走得很棒！</h2>
          <p>你完成了「{lesson.title}」，新的词句已放进记忆背包。</p>
          <div className="result-stats">
            <div>
              <strong>+{reward}</strong>
              <span>探索经验 XP</span>
            </div>
            <div>
              <strong>
                {results.filter(Boolean).length}/{results.length}
              </strong>
              <span>首次答对</span>
            </div>
            <div>
              <strong>{lesson.words.length}</strong>
              <span>温习词句</span>
            </div>
          </div>
          {reward === 0 && (
            <p className="quiet-note">
              今天已领取过这站的经验，重温依然很有意义。
            </p>
          )}
          <div className="result-tip">
            <Lightbulb size={18} />
            <p>再温习一次这些词句，让短暂的相遇变成长期的记忆。</p>
          </div>
          <button className="primary-button" onClick={onClose}>
            收好回忆，继续旅程
            <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <>
          <div className="lesson-top">
            <span>
              {lesson.emoji} {lesson.title}
            </span>
            <span>
              {step + 1} / {lesson.exercises.length}
            </span>
          </div>
          <div className="progress-track lesson-progress">
            <i
              style={{
                width: `${((step + (checked ? 1 : 0)) / lesson.exercises.length) * 100}%`,
              }}
            />
          </div>
          <div className="exercise-body">
            <div className="exercise-type">
              {exercise.type === "listen" ? (
                <Headphones size={16} />
              ) : exercise.type === "build" ? (
                <Sparkles size={16} />
              ) : (
                <Lightbulb size={16} />
              )}
              {exercise.type === "listen"
                ? "听一听 · 认识声音"
                : exercise.type === "build"
                  ? "拼一拼 · 让句子成形"
                  : "想一想 · 理解意思"}
            </div>
            <h2>{exercise.prompt}</h2>
            {exercise.type === "listen" ? (
              <button
                className="listen-orb"
                aria-label="播放题目音频"
                onClick={() => speak(exercise.english, notify)}
              >
                <Volume2 size={35} />
                <span>点我听一听</span>
              </button>
            ) : (
              <div className="exercise-phrase">
                <span>
                  {exercise.type === "build"
                    ? exercise.translation
                    : exercise.english}
                </span>
                <button
                  className="icon-button"
                  aria-label="朗读题目"
                  onClick={() => speak(exercise.english, notify)}
                >
                  <Volume2 size={21} />
                </button>
              </div>
            )}
            {exercise.type === "listen" && (
              <button
                className="text-button slow-audio"
                onClick={() => speak(exercise.english, notify, true)}
              >
                听慢一点
              </button>
            )}
            {exercise.type === "listen" && (
              <>
                <button
                  className="text-button reading-fallback"
                  onClick={() => setReading(!reading)}
                >
                  {reading ? "收起原句" : "无法播放？查看原句"}
                </button>
                {reading && (
                  <div className="reading-transcript">
                    <span>{exercise.english}</span>
                    <small>阅读模式 · 先理解，再选择意思</small>
                  </div>
                )}
              </>
            )}
            {exercise.type === "build" ? (
              <>
                <div className="sentence-builder" aria-label="你的句子">
                  {tokens.length ? (
                    tokens.map((idx, n) => (
                      <button
                        key={n}
                        disabled={checked}
                        onClick={() => {
                          const nextTokens = tokens.filter((_, i) => i !== n);
                          setTokens(nextTokens);
                          setAnswer(
                            nextTokens
                              .map((i) => exercise.options[i])
                              .join(" "),
                          );
                        }}
                      >
                        {exercise.options[idx]}
                      </button>
                    ))
                  ) : (
                    <span>按顺序点击下方词语，组成句子</span>
                  )}
                </div>
                <div className="word-bank">
                  {exercise.options
                    .map((token, i) => (
                      <button
                        key={i}
                        disabled={checked || tokens.includes(i)}
                        onClick={() => selectToken(i)}
                      >
                        {token}
                      </button>
                    ))
                    .reverse()}
                  <button
                    className="icon-button"
                    aria-label="重新拼句"
                    disabled={checked || !tokens.length}
                    onClick={() => {
                      setTokens([]);
                      setAnswer("");
                    }}
                  >
                    <RotateCcw size={17} />
                  </button>
                </div>
              </>
            ) : (
              <div className="answer-options">
                {exercise.options.map((option, index) => (
                  <button
                    key={option}
                    className={`${answer === option ? "selected" : ""} ${checked && isCorrect(option, exercise.answer) ? "correct" : ""} ${checked && answer === option && !correct ? "incorrect" : ""}`}
                    disabled={checked}
                    onClick={() => setAnswer(option)}
                  >
                    <span className="option-letter">
                      {String.fromCharCode(65 + index)}
                    </span>
                    {option}
                    {answer === option && <Check size={19} />}
                  </button>
                ))}
              </div>
            )}
          </div>
          {checked && (
            <div
              className={`answer-feedback ${correct ? "positive" : "learning"}`}
              role="status"
            >
              <CheckCircle2 size={23} />
              <div>
                <strong>
                  {correct
                    ? "答对了！又认识了一个新朋友。"
                    : "没关系，这正是学习发生的时刻。"}
                </strong>
                {!correct && <p>正确答案：{exercise.answer}</p>}
                <p>{exercise.explanation}</p>
                {exercise.type === "listen" && (
                  <p className="audio-transcript">
                    原句：{exercise.english} · {exercise.translation}
                  </p>
                )}
              </div>
            </div>
          )}
          <div className="lesson-bottom">
            <span>{checked ? "理解比速度更重要" : "不用着急，试试看就好"}</span>
            <button
              className="primary-button"
              disabled={!answer.trim() || saving}
              onClick={checked ? next : check}
            >
              {checked
                ? step === lesson.exercises.length - 1
                  ? "完成冒险"
                  : "继续"
                : "检查答案"}
              <ArrowRight size={17} />
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
