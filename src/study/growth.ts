/**
 * "What did I practise, what shows it, and what next?" Everything here is counted from saved
 * results, so that each number can be opened. Nothing is estimated and no level is claimed.
 */
import { localDate } from "../learning/activity-dates";
import type { Evidence, Try } from "../learning/evidence";
import { correction, isCorrected, remembered } from "../learning/evidence";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { isEpisodeId, listenCatalog, parseEpisodeId } from "../listen/catalog";
import { nextEpisodeId } from "../listen/state";
import type { ListenReview } from "../listen/types";
import { findPassage } from "../reader/content";
import {
  addDays,
  createVocabState,
  WORD_STAGES,
  wordStage,
  type WordStage,
} from "../vocab/engine";
import type { DailyWords } from "../vocab/types";
import { studyToday } from "./today";

export const GROWTH_RANGES = [
  { id: "week", label: "最近 7 天", days: 7 },
  { id: "month", label: "最近 30 天", days: 30 },
  { id: "all", label: "全部", days: 0 },
] as const;
export type GrowthRange = (typeof GROWTH_RANGES)[number]["id"];

const GROUPS = { b: "listen", d: "write", p: "write", s: "write", q: "read" };
export type GrowthGroup = "listen" | "read" | "write";
export const GROWTH_GROUPS = [
  { id: "listen", label: "听力" },
  { id: "read", label: "阅读" },
  { id: "write", label: "听写、句型和开口" },
] as const;
const KINDS = {
  b: { kind: "blind", name: "盲听", unit: "题" },
  d: { kind: "dictation", name: "听写", unit: "句" },
  p: { kind: "pattern", name: "句型", unit: "题" },
  s: { kind: "speak", name: "开口", unit: "题" },
} as const;

export interface GrowthItem {
  key: string;
  group: GrowthGroup;
  title: string;
  /** Which question it was. */
  label: string;
  /** How it went, in words. */
  result: string;
  /** The first and the latest try side by side, once there are two. */
  trail?: string;
  /** Where that leaves the question now. */
  state?: string;
  /** Day of the latest try. */
  day: string;
  first: Try;
  last?: Try;
  /** Put right at some time. A later slip does not undo it. */
  corrected: boolean;
  /** Day on which it was put right first. */
  correctedDay?: string;
  /** Put right within the days of the report. */
  correctedIn?: boolean;
  /** The first try that showed it was remembered. */
  kept?: Try;
  /** Where the question can be practised again. */
  review?: ListenReview;
  passage?: string;
}

const helped = ({ aids = [] }: Try) =>
  aids.includes("answer")
    ? "先看了参考"
    : aids.includes("early")
      ? "没听到就先选了"
      : aids.includes("text")
        ? "先看了原文"
        : aids.includes("translation")
          ? "先看了翻译"
          : aids.includes("hint")
            ? "按提示改过"
            : "";

/** One try in a few words. */
const outcome = ({ ok, self, aids, soon }: Try) =>
  aids?.includes("answer")
    ? "看了参考"
    : ok === null
      ? self
        ? "自己判断会了"
        : "还要练"
      : ok
        ? aids?.includes("hint")
          ? "按提示改对"
          : aids?.includes("early")
            ? "没听到就选对"
            : soon
              ? "看过答案后答对"
              : "答对"
        : "没答对";
