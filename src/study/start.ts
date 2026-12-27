/**
 * One question for a newcomer: the hardest sentence they can read. It only picks where words,
 * episodes and texts begin. Everyone has the same app, and nothing is locked or hidden by it.
 */
import { episodeId } from "../listen/catalog";
import { nextEpisodeId } from "../listen/state";
import type { ListenState } from "../listen/types";
import { isSchoolText, readerPassages } from "../reader/content";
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

/** The next unread text. Longer ones come first once the first thousand words are behind. */
export function nextText(
  reader: ReaderState | undefined,
  startRank = 1,
): string | null {
  const unread = readerPassages.filter(({ id }) => !reader?.passages[id]);
  const long = unread.filter(({ id }) => isSchoolText(id));
  const short = unread.filter(({ id }) => !isSchoolText(id));
  return (
    (startRank > 1000 ? [...long, ...short] : [...short, ...long])[0]?.id ??
    null
  );
}
