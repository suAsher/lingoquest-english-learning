/**
 * Places are the published series. A place counts what was heard and what was understood alone;
 * nothing is locked and nothing is taken away after a break. The badge says "took part".
 */
import { firstTryAlone } from "../learning/evidence";
import type { Progress } from "../learning/types";
import { episodeId, listenCatalog } from "../listen/catalog";
import { alone, CHALLENGE_GOAL } from "./challenge";
import { routeReport, routeSteps } from "./route";

export interface PlaceEpisode {
  id: string;
  n: number;
  title: string;
  heard: boolean;
  alone: boolean;
  text: string;
}
export interface Place {
  id: string;
  title: string;
  total: number;
  heard: number;
  /** Both questions right on the first listen without help. */
  alone: number;
  left: number;
  /** The next episode not heard yet. */
  next: string | null;
  episodes: PlaceEpisode[];
}

function episodeView(
  progress: Progress,
  storyId: string,
  n: number,
  title: string,
): PlaceEpisode {
  const id = episodeId(storyId, n);
  const slots = progress.evidence?.items[id] ?? {};
  const answers = [slots.b0, slots.b1];
  const heard = Boolean(progress.listen?.episodes[id]?.blind);
  const recorded = answers.every((entry) => entry?.first);
  const right = answers.filter(firstTryAlone).length;
  const understood = heard && recorded && right === answers.length;
  return {
    id,
    n,
    title,
    heard,
    alone: understood,
    text: !heard
      ? "还没听"
      : !recorded || answers.some((entry) => entry?.first?.again)
        ? "听过"
        : understood
          ? "第一次就独立听懂"
          : `听过，第一次独立答对 ${right}/${answers.length}`,
  };
}

export const places = (progress: Progress): Place[] =>
  listenCatalog.map((story) => {
    const episodes = story.episodes.map((item) =>
      episodeView(progress, story.id, item.n, item.titleZh),
    );
    const heard = episodes.filter((item) => item.heard).length;
    return {
      id: story.id,
      title: story.titleZh,
      total: episodes.length,
      heard,
      alone: episodes.filter((item) => item.alone).length,
      left: episodes.length - heard,
      next: episodes.find((item) => !item.heard)?.id ?? null,
      episodes,
    };
  });

export interface MapReport {
  places: Place[];
  /** What was said alone in a new situation, by ability. */
  abilities: string[];
  badge: { earned: boolean; text: string };
}
export function mapReport(progress: Progress): MapReport {
  const route = routeReport(progress);
  const invited = Object.values(progress.challenge?.items ?? {}).filter(
    alone,
  ).length;
  return {
    places: places(progress),
    abilities: [
      ...(invited ? [`${CHALLENGE_GOAL}：独立做到 ${invited} 个新情境`] : []),
      ...(route.finalAlone ? ["和客户协商日期：三项都独立说清"] : []),
    ],
    badge: {
      earned: route.finished,
      text: route.finished
        ? `七次任务都走完了${route.hinted ? `，其中 ${route.hinted} 次看了提示` : ""}`
        : `职场路线已完成 ${route.done}/${routeSteps.length}`,
    },
  };
}
export function mapNote(progress: Progress): string {
  const list = places(progress);
  const seen = list.filter((place) => place.heard).length;
  return seen
    ? `去过 ${seen}/${list.length} 个地方`
    : `${list.length} 个地方，从哪里开始都行`;
}
