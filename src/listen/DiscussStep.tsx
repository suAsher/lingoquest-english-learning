import { useState } from "react";
import { Volume2 } from "lucide-react";
import { checkArgument, type Discussion } from "./discuss";
import type { ListenLine } from "./types";

/** Open questions after a discussion episode. Nothing here is scored or stored. */
export default function DiscussStep({
  discussion,
  evidence,
  onPlay,
  onClose,
}: {
  discussion: Discussion;
  evidence: ListenLine;
  onPlay: () => void;
  onClose: () => void;
}) {
  const items = [discussion.challenge, ...discussion.followUps];
  const [step, setStep] = useState(0);
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const check = step && shown ? checkArgument(text) : null;
  const next = () => {
    if (step + 1 === items.length) return onClose();
    setStep(step + 1);
    setText("");
    setShown(false);
  };
  return (
    <section className="lq-card" aria-label="追问">
      <header className="listen-pattern-head">
        <small>
          {step ? "追问" : "无提示挑战"} · {step + 1}/{items.length}
        </small>
        <strong lang="en">{items[step].en}</strong>
        <span>{items[step].zh}</span>
      </header>
      <div className="listen-answer">
        <label>
          <span>
            {step ? "先开口说，再用英文写下来" : "凭记忆回答，不看原文"}
          </span>
          <textarea
            lang="en"
            rows={4}
            maxLength={1000}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (step) setShown(false);
            }}
          />
        </label>
      </div>
      {!step && shown && (
        <div className="listen-result">
          <p className="listen-reference">
            <span lang="en">{evidence.en}</span>
            <button
              type="button"
              className="lq-icon"
              aria-label="听这句原话"
              onClick={onPlay}
            >
              <Volume2 size={17} aria-hidden="true" />
            </button>
            <small>{evidence.zh}</small>
          </p>
          <p className="lq-note">参考要点：{discussion.challenge.answerZh}</p>
        </div>
      )}
      {check && (
        <div className="listen-result">
          <p>
            {check.parts
              .map((part) => `${part.found ? "✓" : "○"} ${part.zh}`)
              .join("　")}
          </p>
          <p role="status">{check.message}</p>
        </div>
      )}
      <div className="lq-actions">
        {!shown && (
          <button
            type="button"
            className="lq-primary"
            disabled={step > 0 && !/[A-Za-z]/.test(text)}
            onClick={() => setShown(true)}
          >
            {step ? "看看还缺什么" : text ? "对照原话" : "想不起来，看原话"}
          </button>
        )}
        {(shown || step > 0) && (
          <button
            type="button"
            className={shown ? "lq-primary" : "lq-secondary"}
            onClick={next}
          >
            {step + 1 === items.length ? "完成追问" : "下一个追问"}
          </button>
        )}
        <button type="button" className="lq-secondary" onClick={onClose}>
          返回小结
        </button>
      </div>
      <p className="lq-note">不评分，也不保存。离开后输入的内容会清空。</p>
    </section>
  );
}
