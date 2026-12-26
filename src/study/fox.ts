/**
 * At most one line from the fox, always about something that happened. Without a fact it stays
 * silent. It never urges, and it says nothing about ability.
 */
import { localDate } from "../learning/activity-dates";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { alone } from "./challenge";
import { growthItems } from "./growth";
import { studyToday } from "./today";

const DAY = 86_400_000;
const noon = (day: string) => Date.parse(`${day}T12:00:00`);

export function foxLine(
  progress: Progress,
  today: string,
  /** An episode left half-way, with the sentence when the device knows it. */
  resume?: { title: string; line?: number } | null,
): string {
  const days = getLearningDays(progress).filter((day) => day <= today);
  if (!days.length) return "";
  if (studyToday(progress, today, 10).finished === 3)
    return "今天三项都练完了，明天见。";
  // Once today's practice has begun there is nothing to welcome back to.
  if (days.includes(today)) return "";
  const last = days[days.length - 1];
  if (resume)
    return resume.line && resume.line > 0
      ? `上次《${resume.title}》停在第 ${resume.line + 1} 句，要接着听吗？`
      : `上次在听《${resume.title}》，要接着听吗？`;
  const on = (at: string | undefined) =>
    at !== undefined && localDate(new Date(at)) === last;
  if (
    Object.values(progress.challenge?.items ?? {}).some(
      (entry) => alone(entry) && on(entry.first?.at),
    )
  )
    return "上次你自己写出了一条会议邀请，五项都说对了。";
  const corrected = growthItems(progress).filter(
    (item) => item.corrected && item.day === last,
  ).length;
  if (corrected) return `上次你订正了 ${corrected} 道题。`;
  const away = Math.round((noon(today) - noon(last)) / DAY);
  return away >= 3 ? "欢迎回来，从上次停下的地方接着来就好。" : "";
}
