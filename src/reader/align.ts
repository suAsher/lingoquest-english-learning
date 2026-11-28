import type {
  PronunciationResult,
  PronunciationWord,
} from "../pronunciation/types";
import { normalizeWord, tokenize } from "./text";
import type { WordMark } from "./types";

function phonemeMark(word: PronunciationWord): WordMark {
  if (word.errorType === "Omission") return "omitted";
  if (
    word.errorType === "Mispronunciation" ||
    word.comparison?.status === "review"
  )
    return "review";
  if (word.errorType === "None") {
    if (word.comparison)
      return word.comparison.status === "matched" ? "matched" : "uncertain";
    return word.accuracy !== null && word.accuracy >= 80
      ? "matched"
      : "uncertain";
  }
  return "uncertain";
}

/**
 * Put a check result back on the words of the part that was read. A word that cannot be
 * lined up with the result is "uncertain" — never shown as read correctly.
 */
export function marksFromPronunciation(
  referenceText: string,
  result: PronunciationResult,
): WordMark[] {
  const expected = tokenize(referenceText).map((token) =>
    normalizeWord(token.text),
  );
  const uncertain = expected.map((): WordMark => "uncertain");
  if (result.status !== "assessed") return uncertain;
  const words = result.words.filter((word) => word.errorType !== "Insertion");
  const heard = words.map((word) => normalizeWord(word.word));
  if (
    heard.length === expected.length &&
    heard.every((word, index) => word === expected[index])
  )
    return words.map(phonemeMark);
  const marks = [...uncertain];
  let next = 0;
  expected.forEach((word, index) => {
    for (let look = next; look < Math.min(heard.length, next + 4); look++) {
      if (heard[look] === word) {
        marks[index] = phonemeMark(words[look]);
        next = look + 1;
        return;
      }
    }
  });
  return marks;
}

/**
 * Transcript comparison for when the sound check is unavailable. It only says whether the
 * recognized text contains each word; it never marks pronunciation as matched.
 */
export function marksFromTranscript(
  referenceText: string,
  transcript: string,
): WordMark[] {
  const expected = tokenize(referenceText).map((token) =>
    normalizeWord(token.text),
  );
  const heard = tokenize(transcript).map((token) => normalizeWord(token.text));
  const rows = expected.length + 1,
    cols = heard.length + 1;
  const lcs = Array.from({ length: rows }, () =>
    new Array<number>(cols).fill(0),
  );
  for (let i = expected.length - 1; i >= 0; i--)
    for (let j = heard.length - 1; j >= 0; j--)
      lcs[i][j] =
        expected[i] === heard[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const pairs: [number, number][] = [];
  let i = 0,
    j = 0;
  while (i < expected.length && j < heard.length) {
    if (expected[i] === heard[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  const marks: WordMark[] = expected.map(() => "text-missing");
  // Between two matches, unmatched reference words facing unmatched recognized words were
  // probably heard as something else; the remainder are missing from the transcript.
  const anchors: [number, number][] = [
    [-1, -1],
    ...pairs,
    [expected.length, heard.length],
  ];
  for (let k = 1; k < anchors.length; k++) {
    const [ei, hj] = anchors[k - 1];
    const [en, hn] = anchors[k];
    if (k < anchors.length - 1) marks[en] = "text-ok";
    const replaced = Math.min(en - ei - 1, hn - hj - 1);
    for (let offset = 0; offset < replaced; offset++)
      marks[ei + 1 + offset] = "text-changed";
  }
  return marks;
}

export interface MarkCounts {
  words: number;
  matched: number;
  review: number;
  omitted: number;
  uncertain: number;
}

export function countMarks(marks: WordMark[]): MarkCounts {
  const counts: MarkCounts = {
    words: marks.length,
    matched: 0,
    review: 0,
    omitted: 0,
    uncertain: 0,
  };
  for (const mark of marks) {
    if (mark === "matched") counts.matched++;
    else if (mark === "review" || mark === "text-changed") counts.review++;
    else if (mark === "omitted" || mark === "text-missing") counts.omitted++;
    else if (mark === "uncertain") counts.uncertain++;
  }
  return counts;
}
