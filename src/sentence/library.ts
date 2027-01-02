/**
 * The sentences that come with the app, explained by hand. They need no service and no sign-in,
 * and go through the same check as an analysis from the service.
 */
import { basic } from "./library-basic";
import { more } from "./library-more";
import { people } from "./library-people";
import { scenes } from "./library-scenes";
import { buildDraft } from "./draft";
import { readAnalysis, type SentenceAnalysis } from "./schema";

export interface Lesson {
  id: string;
  group: string;
  zh: string;
  en: string;
}
const grammar = [...basic, ...more];
const situations = [...scenes, ...people];
const drafts = [...grammar, ...situations];
export const lessons: Lesson[] = drafts.map(({ id, group, zh, en }) => ({
  id,
  group,
  zh,
  en,
}));
const groupsOf = (items: { group: string }[]) => [
  ...new Set(items.map(({ group }) => group)),
];
/** The same list twice: by where one needs the sentence, and by how it is built. */
export const lessonGroups = {
  scene: groupsOf(situations),
  grammar: groupsOf(grammar),
};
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

/** Every sentence that can be looked up: the lessons and what their practice asks for. */
export const searched = drafts.flatMap((draft) => [
  { id: draft.id, zh: draft.zh, en: draft.en, via: "" },
  ...draft.practice.map((line) => {
    const [zh, answers] = line.split(">");
    return { id: draft.id, zh, en: answers.split("|")[0], via: zh };
  }),
]);
