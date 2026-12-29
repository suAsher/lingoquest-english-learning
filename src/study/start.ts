/**
 * One question for a newcomer: the hardest sentence they can read. It only picks where words,
 * episodes and texts begin. Everyone has the same app, and nothing is locked or hidden by it.
 */
import { episodeId } from "../listen/catalog";
import { nextEpisodeId } from "../listen/state";
import type { ListenState } from "../listen/types";
import { isSchoolText, passageWords, readerPassages } from "../reader/content";
import { begun } from "../reader/state";
import type { ReaderState } from "../reader/types";

export interface StartLevel {
  id: string;
  en: string;
  /** Shown instead of a sentence. */
  label: string;
  /** The first new word. The level test and "我已经会了" both correct it later. */
  from: number;
  /** The series to begin with: slow, ordinary or natural speech. */
  story: string;
  /** Recordings start slow. */
  slow?: boolean;
}
export const startLevels: StartLevel[] = [
  {
    id: "none",
    en: "",
    label: "都看不懂，从头学",
    from: 1,
    story: "work",
    slow: true,
  },
  {
    id: "a",
    en: "My name is Lin.",
    label: "",
    from: 1,
    story: "work",
    slow: true,
  },
  {
    id: "b",
    en: "I need to change my ticket.",
    label: "",
    from: 301,
    story: "trip",
  },
  {
    id: "c",
    en: "We had to put off the match because of the rain.",
    label: "",
    from: 1001,
    story: "community",
  },
  {
    id: "d",
    en: "Few people questioned whether the plan would actually reduce waste.",
    label: "",
    from: 2001,
    story: "ideas",
  },
];
export const findLevel = (id: unknown) =>
  startLevels.find((level) => level.id === id) ?? null;

/** The answer decides the very first episode only. After that the record leads. */
export const startEpisode = (
  listen: ListenState | undefined,
  level: StartLevel | null,
): string | null =>
  level && !Object.keys(listen?.episodes ?? {}).length
    ? episodeId(level.story, 1)
    : nextEpisodeId(listen);

/**
 * The next unread text, the same one wherever it is offered. It stays close to what was read
 * last: a little longer after everything was understood, about as long after a mistake. Before
 * anything is read, longer texts come first once the first thousand words are behind.
 */
export function nextText(
  reader: ReaderState | undefined,
  startRank = 1,
  /** The text on the screen, which is not its own successor. */
  open = "",
): string | null {
  const unread = readerPassages.filter(
    ({ id }) => id !== open && !begun(reader?.passages[id]),
  );
  const [latest] = Object.entries(reader?.passages ?? {})
    .filter(([, entry]) => entry.questions)
    .sort((a, b) => b[1].lastAt.localeCompare(a[1].lastAt));
  const at = readerPassages.findIndex(({ id }) => id === (open || latest?.[0]));
  if (at >= 0) {
    const before = readerPassages[at];
    const length = passageWords(before);
    const entry = reader?.passages[before.id];
    const result = entry?.firstQuestions ?? entry?.questions;
    const missed = Boolean(result && result.correct < result.answered);
    const near = unread.filter((passage) => {
      const words = passageWords(passage);
      return words >= length * 0.7 && words <= length * (missed ? 1.2 : 1.6);
    });
    const gap = (passage: (typeof unread)[number]) =>
      Math.abs(passageWords(passage) - length);
    return (
      (
        near.find(({ stage }) => stage === before.stage) ??
        near.find((passage) => readerPassages.indexOf(passage) > at) ??
        near[0] ??
        [...unread].sort((a, b) => gap(a) - gap(b))[0]
      )?.id ?? null
    );
  }
  const long = unread.filter(({ id }) => isSchoolText(id));
  const short = unread.filter(({ id }) => !isSchoolText(id));
  return (
    (startRank > 1000 ? [...long, ...short] : [...short, ...long])[0]?.id ??
    null
  );
}
