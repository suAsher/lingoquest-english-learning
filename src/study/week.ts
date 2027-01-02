/**
 * One calendar week, Monday to Sunday, from the same saved results as the growth page. Each
 * number comes with what it counts, and two weeks are only compared when both have enough.
 */
import { localDate } from "../learning/activity-dates";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { isEpisodeId, listenCatalog, parseEpisodeId } from "../listen/catalog";
import { listenReviews } from "../listen/state";
import { findPassage } from "../reader/content";
import { addDays, savedReviews, STAGE_INTERVALS } from "../vocab/engine";
import type { DailyWords } from "../vocab/types";
import {
  alone,
  challengePair,
  challengeRecords,
  offerChallenge,
  weekStart,
  type ChallengePair,
  type ChallengeTask,
} from "./challenge";
import {
  firstTries,
  growthItems,
  growthNext,
  GROWTH_GROUPS,
  type GrowthItem,
  type NextStep,
} from "./growth";
import { learned, type Learned } from "./learned";
import { finalAlone, routeSteps } from "./route";

export type WeekChoice = "this" | "last";
export const WEEK_CHOICES = [
  { id: "last", label: "上周" },
  { id: "this", label: "本周" },
] as const;
/** Fewer first tries than this in either week say nothing about a change. */
const ENOUGH = 5;
const SOLID_STAGE = 5;

export interface WeekReport {
  from: string;
  to: string;
  /** "12 月 14 日 – 12 月 20 日" */
  dates: string;
  days: number;
  headline: string;
  /** What can now be said, understood or read. */
  learned: Learned;
  /** What was done, whether or not it already counts as mastered. */
  effort: { label: string; text: string }[];
  /** What the coming days bring back. */
  ahead: string[];
  /** Up to three questions that are not yet managed alone, the latest first. */
  firm: GrowthItem[];
  /** Results that need more days, named once instead of three zeros. */
  later: string;
  /** Word ranks that reached "solid" through due reviews in this week. */
  solid: number[];
  corrected: GrowthItem[];
  /** New situations handled alone. */
  scenes: { id: string; prompt: string }[];
  /** Where the results of these situations are listed. */
  sceneFrom: "challenge" | "route";
  pair: ChallengePair | null;
  /** First tries right in both weeks, where each has at least five. */
  changes: string[];
  next:
    | NextStep
    | {
        text: string;
        action: string;
        target: { type: "challenge"; task: ChallengeTask };
      };
}

const listed = (names: string[], most = 5) =>
  names.slice(0, most).join("、") +
  (names.length > most ? ` 等 ${names.length} 个` : "");

function effortOf(
  progress: Progress,
  items: GrowthItem[],
  within: (day: string) => boolean,
): WeekReport["effort"] {
  const on = (at: string | undefined) =>
    Boolean(at) && within(localDate(new Date(at!)));
  const done = items.filter(({ first, last }) => on(first.at) || on(last?.at));
  let fresh = 0;
  let answers = 0;
  for (const [day, log] of Object.entries(progress.vocab?.log ?? {}))
    if (within(day)) {
      fresh += log.n;
      answers += log.r;
    }
  const touched = new Set(done.map(({ key }) => key.split(":")[0]));
  // Writing a pattern of an episode is not hearing it. Its questions are asked by ear only.
  const listened = new Set(
    done.flatMap(({ key }) => {
      const [id, slot] = key.split(":");
      return /^b/.test(slot) ? [id] : [];
    }),
  );
  for (const [id, entry] of Object.entries(progress.listen?.episodes ?? {}))
    if (entry.done && within(entry.done)) listened.add(id);
  const heard = [...listened].filter(isEpisodeId).map((id) => {
    const { storyId, n } = parseEpisodeId(id);
    const story = listenCatalog.find((item) => item.id === storyId);
    return `《${story?.episodes.find((item) => item.n === n)?.titleZh}》`;
  });
  const read = [...touched].flatMap((id) => {
    const passage = findPassage(id);
    return passage ? [`《${passage.titleZh}》`] : [];
  });
  // Three questions belong to one pattern.
  const patterns = new Set(
    done.flatMap(({ review }) =>
      review?.kind === "pattern"
        ? [`${review.id}:${Math.floor(review.index / 3)}`]
        : [],
    ),
  ).size;
  return [
    {
      label: "单词",
      text: [fresh && `新学 ${fresh} 个`, answers && `一共作答 ${answers} 次`]
        .filter(Boolean)
        .join("，"),
    },
    { label: "题目", text: done.length ? `做了 ${done.length} 道` : "" },
    { label: "句型", text: patterns ? `练了 ${patterns} 个` : "" },
    { label: "听过的场景", text: listed(heard) },
    { label: "读过的短文", text: listed(read) },
  ].filter(({ text }) => text);
}

