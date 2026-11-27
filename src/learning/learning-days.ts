import type { Progress } from "./types";

/** Activity days include verified tasks and explicitly self-reported speaking, never mere visits. */
export function hasLearningOn(progress: Progress, day: string): boolean {
  const adventure = progress.adventure.daily[day];
  return Boolean(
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
    ]),
  ]
    .filter((day) => hasLearningOn(progress, day))
    .sort();
}
