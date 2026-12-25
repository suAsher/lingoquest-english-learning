/**
 * Practice records are stored against the saved piece numbers (`splitScript`), while the
 * learner works on whole sentences. These helpers convert between the two.
 */
import { countWords, type ScriptSentence } from "./model";
import type { ScriptAttempt, ScriptComparison } from "./types";

type Counts = Pick<
  ScriptAttempt,
  "matchedWords" | "missingWords" | "extraWords" | "changedWords"
>;
const none = (): Counts => ({
  matchedWords: 0,
  missingWords: 0,
  extraWords: 0,
  changedWords: 0,
});
const field = {
  match: "matchedWords",
  missing: "missingWords",
  extra: "extraWords",
  changed: "changedWords",
} as const;

/** One stored attempt per piece. A sentence with a single piece gives a single attempt. */
export function sentenceAttempts(
  sentence: ScriptSentence,
  source: ScriptAttempt["source"],
  at: string,
  result: ScriptComparison | undefined,
  newId: () => string,
): ScriptAttempt[] {
  const sizes = sentence.parts.map(countWords);
  const counts = sizes.map(none);
  let piece = 0;
  let used = 0;
  for (const token of result?.tokens ?? []) {
    if (token.kind !== "extra") {
      while (piece < sizes.length - 1 && used >= sizes[piece]) {
        piece += 1;
        used = 0;
      }
      used += 1;
    }
    counts[piece][field[token.kind]] += 1;
  }
  return sentence.pieces.map((index, i) => ({
    id: newId(),
    at,
    scope: "sentence",
    index,
    source,
    expectedWords: sizes[i],
    ...counts[i],
    completed: false,
  }));
}

/** Newest first, with the pieces of one sentence added up again. */
export function attemptHistory(
  sentences: ScriptSentence[],
  attempts: ScriptAttempt[],
): ScriptAttempt[] {
  const rows: ScriptAttempt[] = [];
  for (const attempt of attempts) {
    const index =
      attempt.index === null
        ? null
        : sentences.findIndex((item) => item.pieces.includes(attempt.index!));
    const last = rows[rows.length - 1];
    if (
      index !== null &&
      last?.index === index &&
      last.at === attempt.at &&
      last.source === attempt.source
    )
      rows[rows.length - 1] = {
        ...last,
        expectedWords: last.expectedWords + attempt.expectedWords,
        matchedWords: last.matchedWords + attempt.matchedWords,
        missingWords: last.missingWords + attempt.missingWords,
        extraWords: last.extraWords + attempt.extraWords,
        changedWords: last.changedWords + attempt.changedWords,
      };
    else rows.push({ ...attempt, index });
  }
  return rows.reverse();
}
