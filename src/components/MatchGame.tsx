import { useEffect, useState } from "react";
import { Check, Lightbulb, Volume2 } from "lucide-react";
import { speak } from "./ui";
import type { GameViewProps } from "./GamePlayer";

export default function MatchGame({
  board,
  session,
  busy,
  onAnswer,
  onHint,
  notify,
}: GameViewProps) {
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(
    () => () => window.speechSynthesis?.cancel(),
    [selected, board.seed],
  );
  const question = board.questions.find((item) => item.id === selected);
  const solved = board.questions.filter((item) =>
    Boolean(session.results[item.id]?.answer),
  ).length;
  return (
    <section className="match-game" aria-label="词句寻宝关卡">
      <div
        className="arcade-garden"
        aria-label={`已点亮${solved}块花圃，共${board.questions.length}块`}
      >
        <span className="arcade-sun" aria-hidden="true">
          ☀
        </span>
        {board.questions.map((item, index) => (
          <span
            key={item.id}
            className={`arcade-sprout ${session.results[item.id]?.answer ? "grown" : ""}`}
            aria-hidden="true"
          >
            <span>{session.results[item.id]?.answer ? "🌷" : "🌱"}</span>
            <small>{index + 1}</small>
          </span>
        ))}
      </div>
      <h2>让词句找到自己的小花圃。</h2>
      <p className="arcade-instruction">
        先选左边的英文，再找右边的含义。找错可以再来，没有生命值。
      </p>
      <div className="match-columns">
        <div role="group" aria-label="英文词句">
          {board.questions.map((item) => {
            const done = Boolean(session.results[item.id]?.answer);
            return (
              <button
                key={item.id}
                className={`match-tile ${done ? "matched" : ""}`}
                aria-label={`英文：${item.english}`}
                aria-pressed={selected === item.id}
                disabled={busy || done}
                onClick={() => setSelected(item.id)}
              >
                <span lang="en">{item.english}</span>
                {done && <Check size={18} />}
              </button>
            );
          })}
        </div>
        <div role="group" aria-label="中文含义">
          {board.choices.map((choice) => {
            const done = Boolean(session.results[choice.id]?.answer);
            return (
              <button
                key={choice.id}
                className={`match-tile meaning ${done ? "matched" : ""}`}
                aria-label={`含义：${choice.label}`}
                disabled={busy || done || !question}
                onClick={async () => {
                  if (!question) return;
                  const result = await onAnswer(question.id, choice.id);
                  if (result) setSelected(null);
                }}
              >
                <span>{choice.label}</span>
                {done && <Check size={18} />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="arcade-helper-row">
        <button
          className="text-button"
          disabled={busy || !question}
          onClick={() => question && speak(question.english, notify)}
        >
          <Volume2 size={16} />
          听这个词句
        </button>
        <button
          className="text-button"
          disabled={busy || !question}
          onClick={() => question && void onHint(question.id)}
        >
          <Lightbulb size={16} />
          看这组提示
        </button>
      </div>
      {question && session.results[question.id]?.hinted && (
        <div className="arcade-hint" role="note">
          <strong>
            {question.english} · {question.meaning}
          </strong>
          <p lang="en">{question.sentence}</p>
          <small>{question.translation}</small>
        </div>
      )}
    </section>
  );
}
