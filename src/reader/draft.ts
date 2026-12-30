import type { ReaderPassage } from "./types";

/** Answers chosen but not checked yet, kept in this browser until they are. */
export interface ReaderDraft {
  choices: (number | null)[];
  /** Made while correcting mistakes, when only the wrong questions are open. */
  retry: boolean;
  /** Sentences read in translation before the answers were handed in. */
  seen?: number[];
}

const key = (owner: string, id: string) => `lq-reading-draft:${owner}:${id}`;

export function loadReaderDraft(
  owner: string,
  passage: Pick<ReaderPassage, "id" | "questions">,
): ReaderDraft | null {
  try {
    const raw = JSON.parse(
      localStorage.getItem(key(owner, passage.id)) ?? "null",
    ) as ReaderDraft | null;
    const { questions } = passage;
    return raw &&
      Array.isArray(raw.choices) &&
      raw.choices.length === questions.length &&
      raw.choices.every(
        (choice, i) =>
          choice === null ||
          (Number.isInteger(choice) &&
            choice >= 0 &&
            choice < questions[i].options.length),
      )
      ? {
          choices: raw.choices,
          retry: raw.retry === true,
          seen: Array.isArray(raw.seen)
            ? raw.seen.filter(Number.isInteger)
            : [],
        }
      : null;
  } catch {
    return null;
  }
}

export function saveReaderDraft(
  owner: string,
  id: string,
  draft: ReaderDraft | null,
) {
  try {
    if (draft) localStorage.setItem(key(owner, id), JSON.stringify(draft));
    else localStorage.removeItem(key(owner, id));
  } catch {
    // The answers stay on the page. Only leaving now would lose them.
  }
}
