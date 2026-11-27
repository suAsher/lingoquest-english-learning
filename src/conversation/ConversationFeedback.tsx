import { Volume2 } from "lucide-react";
import { playConversationAudio } from "./audio";
import type { ConversationTurn } from "./content-types";
import type { ConversationAction, ConversationSession } from "./types";
export const conversationSourceLabel = {
  text: "文字 · 范例核对",
  transcript: "转写文字 · 范例核对",
  self: "用户自查",
};
export default function ConversationFeedback({
  session,
  turn,
  disabled,
  send,
  notify,
}: {
  session: ConversationSession;
  turn: ConversationTurn;
  disabled: boolean;
  send: (action: ConversationAction) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  const feedback = session.feedback!;
  const at = { sessionId: session.id, nodeId: session.nodeId };
  return (
    <section className="conversation-feedback" aria-label="本轮反馈">
      <span className="practice-eyebrow">
        {conversationSourceLabel[feedback.source]}
      </span>
      <h2>
        {feedback.status === "accepted"
          ? "这件事说清楚了，接着聊。"
          : feedback.status === "unverified"
            ? "对照一下这一点。"
            : "先把这一点说清楚。"}
      </h2>
      <p role="status">{feedback.message}</p>
      {!feedback.message.includes(turn.focus) && (
        <p className="conversation-focus">{turn.focus}</p>
      )}
      {feedback.status === "unverified" && (
        <>
          <p>范例无法覆盖所有说法。对照后，你刚才表达了哪个意思？</p>
          <div className="conversation-self-check">
            {turn.choices.map((choice) => (
              <button
                className="practice-soft-button"
                disabled={disabled}
                key={choice.id}
                onClick={() =>
                  void send({ ...at, type: "assess", choiceId: choice.id })
                }
              >
                {choice.labelZh}
              </button>
            ))}
          </div>
          <p className="practice-note">这次确认会记为借助对照的自查。</p>
        </>
      )}
      <details
        className="conversation-reference"
        open={feedback.status !== "accepted"}
      >
        <summary>对照参考表达</summary>
        {turn.choices.map((choice) => (
          <div key={choice.id}>
            {choice.accepted.map((line) => (
              <p key={line} lang="en">
                {line}
              </p>
            ))}
            <button
              className="practice-text-button"
              disabled={disabled}
              onClick={() => playConversationAudio(choice.accepted[0], notify)}
            >
              <Volume2 size={16} />
              听参考：{choice.labelZh}
            </button>
          </div>
        ))}
      </details>
      <div className="practice-button-row">
        <button
          className="practice-soft-button"
          disabled={disabled}
          onClick={() => void send({ ...at, type: "retry" })}
        >
          再说一次
        </button>
        {feedback.status === "accepted" && (
          <button
            className="primary-button"
            disabled={disabled}
            onClick={() => void send({ ...at, type: "next" })}
          >
            接着聊
          </button>
        )}
      </div>
    </section>
  );
}
