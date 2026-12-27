/**
 * Who is learning decides what comes first: series, texts, how many words, and what Today shows.
 * The rules are the same for everyone. The choice stays on the device and is never uploaded.
 */
import { episodeId, isEpisodeId, listenCatalog } from "../listen/catalog";
import { nextEpisodeId } from "../listen/state";
import type { ListenState } from "../listen/types";
import { readerPassages } from "../reader/content";
import type { ReaderState } from "../reader/types";
import type { DailyWords } from "../vocab/types";

export interface Role {
  id: string;
  label: string;
  note: string;
  /** Series in the order they are offered. */
  stories: string[];
  daily: DailyWords;
  /** Shown above today's tasks. */
  line: string;
  /** Slow speech and the text first. */
  gentle?: boolean;
  /** The workplace route belongs on Today. */
  route?: boolean;
  /** Longer texts about school life come first once the basics are known. */
  school?: boolean;
}

export const roles: Role[] = [
  {
    id: "school",
    label: "高中生",
    note: "校园故事，词汇量往上走",
    stories: ["school", "campus", "friends", "ideas"],
    daily: 20,
    line: "先记词，再听一集校园故事，最后读一篇",
    school: true,
  },
  {
    id: "college",
    label: "大学生",
    note: "听力和学术词",
    stories: ["campus", "ideas", "friends", "career"],
    daily: 20,
    line: "从校园听力练到能聊观点",
  },
  {
    id: "work",
    label: "上班族",
    note: "开会、回消息，零碎时间练",
    stories: ["work", "career", "health"],
    daily: 10,
    line: "没时间就只练 3 分钟，有空再听一集",
    route: true,
  },
  {
    id: "abroad",
    label: "准备出国",
    note: "机场、点餐、问路，马上能用",
    stories: ["trip", "city", "health", "campus"],
    daily: 10,
    line: "先练出门用得上的话",
  },
  {
    id: "zero",
    label: "从零开始",
    note: "慢一点，先看懂再听",
    stories: ["work", "city", "friends"],
    daily: 5,
    line: "每天几个词，一段慢速对话就够",
    gentle: true,
  },
  {
    id: "any",
    label: "随便看看",
    note: "挑喜欢的故事听",
    stories: ["friends", "trip", "community", "city"],
    daily: 10,
    line: "想练哪个就练哪个",
  },
];

export const findRole = (id: unknown) =>
  roles.find((role) => role.id === id) ?? null;

/**
 * The hardest sentence a newcomer can read picks the first new word. It is a rough start, not a
 * result: the level test and "我已经会了" both correct it.
 */
export const startLevels = [
  { id: "none", en: "", label: "都看不懂，从头学", from: 1 },
  { id: "a", en: "My name is Lin.", label: "", from: 1 },
  { id: "b", en: "I need to change my ticket.", label: "", from: 301 },
  {
    id: "c",
    en: "We had to put off the match because of the rain.",
    label: "",
    from: 1001,
  },
  {
    id: "d",
    en: "Few people questioned whether the plan would actually reduce waste.",
    label: "",
    from: 2001,
  },
] as const;

/** Resume what is open; otherwise the first episode of this role's series not heard yet. */
export function roleEpisode(
  listen: ListenState | undefined,
  role: Role | null,
): string | null {
  const usual = nextEpisodeId(listen);
  if (!role) return usual;
  const entries = listen?.episodes ?? {};
  if (usual && entries[usual] && !entries[usual].done) return usual;
  for (const id of role.stories)
    for (const episode of listenCatalog.find((story) => story.id === id)
      ?.episodes ?? []) {
      const next = episodeId(id, episode.n);
      if (!entries[next] && isEpisodeId(next)) return next;
    }
  return usual;
}

export const isSchoolText = (id: string) => id.startsWith("school-");

/** The next unread text for this role, or the usual order without one. */
export function rolePassage(
  reader: ReaderState | undefined,
  role: Role | null,
  startRank = 1,
): string | null {
  const unread = readerPassages.filter(({ id }) => !reader?.passages[id]);
  // The long texts need more than the first thousand words.
  const own = unread.filter(({ id }) => isSchoolText(id));
  const usual = unread.filter(({ id }) => !isSchoolText(id));
  return (
    (role?.school && startRank > 1000
      ? [...own, ...usual]
      : [...usual, ...own])[0]?.id ?? null
  );
}
