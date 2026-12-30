import { quotedLines } from "../listen/answers";
import type { ReaderPassage } from "./types";

/**
 * The questions a translated sentence helps with: those whose answer stands in it. A question
 * already answered keeps its answer as the learner's own, until that answer is changed.
 */
export function helpedQuestions(
  passage: Pick<ReaderPassage, "sentences" | "questions">,
  /** Sentences whose translation has been on screen. */
  seen: readonly number[],
): number[] {
  return passage.questions.flatMap(({ whyZh }, index) => {
    const lines = quotedLines(passage.sentences, whyZh);
    return (
      lines.length ? lines.some((line) => seen.includes(line)) : seen.length
    )
      ? [index]
      : [];
  });
}
