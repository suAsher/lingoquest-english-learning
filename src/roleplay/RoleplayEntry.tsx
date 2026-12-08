import { ArrowRight, MessagesSquare } from "lucide-react";

export default function RoleplayEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      className="practice-review-preview"
      aria-label="AI 口语对话"
      onClick={onOpen}
    >
      <MessagesSquare size={25} aria-hidden="true" />
      <span>
        <strong>AI 口语对话</strong>
        <small>
          和 AI
          扮演的店员、邻居、医生或同事用英文聊几句，结束后看有原话依据的建议。
        </small>
      </span>
      <ArrowRight size={19} aria-hidden="true" />
    </button>
  );
}
