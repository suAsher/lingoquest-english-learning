import type { Progress } from "./types";

// Local calendar day of an ISO time (kept here to avoid an import cycle with engine.ts).
const localDayOf = (iso: string) => {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

/** Main-line days: answering words, finishing an episode, or checking a reading. */
const mainLineCache = new WeakMap<Progress, Set<string>>();
export function mainLineDays(progress: Progress): Set<string> {
  const cached = mainLineCache.get(progress);
  if (cached) return cached;
  const days = new Set<string>();
  for (const [day, log] of Object.entries(progress.vocab?.log ?? {}))
    if (log.n + log.r > 0) days.add(day);
  for (const entry of Object.values(progress.listen?.episodes ?? {}))
    if (entry.done) days.add(entry.done);
  for (const entry of Object.values(progress.reader?.passages ?? {}))
    if (entry.checks.length || entry.step === "summary") {
      const day = localDayOf(entry.lastAt);
      if (day) days.add(day);
    }
  mainLineCache.set(progress, days);
  return days;
}

/**
 * One definition of "a day you learned", used by the streak, the seven-day strip and the
 * calendar: any verified task or explicitly self-reported speaking, never mere visits.
 */
export function hasLearningOn(progress: Progress, day: string): boolean {
  const adventure = progress.adventure.daily[day];
  return Boolean(
    mainLineDays(progress).has(day) ||
    progress.coach?.practiceDays.includes(day) ||
    progress.conversation?.practiceDays.includes(day) ||
    progress.practice?.practiceDays.includes(day) ||
    progress.history[day]?.xp > 0 ||
    adventure?.waves.length ||
    adventure?.missions.length ||
    progress.games.spokenDays.includes(day) ||
    progress.harbor?.history.some((entry) => entry.day === day) ||
    progress.harbor?.practiceDays?.includes(day),
  );
}

export function getLearningDays(progress: Progress): string[] {
  return [
    ...new Set([
      ...(progress.coach?.practiceDays ?? []),
      ...(progress.conversation?.practiceDays ?? []),
      ...(progress.practice?.practiceDays ?? []),
      ...Object.keys(progress.history),
      ...Object.keys(progress.adventure.daily),
      ...progress.games.spokenDays,
      ...(progress.harbor?.history.map((entry) => entry.day) ?? []),
      ...(progress.harbor?.practiceDays ?? []),
      ...mainLineDays(progress),
    ]),
  ]
    .filter((day) => hasLearningOn(progress, day))
    .sort();
}
