import { ArrowRight, BookOpen } from "lucide-react";
import { findPassage } from "./content";
import { currentPassageId } from "./state";
import type { ReaderState } from "./types";

export default function ReaderEntry({
  state,
  onOpen,
}: {
  state?: ReaderState;
  onOpen: () => void;
}) {
  const current = currentPassageId(state);
  const title = current ? findPassage(current)?.titleZh : null;
  return (
    <button
      type="button"
      className="practice-review-preview"
      aria-label="分级朗读"
      onClick={onOpen}
    >
      <BookOpen size={25} aria-hidden="true" />
      <span>
        <strong>分级朗读</strong>
        <small>
          {title
            ? `继续读《${title}》。`
            : "读一篇合适难度的短文，朗读后在原文上看可能读错、漏读的词。"}
        </small>
      </span>
      <ArrowRight size={19} aria-hidden="true" />
    </button>
  );
}
