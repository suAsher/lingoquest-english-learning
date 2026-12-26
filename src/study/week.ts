/**
 * One calendar week, Monday to Sunday, from the same saved results as the growth page. Each
 * number comes with what it counts, and two weeks are only compared when both have enough.
 */
import { localDate } from "../learning/activity-dates";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { addDays, STAGE_INTERVALS } from "../vocab/engine";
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
  /** Word ranks that reached "solid" through due reviews in this week. */
  solid: number[];
  corrected: GrowthItem[];
  /** New situations handled alone. */
  scenes: { id: string; prompt: string }[];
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

const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

export function weekReport(
  progress: Progress,
  today: string,
  choice: WeekChoice,
): WeekReport {
  const current = weekStart(today);
  const from = choice === "this" ? current : addDays(current, -7);
  const end = addDays(from, 6);
  const to = end > today ? today : end;
  const within = (day: string) => day >= from && day <= to;
  const before = (day: string) => day >= addDays(from, -7) && day < from;

  const days = getLearningDays(progress).filter(within).length;
  const items = growthItems(progress);
  const corrected = items.filter((item) => item.corrected && within(item.day));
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
    solid,
    corrected,
    scenes,
    pair,
    changes,
    next: offered
      ? {
          text: `换个情境试试：邀请 ${offered.to} 参加会议`,
          action: "去试试",
          target: { type: "challenge", task: offered },
        }
      : growthNext(progress, today),
  };
}
