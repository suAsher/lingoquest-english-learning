import { Volume2 } from "lucide-react";
import { playConversationAudio } from "../conversation/audio";
import type { CoachAction, CoachSession, CoachTask } from "./types";
const source = {
  text: "文字 · 范例核对",
  transcript: "转写文字 · 范例核对",
  self: "自查记录",
};
export default function ExpressionFeedback({
  session,
  task,
  disabled,
  send,
  notify,
}: {
  session: CoachSession;
  task: CoachTask;
  disabled: boolean;
  send: (action: CoachAction) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  const feedback = session.feedback!,
    at = { sessionId: session.id };
  return (
    <section className="expression-feedback" aria-label="表达反馈">
      <span className="practice-eyebrow">{source[feedback.source]}</span>
      <h2>
        {feedback.status === "accepted"
          ? "意思确认了。"
          : feedback.status === "unverified"
            ? "这次先对照意思。"
            : "再试着说清楚这一点。"}
      </h2>
      <p>
        {feedback.message}
        {!feedback.message.includes(task.focus) && ` ${task.focus}`}
      </p>
      {feedback.response && (
        <blockquote
          lang={
            feedback.source === "self" && feedback.response === "口述后自查"
              ? "zh"
              : "en"
          }
        >
          {feedback.response}
        </blockquote>
      )}
      <div className="expression-example">
        <p lang="en">{task.accepted[0]}</p>
        <button
          className="practice-text-button"
          disabled={disabled}
          onClick={() => playConversationAudio(task.accepted[0], notify)}
        >
          <Volume2 size={17} />
          听参考表达
        </button>
      </div>
      <p className="practice-note">
        {feedback.hints
          ? "使用过提示或对照帮助，会保留在记录里。"
          : "本轮未查看提示。"}{" "}
        {feedback.source === "self"
          ? "这次结果来自你的自查。"
          : "文字只核对本题范例，不评价发音。"}
      </p>
      {feedback.status === "unverified" && (
        <button
          className="primary-button practice-wide"
          disabled={disabled}
          onClick={() =>
            void send({ ...at, type: "spoken", assessment: "met" })
          }
        >
          对照后，我表达清楚了
        </button>
      )}
      <div className="practice-button-row">
        <button
          className="practice-soft-button"
          disabled={disabled}
          onClick={() => void send({ ...at, type: "retry" })}
        >
          再练一次
        </button>
        {feedback.status === "accepted" && (
          <button
            className="primary-button"
            disabled={disabled}
            onClick={() => void send({ ...at, type: "next" })}
          >
            完成这次练习
          </button>
        )}
      </div>
    </section>
  );
}
