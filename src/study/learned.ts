/**
 * "What did I learn?" in things that can be said, understood or read, not in numbers. Only what
 * was managed without help counts, and each one can be opened to see how it went.
 */
import { localDate } from "../learning/activity-dates";
import { firstTryAlone, remembered } from "../learning/evidence";
import type { Progress } from "../learning/types";
import { questionLine } from "../listen/answers";
import type { ListenEpisode } from "../listen/types";
import { findPassage, passageWords } from "../reader/content";
import { listenReviews } from "../listen/state";
import { addDays, savedReviews } from "../vocab/engine";
import type { GrowthItem } from "./growth";

type Situations = { zh: string; sample: string }[];
/**
 * The English of one question and what it means, exactly as it was asked. The situations of the
 * patterns are kept apart from the episode; without them there is no line rather than a wrong one.
 */
export function itemLine(
  item: Pick<GrowthItem, "review">,
  episode: Pick<
    ListenEpisode,
    "lines" | "questions" | "dictation" | "patterns"
  >,
  /** The two situations of each pattern, in the order of the patterns. */
  situations?: Situations[],
): { zh: string; en: string } | null {
  if (!item.review) return null;
  const { kind, index, variant = 0 } = item.review;
  if (kind === "blind") {
    const question = episode.questions[index];
    const line = question && episode.lines[questionLine(episode, question)];
    return question ? { zh: question.promptZh, en: line?.en ?? "" } : null;
  }
  if (kind === "dictation") {
    const line = episode.lines[episode.dictation[index]?.line];
    return line ? { zh: line.zh, en: line.en } : null;
  }
  if (kind !== "pattern") return null;
  const at = Math.floor(index / 3);
  // The third question is a situation, not the third example. Which of the two is on record.
  if (index % 3 === 2) {
    const asked = situations?.[at]?.[variant];
    return asked ? { zh: asked.zh, en: asked.sample } : null;
  }
  const example = episode.patterns[at]?.examples[index % 3];
  return example ? { zh: example.zh, en: example.en } : null;
}

export interface LearnedRow {
  kind: "scene" | "say" | "hear" | "read";
  key: string;
  /** Complete on its own for texts and scenes; what was said is filled in from the course. */
  text: string;
  item?: GrowthItem;
}
export interface Learned {
  rows: LearnedRow[];
  /** What did not fit. */
  more: number;
  /** "还有 3 个表达在巩固", or "" */
  ahead: string;
}
const MOST = { scene: 2, say: 3, hear: 2, read: 2 } as const;

export function learned(
  progress: Progress,
  items: GrowthItem[],
  scenes: { id: string; prompt: string }[],
  within: (day: string) => boolean,
  today: string,
): Learned {
  const on = (at: string | undefined) =>
    Boolean(at) && within(localDate(new Date(at!)));
  /** Alone at the first try, or alone again on a later day. */
  const managed = (item: GrowthItem) => {
    const entry = { first: item.first, last: item.last, kept: item.kept };
    return (
      (firstTryAlone(entry) && on(item.first.at)) || on(remembered(entry)?.at)
    );
  };
  const done = items
    .filter(managed)
    .sort((a, b) =>
      (b.kept ?? b.first).at.localeCompare((a.kept ?? a.first).at),
    );
  const say = done.filter(
    // Putting tiles in order is not saying it.
    ({ review }) => review?.kind === "pattern" && review.index % 3 === 1,
  );
  const heard = new Set<string>();
  const hear = done.filter(({ review }) => {
    if (review?.kind !== "blind" || heard.has(review.id)) return false;
    heard.add(review.id);
    return true;
  });
  const read = Object.entries(progress.evidence?.items ?? {}).flatMap(
    ([id, slots]): LearnedRow[] => {
      const passage = findPassage(id);
      if (!passage) return [];
      const firsts = passage.questions.map((_, i) => slots[`q${i}`]);
      return firsts.every(firstTryAlone) &&
        firsts.some((entry) => on(entry.first?.at))
        ? [
            {
              kind: "read",
              key: id,
              text: `独立读懂《${passage.titleZh}》，一篇 ${passageWords(passage)} 词的短文`,
            },
          ]
        : [];
    },
  );
  const lists: LearnedRow[][] = [
    scenes.map(({ id, prompt }) => ({ kind: "scene", key: id, text: prompt })),
    say.map((item) => ({ kind: "say", key: item.key, text: "", item })),
    hear.map((item) => ({ kind: "hear", key: item.key, text: "", item })),
    read,
  ];
  const rows = lists.flatMap((list) => list.slice(0, MOST[list[0]?.kind]));
  const until = addDays(today, 7);
  const waiting =
    listenReviews(progress.listen, until).filter(
      ({ kind }) => kind === "word" || kind === "pattern",
    ).length +
    savedReviews(progress.vocab).filter(({ due }) => due <= until).length;
  return {
    rows,
    more: lists.flat().length - rows.length,
    ahead: waiting ? `还有 ${waiting} 个表达在巩固，复习已经排好。` : "",
  };
}
