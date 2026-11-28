import type { ReaderSentence } from "../types";

/** Author sense groups with " | "; the sentence text is derived so they always agree. */
export function s(chunked: string, zh: string): ReaderSentence {
  const chunks = chunked.split(" | ").map((chunk) => chunk.trim());
  return { en: chunks.join(" "), zh, chunks };
}

export const q = (
  promptZh: string,
  options: string[],
  answer: number,
  whyZh: string,
) => ({ promptZh, options, answer, whyZh });

export const g = (term: string, zh: string) => ({ term, zh });
