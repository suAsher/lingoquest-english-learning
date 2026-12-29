/**
 * Episodes as levels. Every star, keepsake and weekly count is read from saved results, so
 * nothing is stored twice and nothing can be lost by a break.
 */
import { drillResult } from "../learning/evidence";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { addDays } from "../vocab/engine";
import { weekStart } from "./challenge";
import { growthItems } from "./growth";

export interface Stars {
  /** Both questions right on the first listen, without help. */
  heard: boolean;
  /** At least half of the drills done well, at first or by now. */
  used: boolean;
  /** The learner's own verdict, and called that wherever it is shown. */
  said: boolean;
  count: number;
}
export function episodeStars(
  progress: Progress,
  id: string,
  heard: boolean,
): Stars {
  const entry = progress.listen?.episodes[id];
  const { dictation, pattern, speak } = entry ?? {};
  const enough = (kind: "dictation" | "pattern", total = 0) => {
    const result = drillResult(progress.evidence, id, kind, total);
    return Boolean(result && result.now * 2 >= result.total);
  };
  const used = Boolean(
    enough("dictation", dictation?.total) ||
    enough("pattern", pattern?.items) ||
    (pattern &&
      (pattern.firstTry + (pattern.self ?? 0)) * 2 >= pattern.items) ||
    (dictation && dictation.firstTry * 2 >= dictation.total),
  );
  const said = Boolean(speak && speak.selfOk > 0);
  return {
    heard,
    used,
    said,
    count: Number(heard) + Number(used) + Number(said),
  };
}
export const STAR_NOTE =
  "三颗星：第一次就听懂、听写或句型过半、自己觉得能说出来。跳过不扣星，随时回来补。";

/** What the fox brings back from a place after three episodes heard there. */
const keepsakes: Record<string, string> = {
  work: "工牌",
  city: "新家的钥匙",
  trip: "登机牌",
  campus: "借书卡",
  friends: "一枚骰子",
  career: "会议名牌",
  community: "一包种子",
  health: "跑步号码布",
  ideas: "写满的便签",
  school: "校徽",
};
export const KEEPSAKE_AT = 3;
export const keepsake = (storyId: string, heard: number) => {
  const name = keepsakes[storyId] ?? "";
  return name ? { name, earned: heard >= KEEPSAKE_AT } : null;
};

export const WEEK_GOAL = 4;
export interface WeekGoal {
  days: number;
  goal: number;
  /** Monday to today and on: what happened on each day of this week. */
  dots: { day: string; done: boolean; today: boolean }[];
  text: string;
  /** One thing that was wrong before and is right now. */
  change: string;
}
/** Four days a week. A missed day costs nothing and there is no chain to break. */
export function weekGoal(progress: Progress, today: string): WeekGoal {
  const from = weekStart(today);
  const active = new Set(getLearningDays(progress));
  const dots = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(from, index);
    return { day, done: active.has(day) && day <= today, today: day === today };
  });
  const days = dots.filter((dot) => dot.done).length;
  const fixed = growthItems(progress).find(
    (item) => item.corrected && item.day >= from && item.day <= today,
  );
  return {
    days,
    goal: WEEK_GOAL,
    dots,
    text:
      days >= WEEK_GOAL
        ? `这周学了 ${days} 天，目标达成`
        : days
          ? `这周学了 ${days} 天，目标 ${WEEK_GOAL} 天`
          : `每周学 ${WEEK_GOAL} 天就好，哪天都行`,
    change: fixed ? `之前没答对的${fixed.title}，这周答对了` : "",
  };
}
