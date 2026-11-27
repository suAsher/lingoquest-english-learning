import { Volume2, RotateCcw, ArrowRight } from "lucide-react";
import { playPracticeAudio } from "./audio";
import type { PracticeAction, PracticeSession, PracticeStep } from "./types";
import type { PracticeUnit } from "./content-types";

export default function PracticeFeedback({
  session,
  step,
  unit,
  disabled,
  notify,
  send,
}: {
  session: PracticeSession;
  step: PracticeStep;
  unit: PracticeUnit;
  disabled: boolean;
  notify: (message: string) => void;
  send: (action: PracticeAction) => Promise<boolean>;
}) {
  const feedback = session.feedback!;
  const at = { sessionId: session.id, stepId: step.id };
  return (
    <section className="practice-feedback" aria-label="回应反馈">
      <span className="practice-eyebrow">
        {feedback.source === "self"
          ? "你的自查记录"
          : feedback.source === "answer"
            ? "本题核对"
            : "一起对照一下"}
      </span>
      <h2>
        {feedback.success === true
          ? "这一轮，继续往前"
          : "找到下一次可以改进的地方"}
      </h2>
      <p role="status">
        {feedback.success === true && step.turn
          ? feedback.source === "self"
            ? "已记录你的自查结果。"
            : "回应符合本题提供的表达。"
          : feedback.message}
      </p>
      {step.turn ? (
        <>
          {feedback.success === true && (
            <p className="practice-consequence">
              {feedback.source === "self" ? "按你的确认，" : ""}
              {step.turn.success}
            </p>
          )}
          <div className="practice-models">
            <p>两种参考表达</p>
            {step.turn.accepted.map((line) => (
              <div key={line}>
                <p lang="en">{line}</p>
                <button
                  className="practice-text-button"
                  disabled={disabled}
                  aria-label={`听参考：${line}`}
                  onClick={() => playPracticeAudio(line, notify)}
                >
                  <Volume2 size={16} />
                  听一遍
                </button>
              </div>
            ))}
          </div>
          <p className="practice-note">{step.turn.focus}</p>
          {feedback.success !== true && (
            <div className="practice-omission">
              <p lang="en">{step.turn.omission.example}</p>
              <p>{step.turn.omission.reason}</p>
            </div>
          )}
        </>
      ) : feedback.message !== unit.listen.explanation ? (
        <p className="practice-consequence">{unit.listen.explanation}</p>
      ) : null}
      {feedback.needsAssessment ? (
        <div className="practice-self-check">
          <p>范例只是参考。你的回应表达了任务需要的信息吗？</p>
          <button
            className="primary-button practice-wide"
            disabled={disabled}
            onClick={() =>
              void send({ ...at, type: "assess", assessment: "met" })
            }
          >
            对照后，意思表达完整
          </button>
          <div className="practice-button-row">
            <button
              className="practice-soft-button"
              disabled={disabled}
              onClick={() =>
                void send({ ...at, type: "assess", assessment: "retry" })
              }
            >
              还需要练
            </button>
            <button
              className="practice-soft-button"
              disabled={disabled}
              onClick={() =>
                void send({ ...at, type: "assess", assessment: "unsure" })
              }
            >
              暂不确定
            </button>
          </div>
          <p className="practice-note">
            记录为对照后的自评，不会算成无提示通过。
          </p>
        </div>
      ) : (
        <>
          <div className="practice-button-row">
            <button
              className="practice-soft-button"
              disabled={disabled}
              onClick={() => void send({ ...at, type: "retry" })}
            >
              <RotateCcw size={17} />
              再试一次
            </button>
            <button
              className="primary-button"
              disabled={disabled}
              onClick={() => void send({ ...at, type: "next" })}
            >
              继续练习
              <ArrowRight size={17} />
            </button>
          </div>
          <p className="practice-note">
            需要帮助的表达会再见面，按自己的节奏继续。
          </p>
        </>
      )}
    </section>
  );
}
