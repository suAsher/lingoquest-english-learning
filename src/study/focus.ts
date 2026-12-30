/**
 * One practice worth doing next, with the reason. It takes two different questions with the
 * same clear mistake within two weeks. Judgements by the learner and unclear answers never count.
 */
import { localDate } from "../learning/activity-dates";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { episodeId, listenCatalog, parseEpisodeId } from "../listen/catalog";
import type { ListenReview } from "../listen/types";
import { addDays } from "../vocab/engine";
import { CAUSES, FOCUS_DAYS, type Cause, type Mistake } from "./causes";
import { nextChallenge, type ChallengeTry } from "./challenge";
import pool from "./focus-items.json" with { type: "json" };
import { studyToday } from "./today";

const POOL = pool as Partial<Record<Cause, string[]>>;
const PATTERNS = [0, 1, 2];
/** Right answers of the kind that show it is no longer a problem. */
const ENOUGH: Record<Cause, number> = {
  time: 1,
  number: 1,
  who: 1,
  negation: 1,
  // Most sentences test these, so one right answer says little.
  order: 3,
  spelling: 3,
};

/** Mistakes noted while practising, and those the weekly and the last task already hold. */
function mistakesOf(progress: Progress): Mistake[] {
  const found = [...(progress.focus?.mistakes ?? [])];
  const add = (key: string, at: string, cause: Cause) =>
    found.push({ key, at, cause });
  for (const [id, { first, last }] of Object.entries(
    progress.challenge?.items ?? {},
  ))
    for (const attempt of [last, first])
      if (attempt?.verdict === "conflict") {
        if (attempt.miss?.includes("day")) add(id, attempt.at, "time");
        if (attempt.miss?.includes("who")) add(id, attempt.at, "who");
      }
  const final = progress.route?.items.final;
  for (const attempt of [final?.last, final?.first])
    if (attempt?.parts?.[1] === "conflict") add("final", attempt.at, "time");
  return found;
}

/** Times at which questions of this kind were answered right. */
function rightAnswers(progress: Progress, cause: Cause): string[] {
  const times: string[] = [];
  const passed = (attempt: ChallengeTry | undefined) =>
    attempt?.verdict === "pass" ? times.push(attempt.at) : 0;
  if (cause === "time" || cause === "who")
    for (const { first, last } of Object.values(
      progress.challenge?.items ?? {},
    ))
      passed(last ?? first);
  const wanted = new Set(
    (POOL[cause] ?? []).map((entry) => {
      const [id, pattern] = entry.split(":");
      return `${id}:p${Number(pattern) * 3 + 1}`;
    }),
  );
  for (const [id, slots] of Object.entries(progress.evidence?.items ?? {}))
    for (const [slot, { first, last }] of Object.entries(slots)) {
      const latest = last ?? first;
      const fits =
        cause === "order"
          ? /^p[036]$/.test(slot)
          : cause === "spelling"
            ? slot.startsWith("d")
            : wanted.has(`${id}:${slot}`);
      if (fits && latest?.ok) times.push(latest.at);
    }
  return times;
}

/** Kinds with two different questions and nothing right since, the most frequent first. */
export function openCauses(
  progress: Progress,
  today: string,
): { cause: Cause; count: number }[] {
  const from = addDays(today, 1 - FOCUS_DAYS);
  const recent = mistakesOf(progress).filter(
    ({ at }) => localDate(new Date(at)) >= from,
  );
  return CAUSES.flatMap(({ id: cause }, rank) => {
    const list = recent.filter((item) => item.cause === cause);
    const count = new Set(list.map((item) => item.key)).size;
    const latest =
      list
        .map((item) => item.at)
        .sort()
        .at(-1) ?? "";
    const right = rightAnswers(progress, cause).filter((at) => at > latest);
    return count >= 2 && right.length < ENOUGH[cause]
      ? [{ cause, count, latest, rank }]
      : [];
  })
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.latest.localeCompare(a.latest) ||
        a.rank - b.rank,
    )
    .map(({ cause, count }) => ({ cause, count }));
}