function aheadOf(progress: Progress, today: string): string[] {
  const until = addDays(today, 7);
  const words = Object.values(progress.vocab?.cards ?? {}).filter(
    (card) => card.d <= until,
  ).length;
  const questions = listenReviews(progress.listen, until);
  const met = questions.filter(({ kind }) => kind === "word").length;
  const again = questions.length - met;
  const saved =
    met + savedReviews(progress.vocab).filter(({ due }) => due <= until).length;
  return [
    words && `${words} 个词到了复习时间`,
    again && `${again} 道题值得再巩固一下，已经排好复习`,
    saved && `${saved} 个收藏的词，回到原句再听`,
  ].filter((text): text is string => Boolean(text));
}

const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

export function weekReport(
  progress: Progress,
  today: string,
  choice: WeekChoice,
  daily?: DailyWords,
): WeekReport {
  const current = weekStart(today);
  const from = choice === "this" ? current : addDays(current, -7);
  const end = addDays(from, 6);
  const to = end > today ? today : end;
  const within = (day: string) => day >= from && day <= to;
  const before = (day: string) => day >= addDays(from, -7) && day < from;

  const days = getLearningDays(progress).filter(within).length;
  const items = growthItems(progress);
  const corrected = items.filter(
    ({ correctedDay }) => correctedDay && within(correctedDay),
  );
  const solid = Object.entries(progress.vocab?.cards ?? {})
    // A card stays on this stage for its whole interval, so the due date tells when it got there.
    .filter(
      ([, card]) =>
        card.s === SOLID_STAGE &&
        !card.pending &&
        within(addDays(card.d, -STAGE_INTERVALS[SOLID_STAGE])),
    )
    .map(([rank]) => Number(rank))
    .sort((a, b) => a - b);
  const last = routeSteps[routeSteps.length - 1];
  const final = progress.route?.items[last.id];
  const scenes = [
    ...challengeRecords(progress.challenge)
      .filter((record) => within(record.day) && alone(record.entry))
      .map(({ task }) => ({ id: task.id, prompt: task.prompt })),
    ...(finalAlone(final) && within(localDate(new Date(final!.first!.at)))
      ? [{ id: last.id, prompt: `职场路线 · ${last.title}：${last.goal}` }]
      : []),
  ];
  const pair = challengePair(progress.challenge, within);
  const changes = GROWTH_GROUPS.flatMap(({ id, label }) => {
    const now = firstTries(items, id, within);
    const then = firstTries(items, id, before);
    return now.total >= ENOUGH && then.total >= ENOUGH
      ? [
          `${label}第一次独立答对：前一周 ${then.right}/${then.total}，${choice === "this" ? "本周" : "上周"} ${now.right}/${now.total}`,
        ]
      : [];
  });
  const name = choice === "this" ? "本周" : "上周";
  const offered = offerChallenge(progress, today);
  return {
    from,
    to,
    dates: from === to ? monthDay(from) : `${monthDay(from)} – ${monthDay(to)}`,
    days,
    headline: days
      ? `${name}练了 ${days} 天。`
      : `${name}没有学习记录。从一道题重新开始就好。`,
    learned: learned(progress, items, scenes, within, today),
    effort: effortOf(progress, items, within),
    ahead: aheadOf(progress, today),
    firm: items
      .filter(({ standing }) =>
        ["open", "copied", "hinted", "near"].includes(standing),
      )
      .sort((a, b) =>
        (b.last ?? b.first).at.localeCompare((a.last ?? a.first).at),
      )
      // One of each text or episode pattern, so that they are three different things.
      .filter(
        (item, i, all) =>
          all.findIndex(({ title }) => title === item.title) === i,
      )
      .slice(0, 3),
    later: listed(
      [
        !scenes.length && "独立做到的新情景",
        !corrected.length && "订正的题",
        !solid.length && "稳定掌握的词",
      ].filter((text): text is string => Boolean(text)),
    ),
    solid,
    corrected,
    scenes,
    sceneFrom:
      scenes.some(({ id }) => id !== last.id) || pair || !scenes.length
        ? "challenge"
        : "route",
    pair,
    changes,
    next: offered
      ? {
          text: `换个情景试试：邀请 ${offered.to} 参加会议`,
          action: "去试试",
          target: { type: "challenge", task: offered },
        }
      : growthNext(progress, today, daily),
  };
}