const monthDay = (at: string) => {
  const day = localDate(new Date(at));
  return `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
};
const dayOf = ({ at }: Try) => localDate(new Date(at));
/** Up to three real tries: the first, the one that proved it, and the latest. */
function progressOf(entry: Evidence & { first: Try; last: Try }): {
  trail: string;
  state: string;
} {
  const { first, last } = entry;
  const kept = remembered(entry);
  const sameDay = dayOf(first) === dayOf(last);
  const between =
    kept && dayOf(kept) !== dayOf(last)
      ? `独立答对（${monthDay(kept.at)}）→ `
      : "";
  const slipped = last.ok !== true && !(last.ok === null && last.self);
  return {
    trail:
      `${first.again ? "先前" : "第一次"}${outcome(first)}（${monthDay(first.at)}）→ ${between}` +
      `最近${outcome(last)}（${sameDay ? "同一天" : monthDay(last.at)}）`,
    state:
      slipped && isCorrected(entry)
        ? "以前订正过，这次又没答对，需要巩固"
        : last.aids?.includes("answer")
          ? "看过参考，等你不看参考再做一次"
          : last.ok && last.aids?.includes("hint")
            ? "是看着提示改对的，等你不看提示再做一次"
            : last.ok && last.aids?.includes("early")
              ? "还没听到答案就先选了，等你听完再选一次"
              : last.ok
                ? between && !last.soon
                  ? "隔了几天，依然能独立做对"
                  : last.soon && !sameDay
                    ? "刚看过答案，隔天再独立做对一次才算记住"
                    : sameDay
                      ? "当天做对了，隔天再独立做对一次就更稳"
                      : "隔了几天也能独立做对"
                : last.ok === null && last.self
                  ? "自己判断会了，还没有核对过"
                  : "还没稳，再练一次",
  };
}

function describe(entry: Evidence & { first: Try }): string {
  const { first, last } = entry;
  const right = correction(entry);
  if (first.ok === null) {
    if (right) return "自己判断还要练，后来核对答对";
    if (last?.ok) return "自己判断会了，核对也答对";
    if (last?.ok === false && !last.aids?.includes("answer"))
      return "后来核对没答对，还要练";
    return (last ?? first).self ? "自己判断会了" : "自己判断还要练";
  }
  const help = helped(first);
  if (help === "先看了参考")
    return last?.ok ? "先看了参考，后来答对" : "先看了参考";
  const start = first.again ? "再练时" : "第一次";
  if (first.ok) return help ? `${help}，答对` : `${start}答对`;
  if (right)
    return `${start}没答对，已订正（${
      remembered(entry)
        ? "隔天自己答对"
        : right.aids?.includes("hint")
          ? "按提示改对"
          : dayOf(right) === dayOf(first)
            ? "当天重做答对"
            : "看过答案后重做答对"
    }）`;
  return `${start}没答对，还没订正`;
}

function itemOf(id: string, slot: string, entry: Evidence): GrowthItem | null {
  const { first, last } = entry;
  const right = correction(entry);
  const kept = remembered(entry);
  const match = /^([bdpsq])(\d+)(?:\.(\d))?$/.exec(slot);
  if (!first || !match) return null;
  const letter = match[1] as keyof typeof GROUPS;
  const index = Number(match[2]);
  const base = {
    key: `${id}:${slot}`,
    group: GROUPS[letter] as GrowthGroup,
    result: describe({ ...entry, first }),
    day: localDate(new Date((last ?? first).at)),
    first,
    ...(last ? { last, ...progressOf({ ...entry, first, last }) } : {}),
    corrected: Boolean(right),
    ...(right ? { correctedDay: dayOf(right) } : {}),
    ...(kept ? { kept } : {}),
  };
  if (letter === "q") {
    const passage = findPassage(id);
    const question = passage?.questions[index];
    return passage && question
      ? {
          ...base,
          title: `《${passage.titleZh}》`,
          label: question.promptZh,
          passage: id,
        }
      : null;
  }
  if (!isEpisodeId(id)) return null;
  const { storyId, n } = parseEpisodeId(id);
  const episode = listenCatalog
    .find((story) => story.id === storyId)
    ?.episodes.find((item) => item.n === n);
  const { kind, name, unit } = KINDS[letter];
  const label =
    letter === "s" && index === 2
      ? "开口 · 复述"
      : `${name} · 第 ${index + 1} ${unit}`;
  return {
    ...base,
    title: `《${episode?.titleZh}》`,
    label,
    review: {
      id,
      kind,
      index,
      label,
      due: base.day,
      ...(match[3] ? { variant: Number(match[3]) } : {}),
    },
  };
}

/** Every answered question on record. */
export const growthItems = (progress: Progress): GrowthItem[] =>
  Object.entries(progress.evidence?.items ?? {}).flatMap(([id, slots]) =>
    Object.entries(slots).flatMap(
      ([slot, entry]) => itemOf(id, slot, entry) ?? [],
    ),
  );

/** First tries the app could judge. Only those say anything about a first try. */
export function firstTries(
  items: GrowthItem[],
  name: GrowthGroup,
  within: (day: string) => boolean,
): { total: number; right: number; aided: number; aidedRight: number } {
  const firsts = items.filter(
    ({ group, first }) =>
      group === name &&
      first.ok !== null &&
      !first.again &&
      !first.aids?.includes("answer") &&
      within(localDate(new Date(first.at))),
  );
  // Chosen early or with the text open is no failure to understand. It is counted apart.
  const own = firsts.filter(({ first }) => !first.aids?.length);
  const aided = firsts.filter(({ first }) => first.aids?.length);
  return {
    total: own.length,
    right: own.filter(({ first }) => first.ok).length,
    aided: aided.length,
    aidedRight: aided.filter(({ first }) => first.ok).length,
  };
}

export interface GrowthReport {
  range: GrowthRange;
  /** First day counted, or null for everything. */
  from: string | null;
  days: number;
  headline: string;
  items: GrowthItem[];
  corrected: number;
  groups: Record<GrowthGroup, { total: number; right: number; text: string }>;
  words: { answered: number; correct: number; fresh: number };
  stages: { id: WordStage; label: string; hint: string; count: number }[];
  /** Results from before single questions were recorded. Shown only with everything. */
  older: string[];
  empty: boolean;
}

export function growthReport(
  progress: Progress,
  today: string,
  range: GrowthRange,
): GrowthReport {
  const { days: span } = GROWTH_RANGES.find((item) => item.id === range)!;
  const from = span ? addDays(today, 1 - span) : null;
  const within = (day: string) => (!from || day >= from) && day <= today;
  const all = growthItems(progress);
  const items = all
    .filter((item) => within(item.day))
    .map((item) => ({
      ...item,
      correctedIn: Boolean(item.correctedDay && within(item.correctedDay)),
    }))
    .sort(
      (a, b) =>
        (b.last ?? b.first).at.localeCompare((a.last ?? a.first).at) ||
        a.key.localeCompare(b.key),
    );
  const corrected = items.filter((item) => item.correctedIn).length;

  const helpedBy = {
    listen: "提前选或先看了原文",
    read: "先看了那句的翻译",
    write: "看着提示写的",
  };
  const group = (name: GrowthGroup) => {
    const firsts = firstTries(items, name, within);
    const own = items.filter(
      ({ group, first }) => group === name && first.ok === null,
    ).length;
    const parts = [
      firsts.total && `第一次独立答对 ${firsts.right}/${firsts.total} 题`,
      firsts.aided &&
        `${firsts.total ? "另有 " : "暂无独立作答，"}${firsts.aided} 题${helpedBy[name]}，答对 ${firsts.aidedRight} 题`,
      own && `自己判断 ${own} 题`,
    ].filter(Boolean);
    const total = items.filter((item) => item.group === name).length;
    return {
      total,
      right: firsts.right,
      text:
        parts.join("，") || (total ? `再练了 ${total} 题` : "还没有逐题记录"),
    };
  };

  const vocab = progress.vocab ?? createVocabState();
  const words = { answered: 0, correct: 0, fresh: 0 };
  for (const [day, log] of Object.entries(vocab.log)) {
    if (!within(day)) continue;
    words.answered += log.r;
    words.correct += log.c;
    words.fresh += log.n;
  }
  const counts = new Map<WordStage, number>();
  for (const card of Object.values(vocab.cards)) {
    const stage = wordStage(card);
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }
  const days = getLearningDays(progress).filter(within).length;
  const label =
    range === "all" ? "到现在" : span === 7 ? "这 7 天" : "这 30 天";
  return {
    range,
    from,
    days,
    headline: !days
      ? range === "all"
        ? "先完成一次练习，这里就会有第一条记录。"
        : `${label}还没有学习记录，从上次停下的地方接着来就好。`
      : `${label}学了 ${days} 天${corrected ? `，订正了 ${corrected} 道题` : ""}。`,
    items,
    corrected,
    groups: {
      listen: group("listen"),
      read: group("read"),
      write: group("write"),
    },
    words,
    stages: WORD_STAGES.map((stage) => ({
      ...stage,
      count: counts.get(stage.id) ?? 0,
    })),
    older: range === "all" ? olderResults(progress) : [],
    empty: !days && !all.length && !Object.keys(vocab.cards).length,
  };
}

function olderResults(progress: Progress): string[] {
  const items = progress.evidence?.items ?? {};
  // An episode first heard earlier can have newer practice, which is marked as a repeat.
  const recorded = (id: string, letter: string) =>
    Object.entries(items[id] ?? {}).some(
      ([slot, entry]) =>
        slot.startsWith(letter) && entry.first && !entry.first.again,
    );
  const listened = Object.entries(progress.listen?.episodes ?? {}).flatMap(
    ([id, { blind }]) => (blind && !recorded(id, "b") ? [blind] : []),
  );
  const read = Object.entries(progress.reader?.passages ?? {}).flatMap(
    ([id, { questions, firstQuestions }]) => {
      const result = firstQuestions ?? questions;
      return result && !recorded(id, "q") ? [result] : [];
    },
  );
  const sum = (list: { answered: number; correct: number }[]) =>
    `答对 ${list.reduce((n, item) => n + item.correct, 0)}/${list.reduce((n, item) => n + item.answered, 0)} 题`;
  return [
    listened.length && `听力 ${listened.length} 集，第一次盲听${sum(listened)}`,
    read.length && `阅读 ${read.length} 篇，理解题${sum(read)}`,
  ].filter((text): text is string => Boolean(text));
}

export interface NextStep {
  text: string;
  action: string;
  target:
    | { type: "reader"; id: string }
    | { type: "review"; review: ListenReview }
    | { type: "vocab" }
    | { type: "listen"; id: string | null };
}

/** One suggestion: finish correcting, then what is due, then new words, then the course. */
export function growthNext(
  progress: Progress,
  today: string,
  daily: DailyWords = 10,
): NextStep {
  const { readingTasks, reviews, vocab } = studyToday(progress, today, daily);
  const [mistake] = readingTasks.mistakes;
  if (mistake)
    return {
      text: `《${mistake.title}》还有 ${mistake.wrong} 题没订正`,
      action: "去订正",
      target: { type: "reader", id: mistake.id },
    };
  const due = reviews.find((item) => item.due <= today);
  if (due)
    return {
      text: `今天该重练：${due.label}`,
      action: "现在练",
      target: { type: "review", review: due },
    };
  if (vocab.reviews)
    return {
      text: `有 ${vocab.reviews} 个词该复习了`,
      action: "去复习",
      target: { type: "vocab" },
    };
  if (vocab.fresh)
    return {
      text: `没有到期的内容，今天还可以学 ${vocab.fresh} 个新词`,
      action: "去背词",
      target: { type: "vocab" },
    };
  return {
    text: "没有到期的内容，接着听下一集",
    action: "去听力",
    target: { type: "listen", id: nextEpisodeId(progress.listen) },
  };
}