export type FocusTarget =
  | { type: "challenge" }
  | { type: "review"; review: ListenReview };

/** Questions of the kind that were not answered yet, from heard episodes first. */
function targets(
  progress: Progress,
  cause: Cause,
  today: string,
): FocusTarget[] {
  const found: FocusTarget[] = [];
  const next = nextChallenge(progress.challenge);
  if (
    (cause === "time" || cause === "who") &&
    next &&
    (!next.opens || next.opens <= today)
  )
    found.push({ type: "challenge" });
  const episodes = progress.listen?.episodes ?? {};
  const heard = (id: string) => Boolean(episodes[id]?.blind);
  const all = listenCatalog.flatMap((story) =>
    story.episodes.map(({ n }) => episodeId(story.id, n)),
  );
  const questions: {
    id: string;
    kind: "pattern" | "dictation";
    index: number;
  }[] =
    cause === "spelling"
      ? // Dictation needs the sound of an episode that was already heard.
        all.filter(heard).map((id) => ({ id, kind: "dictation", index: 0 }))
      : cause === "order"
        ? all.filter(heard).flatMap((id) =>
            PATTERNS.map((pattern) => ({
              id,
              kind: "pattern" as const,
              index: pattern * 3,
            })),
          )
        : (POOL[cause] ?? []).map((entry) => {
            const [id, pattern] = entry.split(":");
            return { id, kind: "pattern", index: Number(pattern) * 3 + 1 };
          });
  return [
    ...found,
    ...questions
      .filter(
        ({ id, kind, index }) =>
          !progress.evidence?.items[id]?.[
            `${kind === "pattern" ? "p" : "d"}${index}`
          ]?.first,
      )
      .sort((a, b) => Number(heard(b.id)) - Number(heard(a.id)))
      .map(
        ({ id, kind, index }): FocusTarget => ({
          type: "review",
          review: { id, kind, index, label: "", due: today },
        }),
      ),
  ];
}

function placeOf(target: FocusTarget): string {
  if (target.type === "challenge") return "换个情境写一条邀请";
  const { storyId, n } = parseEpisodeId(target.review.id);
  const story = listenCatalog.find((item) => item.id === storyId);
  const title = story?.episodes.find((item) => item.n === n)?.titleZh;
  const kind = target.review.kind === "pattern" ? "句型" : "听写";
  return `${story?.titleZh}《${title}》${kind}第 ${target.review.index + 1} 题`;
}

export interface FocusSuggestion {
  cause: Cause;
  text: string;
  /** Which question it is, so that "换一个" shows a change. */
  place: string;
  /** How many other questions "换一个" can offer. */
  others: number;
  target: FocusTarget;
}
export function focusSuggestion(
  progress: Progress,
  today: string,
  /** How often the learner asked for another question. */
  turn = 0,
): FocusSuggestion | null {
  if (progress.focus?.off || getLearningDays(progress).length < 2) return null;
  const { reviews, readingTasks } = studyToday(progress, today, 10);
  // What is due comes first. The words of the day have their own place.
  if (readingTasks.mistakes.length || reviews.some(({ due }) => due <= today))
    return null;
  for (const { cause, count } of openCauses(progress, today)) {
    if (progress.focus?.later?.[cause] === today) continue;
    const list = targets(progress, cause, today);
    if (!list.length) continue;
    const { label, hint } = CAUSES.find((item) => item.id === cause)!;
    const at = turn % list.length;
    return {
      place:
        placeOf(list[at]) +
        (list.length > 1 ? `（第 ${at + 1} 题，共 ${list.length} 题）` : ""),
      cause,
      text: `最近两周有 ${count} 道题把${label}弄错了，${hint}。`,
      others: list.length - 1,
      target: list[at],
    };
  }
  return null;
}
