/**
 * What a word saved from a text meant there. Words saved before that sense was described were kept
 * with their common meaning only: "left" in "two weeks left" came back as the left side. The
 * sentence is still known, so it is read again. Nothing stored changes.
 */
import { lineMeanings, type Meaning } from "../listen/senses";
import { savedKey } from "../vocab/engine";
import type { VocabState } from "../vocab/types";
import { findPassage } from "./content";
import { tokenize } from "./text";

export function meaningMet(
  vocab: VocabState | undefined,
  rank: number,
  word: string,
  find: (text: string) => { rank: number } | null,
): Meaning | null {
  const at = vocab?.bookFrom?.[savedKey(rank)]?.at;
  if (!at) return null;
  const cut = at.lastIndexOf(":");
  const passage = findPassage(at.slice(0, cut));
  const line = passage?.sentences[Number(at.slice(cut + 1))]?.en;
  if (!passage || !line) return null;
  const meanings = lineMeanings(passage.id, line, passage.glossary);
  const found = tokenize(line).findIndex(
    ({ text }, i) =>
      text.toLowerCase() === word.toLowerCase() ||
      (find(text)?.rank === rank && meanings.has(i)),
  );
  const meaning = meanings.get(found);
  return meaning && !/\s/.test(meaning.term) ? meaning : null;
}
