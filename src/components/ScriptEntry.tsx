import { ArrowRight, FileAudio } from "lucide-react";

export default function ScriptEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      className="practice-review-preview"
      aria-label="我的讲稿"
      onClick={onOpen}
    >
      <FileAudio size={25} aria-hidden="true" />
      <span>
        <strong>我的讲稿</strong>
        <small>把自己的介绍、汇报或演讲，一句句练到能完整读下来。</small>
      </span>
      <ArrowRight size={19} aria-hidden="true" />
    </button>
  );
}
