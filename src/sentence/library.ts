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

export interface FoundLesson extends Lesson {
  /** The sentence of its practice that was looked for, when the lesson itself is another one. */
  via: string;
}
const searched = drafts.flatMap((draft) => [
  { id: draft.id, zh: draft.zh, en: draft.en, via: "" },
  ...draft.practice.map((line) => {
    const [zh, answers] = line.split(">");
    return { id: draft.id, zh, en: answers.split("|")[0], via: zh };
  }),
]);
const letters = (text: string) => [
  ...text.replace(/[\p{P}\p{S}\s]/gu, "").toLowerCase(),
];
/** In nearly every sentence, so they say little about which one is meant. */
const COMMON = new Set("我你他她它们的了吗呢吧是不有在很都这那个一");
/** Prepared sentences that share what was typed, the closest first, each lesson once. */
export function findLessons(query: string, most = 8): FoundLesson[] {
  const typed = letters(query);
  const telling = typed.filter((char) => !COMMON.has(char));
  const wanted = [...new Set(telling.length ? telling : typed)];
  if (!wanted.length) return [];
  const words = /^[a-z0-9' ]{2,}$/i.test(query.trim())
    ? ` ${query.trim().toLowerCase()}`
    : "";
  const hits = searched
    .map((item) => {
      if (words)
        return {
          ...item,
          score: ` ${item.en.toLowerCase()}`.includes(words) ? 1 : 0,
        };
      const own = letters(item.zh);
      const line = own.join("");
      const share =
        wanted.filter((char) => own.includes(char)).length / wanted.length;
      // Two characters that also stand together there are far more likely the same word.
      const pairs = typed
        .slice(1)
        .filter((char, i) => line.includes(typed[i] + char)).length;
      return {
        ...item,
        // A short word has to be there as a whole.
        score:
          share < (wanted.length < 3 ? 1 : 0.5)
            ? 0
            : share + pairs / Math.max(1, typed.length - 1),
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.via.length - b.via.length);
  const found = new Map<string, FoundLesson>();
  for (const { id, via } of hits)
    if (!found.has(id) && found.size < most)
      found.set(id, { ...lessons.find((item) => item.id === id)!, via });
  // "点餐" names a situation rather than a word in a sentence.
  if (!found.size && typed.length > 1)
    return lessons
      .filter(({ group }) => group.includes(typed.join("")))
      .map((item) => ({ ...item, via: "" }));
  return [...found.values()];
}
