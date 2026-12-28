/**
 * How much an account has practised, for the site owner. Only counts from the uploaded record:
 * no answers, no words of the learner and no judgement of their level.
 */
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { addDays } from "../vocab/engine";

export interface Usage {
  /** Days with at least one verified practice. */
  days: number;
  /** Of these, in the last seven days including today. */
  week: number;
  /** The latest such day, or null. */
  last: string | null;
  words: number;
  episodes: number;
  texts: number;
  questions: number;
  /** The last fourteen days on which something was practised. */
  recent: string[];
}

export function usageOf(progress: Progress, today: string): Usage {
  const days = getLearningDays(progress).filter((day) => day <= today);
  const from = addDays(today, -6);
  const since = addDays(today, -13);
  return {
    days: days.length,
    week: days.filter((day) => day >= from).length,
    last: days[days.length - 1] ?? null,
    words: Object.keys(progress.vocab?.cards ?? {}).length,
    episodes: Object.values(progress.listen?.episodes ?? {}).filter(
      ({ blind }) => blind,
    ).length,
    texts: Object.values(progress.reader?.passages ?? {}).filter(
      ({ questions, firstQuestions }) => questions ?? firstQuestions,
    ).length,
    questions: Object.values(progress.evidence?.items ?? {}).reduce(
      (sum, slots) =>
        sum + Object.values(slots).filter(({ first }) => first).length,
      0,
    ),
    recent: days.filter((day) => day >= since),
  };
}
