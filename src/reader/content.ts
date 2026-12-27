import { connectedPassages } from "./content/connected";
import { foundationPassages } from "./content/foundation";
import { schoolPassages } from "./content/school-reading";
import { sentencePassages } from "./content/sentences";
import { normalizeWord, tokenize, wordCount } from "./text";
import type { ReaderGlossEntry, ReaderPassage, ReaderSentence } from "./types";

/**
 * One read-aloud part must fit the existing 30-second check (recording stops at 29 s).
 * 30 words leaves room for a slow reader (~70 words per minute).
 */
export const MAX_SEGMENT_WORDS = 30;

export function segmentSentences(sentences: ReaderSentence[]): number[][] {
  const segments: number[][] = [];
  let current: number[] = [];
  let words = 0;
  sentences.forEach((sentence, index) => {
    const count = wordCount(sentence.en);
    if (current.length && words + count > MAX_SEGMENT_WORDS) {
      segments.push(current);
      current = [];
      words = 0;
    }
    current.push(index);
    words += count;
  });
  if (current.length) segments.push(current);
  return segments;
}

export const readerPassages: ReaderPassage[] = [
  ...foundationPassages,
  ...sentencePassages,
  ...connectedPassages,
  ...schoolPassages,
].map((passage) => ({
  ...passage,
  checkSegments: segmentSentences(passage.sentences),
}));

const byId = new Map(readerPassages.map((passage) => [passage.id, passage]));
export const findPassage = (id: string) => byId.get(id);
export const isPassageId = (id: unknown): id is string =>
  typeof id === "string" && byId.has(id);

/** The longer texts about school life. */
export const isSchoolText = (id: string) => id.startsWith("school-");

export const passageWords = (passage: ReaderPassage) =>
  passage.sentences.reduce((sum, sentence) => sum + wordCount(sentence.en), 0);

export const segmentText = (passage: ReaderPassage, segment: number[]) =>
  segment.map((index) => passage.sentences[index].en).join(" ");

/** Token index ranges of each glossary term inside one sentence (first match per position). */
export function glossSpans(
  sentence: string,
  glossary: ReaderGlossEntry[],
): { start: number; end: number; entry: ReaderGlossEntry }[] {
  const words = tokenize(sentence).map((token) => normalizeWord(token.text));
  const spans: { start: number; end: number; entry: ReaderGlossEntry }[] = [];
  const taken = new Set<number>();
  // Longer phrases first so "a quarter to eight" wins over a shorter overlap.
  const entries = [...glossary].sort(
    (a, b) => wordCount(b.term) - wordCount(a.term),
  );
  for (const entry of entries) {
    const term = tokenize(entry.term).map((token) => normalizeWord(token.text));
    for (let start = 0; start + term.length <= words.length; start++) {
      const range = term.map((_, offset) => start + offset);
      if (
        range.every((index, offset) => words[index] === term[offset]) &&
        range.every((index) => !taken.has(index))
      ) {
        range.forEach((index) => taken.add(index));
        spans.push({ start, end: start + term.length, entry });
      }
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}
