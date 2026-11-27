import { useEffect } from "react";
import { Headphones, Package, Volume2 } from "lucide-react";
import { speak } from "./ui";
import type { GameViewProps } from "./GamePlayer";

export default function ListenGame({
  board,
  session,
  busy,
  onAnswer,
  onHint,
  notify,
}: GameViewProps) {
  const question = board.questions.find(
    (item) => !session.results[item.id]?.answer,
  );
  useEffect(
    () => () => window.speechSynthesis?.cancel(),
    [board.seed, question?.id],
  );
  if (!question) return null;
  const solved = board.questions.filter((item) =>
    Boolean(session.results[item.id]?.answer),
  ).length;
  const hinted = session.results[question.id]?.hinted;
  return (
    <section className="listen-game" aria-label="听音快递关卡">
      <div
        className="arcade-delivery"
        aria-label={`已送达${solved}件，共${board.questions.length}件`}
      >
        <span className="delivery-van" aria-hidden="true">
          🚲
        </span>
        <span className="delivery-route" aria-hidden="true">
          {board.questions.map((item) => (
            <i
              className={session.results[item.id]?.answer ? "delivered" : ""}
              key={item.id}
            >
              ●
            </i>
          ))}
        </span>
        <span aria-hidden="true">🏡</span>
      </div>
      <h2>听清这一件，送到对的地方。</h2>
      <p className="arcade-instruction">
        听到的词句是什么意思？可以反复听，也可以切换文字辅助。
      </p>
      <div className="delivery-audio">
        <button
          className="delivery-listen"
          aria-label="播放词句"
          disabled={busy}
          onClick={() => speak(question.english, notify)}
        >
          <Headphones size={36} />
          <span>听这件包裹</span>
          <small>点一下播放英语</small>
        </button>
        <button
          className="text-button"
          disabled={busy}
          onClick={() => speak(question.english, notify, true)}
        >
          <Volume2 size={17} />
          慢速重听
        </button>
      </div>
      {hinted ? (
        <div className="arcade-hint" role="note">
          <span>文字辅助模式 · 这题用了提示</span>
          <p lang="en">{question.english}</p>
        </div>
      ) : (
        <button
          className="text-button delivery-fallback"
          disabled={busy}
          onClick={() => void onHint(question.id)}
        >
          改用文字提示
        </button>
      )}
      <div
        className="delivery-destinations"
        role="group"
        aria-label="投递目的地"
      >
        {board.choices.map((choice, index) => (
          <button
            key={choice.id}
            aria-label={`投递到：${choice.label}`}
            disabled={busy}
            onClick={() => void onAnswer(question.id, choice.id)}
          >
            <span className="destination-icon">
              <Package size={22} />
              <small>{String(index + 1).padStart(2, "0")}</small>
            </span>
            <strong>{choice.label}</strong>
            <span aria-hidden="true">↗</span>
          </button>
        ))}
      </div>
      <p className="arcade-quiet">
        朗读使用设备英语语音。不能播放时，用文字也可以继续；结算会区分提示。
      </p>
    </section>
  );
}
