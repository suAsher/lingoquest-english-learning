import { ArrowRight, Briefcase } from "lucide-react";

export default function RoleplayEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      className="practice-review-preview"
      aria-label="职场对练"
      onClick={onOpen}
    >
      <Briefcase size={25} aria-hidden="true" />
      <span>
        <strong>职场对练</strong>
        <small>
          和 AI 扮演的客户或同事用英文沟通，结束后看有原话依据的建议。
        </small>
      </span>
      <ArrowRight size={19} aria-hidden="true" />
    </button>
  );
}
