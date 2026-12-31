/**
 * One line a day that shows a change: the same thing, before and now. Every line compares two
 * results that are on record. Without such a pair there is no line.
 */
import { localDate } from "../learning/activity-dates";
import type { Progress } from "../learning/types";
import { listenCatalog } from "../listen/catalog";
import { addDays, STAGE_INTERVALS } from "../vocab/engine";
import { growthItems, type GrowthItem } from "./growth";

/** Older changes are no news any more. */
const RECENT = 7;
const DAY = 86_400_000;
const between = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY,
  );

/** The first and the latest time a dialogue was built from tiles, kept on the phone. */
export interface TalkPair {
  title: string;
  first: { day: string; alone: number; rounds: number };
  last: { day: string; alone: number; rounds: number };
}

interface Moment {
  /** Day of the better result. */
  day: string;
  /** Days since the weaker one. */
  gap: number;
  text: string;
}

const when = (day: string, today: string) => {
  const gap = between(day, today);
  return gap <= 0
    ? "今天"
    : gap === 1
      ? "昨天"
      : gap === 2
        ? "前天"
        : `${gap} 天前`;
};

/** What was done, as it was done: putting heard words in order is not writing a sentence. */
function managed({ group, review }: GrowthItem): [string, string] {
  if (group === "listen") return ["没听懂", "听懂了"];
  if (group === "read") return ["没做对", "答对了"];
  if (review?.kind === "dictation") return ["没写对", "听写对了"];
  if (review?.kind === "pattern" && review.index % 3 === 0)
    return ["没排对", "听完自己排对了"];
  return ["没做对", "自己写对了"];
}
function question(item: GrowthItem, today: string): Moment[] {
  const { first, last, kept, corrected, group, title, label } = item;
  const looked = first.aids?.includes("answer");
  // Only what was managed alone on a later day is a change worth telling.
  if (!kept || !last?.ok || last.aids?.length || !(looked || corrected))
    return [];
  const better = last.soon ? kept : last;
  const start = localDate(new Date(first.at));
  const day = localDate(new Date(better.at));
  const [failed, now] = managed(item);
  const before = looked ? "要看参考" : first.ok === null ? "还没把握" : failed;
  return [
    {
      day,
      gap: between(start, day),
      text: `${title}${group === "read" ? `“${label}”这题` : label}，${when(start, today)}${before}，${when(day, today)}${now}。`,
    },
  ];
}

function words(progress: Progress, today: string): Moment[] {
  const back = new Map<string, number>();
  for (const { s, d, l, pending } of Object.values(
    progress.vocab?.cards ?? {},
  )) {
    // The due date tells on which day the last right answer was.
    if (pending || !l || s < 2) continue;
    const day = addDays(d, -STAGE_INTERVALS[s]);
    back.set(day, (back.get(day) ?? 0) + 1);
  }
  return [...back].map(([day, count]) => ({
    day,
    gap: 2,
    text: `以前答错过的 ${count} 个词，${when(day, today)}${count > 1 ? "都" : ""}答对了。`,
  }));
}

function checks(progress: Progress, today: string): Moment[] {
  return Object.entries(progress.listen?.checks ?? {}).flatMap(([id, list]) => {
    const first = list[0];
    const last = list[list.length - 1];
    if (!last || last.correct <= first.correct) return [];
    const cut = id.lastIndexOf("-c");
    const story = listenCatalog.find((item) => item.id === id.slice(0, cut));
    const start = localDate(new Date(first.at));
    const day = localDate(new Date(last.at));
    return [
      {
        day,
        gap: between(start, day),
        text: `《${story?.titleZh}》的挑战关，第一次答对 ${first.correct}/${first.total}，${when(day, today)}答对 ${last.correct}/${last.total}。`,
      },
    ];
  });
}

const talks = (pairs: readonly TalkPair[], today: string): Moment[] =>
  pairs.flatMap(({ title, first, last }) =>
    last.day > first.day &&
    last.alone * first.rounds > first.alone * last.rounds
      ? [
          {
            day: last.day,
            gap: between(first.day, last.day),
            text: `“${title}”这段对话，${when(first.day, today)}独立完成 ${first.alone}/${first.rounds} 句，${when(last.day, today)}独立完成 ${last.alone}/${last.rounds} 句。`,
          },
        ]
      : [],
  );

export function progressMoment(
  progress: Progress,
  today: string,
  pairs: readonly TalkPair[] = [],
): string {
  const found = [
    ...growthItems(progress).flatMap((item) => question(item, today)),
    ...words(progress, today),
    ...checks(progress, today),
    ...talks(pairs, today),
  ].filter(({ day }) => day <= today && between(day, today) < RECENT);
  if (!found.length) return "";
  const newest = found.reduce(
    (latest, { day }) => (day > latest ? day : latest),
    "",
  );
  const fresh = found
    .filter(({ day }) => day === newest)
    .sort((a, b) => b.gap - a.gap || a.text.localeCompare(b.text))
    .slice(0, 5);
  // Another one tomorrow, the same one all day.
  return fresh[between("2026-01-01", today) % fresh.length].text;
}
