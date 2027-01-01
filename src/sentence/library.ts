/**
 * The sentences that come with the app, explained by hand. They need no service and no sign-in,
 * and go through the same check as an analysis from the service.
 */
import { basic } from "./library-basic";
import { more } from "./library-more";
import { buildDraft } from "./draft";
import { readAnalysis, type SentenceAnalysis } from "./schema";

export interface Lesson {
  id: string;
  group: string;
  zh: string;
  en: string;
}
const drafts = [...basic, ...more];
export const lessons: Lesson[] = drafts.map(({ id, group, zh, en }) => ({
  id,
  group,
  zh,
  en,
}));
export const lessonGroups = [...new Set(lessons.map(({ group }) => group))];
/** The six suggested under the box. */
export const EXAMPLES = [
  "get-up",
  "busy",
  "bought",
  "worked",
  "homework",
  "if-rain",
];
export function openLesson(id: string): SentenceAnalysis | null {
  const draft = drafts.find((item) => item.id === id);
  return draft ? readAnalysis(buildDraft(draft)) : null;
}
/** The prepared lesson for exactly this sentence, whatever its marks. */
export const lessonFor = (zh: string): string | null => {
  const key = (text: string) => text.replace(/[\p{P}\p{S}\s]/gu, "");
  return lessons.find((item) => key(item.zh) === key(zh))?.id ?? null;
};
