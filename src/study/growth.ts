/**
 * "What did I practise, what shows it, and what next?" Everything here is counted from saved
 * results, so that each number can be opened. Nothing is estimated and no level is claimed.
 */
import { localDate } from "../learning/activity-dates";
import type { Aid, Evidence, Try } from "../learning/evidence";
import {
  correction,
  hasSlipped,
  isCorrected,
  remembered,
  STANDINGS,
  standingOf,
  undecided,
  type Standing,
} from "../learning/evidence";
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
  /** Where the question stands, the same on every page. */
  standing: Standing;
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
        ? "提交前看过原文"
        : aids.includes("translation")
          ? "先看了翻译"
          : aids.includes("hint")
            ? "按提示改过"
            : "";

/** One try in a few words. */
const outcome = (attempt: Try) => {
  const { ok, self, aids, soon, near, loose, changed } = attempt;
  return aids?.includes("answer")
    ? ok
      ? "看过答案后答对"
      : "看了参考"
    : ok === null
      ? self
        ? "自己判断会了"
        : changed
          ? undecided(attempt)
          : "还要练"
      : ok
        ? aids?.includes("hint")
          ? "按提示改对"
          : aids?.includes("early")
            ? "没听到就选对"
            : aids?.includes("translation")
              ? "看过翻译后答对"
              : soon
                ? near
                  ? "隔了不到 6 小时答对"
                  : "看过答案后答对"
                : loose
                  ? "空格答对，整句有差异"
                  : "答对"
        : "没答对";
};
const monthDay = (at: string) => {
  const day = localDate(new Date(at));
  return `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
};
const dayOf = ({ at }: Try) => localDate(new Date(at));
/** "第二天" and "隔了 4 天" are what the calendar says, never more. */
export const gapText = (from: Try, to: Try) => {
  const days = Math.round(
    (Date.parse(`${dayOf(to)}T12:00:00Z`) -
      Date.parse(`${dayOf(from)}T12:00:00Z`)) /
      86_400_000,
  );
  return days <= 0 ? "当天" : days === 1 ? "第二天" : `隔了 ${days} 天`;
};
/** Where a later try leaves the question. */
function stateOf(entry: Evidence & { first: Try; last: Try }): string {
  const { first, last } = entry;
  const kept = remembered(entry);
  const has = (aid: Aid) => last.aids?.includes(aid);
  if (hasSlipped(entry))
    return isCorrected(entry)
      ? "以前订正过，这次又没答对，需要巩固"
      : "以前答对过，这次没答对，需要巩固";
  if (last.ok === null)
    return !last.self
      ? "还没稳，再练一次"
      : isCorrected(entry) || first.ok
        ? "以前核对答对过，这次是你自己判断，没有再核对"
        : "自己判断会了，还没有核对过";
  if (has("answer")) return "看过参考，等你不看参考再做一次";
  if (!last.ok) return "还没稳，再练一次";
  if (has("hint")) return "是看着提示改对的，等你不看提示再做一次";
  if (has("early")) return "还没听到答案就先选了，等你听完再选一次";
  if (has("translation")) return "先看了翻译，等你不看翻译再做一次";
  if (kept && last.at > kept.at && !last.soon)
    return `${gapText(kept, last)}再做，依然能独立做对`;
  if (last.near)
    return "没看答案就做对了，但离上次不到 6 小时，过一晚再独立做对一次才算记住";
  if (last.soon) return "刚看过答案，隔天再独立做对一次才算记住";
  if (kept) return `${gapText(first, last)}也能独立做对`;
  return dayOf(first) === dayOf(last)
    ? "当天做对了，隔天再独立做对一次就更稳"
    : "刚做过没多久，过几天再独立做对一次才算记住";
}
/** Up to three real tries: the first, the one that proved it, and the latest. */
function progressOf(entry: Evidence & { first: Try; last: Try }): {
  trail: string;
  state: string;
} {
  const { first, last } = entry;
  const kept = remembered(entry);
  const between =
    kept && dayOf(kept) !== dayOf(last)
      ? `独立答对（${monthDay(kept.at)}）→ `
      : "";
  return {
    trail:
      `${first.again ? "先前" : "第一次"}${outcome(first)}（${monthDay(first.at)}）→ ${between}` +
      `最近${outcome(last)}（${dayOf(first) === dayOf(last) ? "同一天" : monthDay(last.at)}）`,
    state: stateOf(entry),
  };
}

function describe(entry: Evidence & { first: Try }): string {
  const { first, last } = entry;
  const standing = standingOf(entry);
  const start = first.again ? "再练时" : "第一次";
  const began =
    helped(first) === "先看了参考"
      ? "先看了参考"
      : first.ok === null
        ? `${start}${undecided(first)}`
        : `${start}没答对`;
  switch (standing) {
    case "own":
      return `${start}答对${first.loose ? "空格，整句有差异" : ""}`;
    case "aided":
      return `${helped(first)}，答对`;
    case "self":
      return last?.ok
        ? "自己判断会了，核对也答对"
        : last?.ok === false && !last.aids?.includes("answer")
          ? "后来核对没答对，还要练"
          : began;
    case "open":
      return began === "先看了参考"
        ? began
        : first.ok === null
          ? last?.ok === false && !last.aids?.includes("answer")
            ? "后来核对没答对，还要练"
            : began
          : `${began}，还没订正`;
    case "judged":
      return `${began}，后来自己判断会了，没有核对`;
    default:
      return correction(entry)
        ? `${began}，已订正（${STANDINGS[standing]}）`
        : `${began}，${standing === "copied" ? "重做时答对" : STANDINGS[standing]}`;
  }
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
    standing: standingOf(entry),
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

/** How an answer with help came about, one name each. Choosing before listening is no hint. */
const AIDED: Record<string, string> = {
  early: "没听到就选对",
  text: "看过原文后答对",
  translation: "看过翻译后答对",
  hint: "看着提示答对",
};
const ORDER: [Standing, string][] = [
  ["own", "第一次独立答对"],
  ["aided", ""],
  ["kept", STANDINGS.kept],
  ["redone", STANDINGS.redone],
  ["near", STANDINGS.near],
  ["hinted", STANDINGS.hinted],
  ["copied", STANDINGS.copied],
  ["self", "自己判断会了"],
  ["judged", "自己判断会了"],
  ["open", STANDINGS.open],
];
export interface Tally {
  /** The questions counted. The rows add up to them. */
  items: GrowthItem[];
  own: number;
  rows: { name: string; count: number }[];
}
/**
 * Where the questions of a group stand, in the very words and numbers of each exercise's own
 * summary. What was managed at the first try belongs to the days it was managed in.
 */
export function tallyOf(
  items: GrowthItem[],
  name: GrowthGroup,
  within: (day: string) => boolean,
): Tally {
  const counted = items.filter(
    ({ group, first, standing, correctedIn }) =>
      group === name &&
      (correctedIn ||
        (!first.again &&
          (!["own", "aided", "self"].includes(standing) ||
            within(dayOf(first))))),
  );
  const rows: Tally["rows"] = [];
  const add = (label: string, count: number) => {
    const row = rows.find((item) => item.name === label);
    if (row) row.count += count;
    else if (count) rows.push({ name: label, count });
  };
  for (const [standing, label] of ORDER) {
    const here = counted.filter((item) => item.standing === standing);
    if (standing !== "aided") add(label, here.length);
    else
      for (const [aid, text] of Object.entries(AIDED))
        add(
          text,
          here.filter(
            ({ first }) =>
              Object.keys(AIDED).find((one) =>
                first.aids?.includes(one as Aid),
              ) === aid,
          ).length,
        );
  }
  return {
    items: counted,
    own: counted.filter(({ standing }) => standing === "own").length,
    rows,
  };
}
/** With what each first answer was given. Together with those given alone they are all of them. */
const FIRST_WITH: [(first: Try) => boolean, string][] = [
  [({ aids }) => Boolean(aids?.includes("answer")), "先看参考"],
  [({ aids }) => Boolean(aids?.includes("early")), "提前选择"],
  [({ aids }) => Boolean(aids?.includes("text")), "借助原文"],
  [({ aids }) => Boolean(aids?.includes("translation")), "借助翻译"],
  [({ aids }) => Boolean(aids?.includes("hint")), "看着提示"],
  [({ changed }) => Boolean(changed), "写完又改过"],
  [({ ok }) => ok === null, "自己判断"],
];
const tallyText = (rows: Tally["rows"]) =>
  rows.map(({ name, count }) => `${name} ${count} 题`).join("，");

export interface GrowthReport {
  range: GrowthRange;
  /** First day counted, or null for everything. */
  from: string | null;
  days: number;
  headline: string;
  items: GrowthItem[];
  corrected: number;
  groups: Record<
    GrowthGroup,
    Tally & {
      total: number;
      /** How many, how many alone, with what help, and what came of the rest. */
      lines: string[];
      /** The same in one line. */
      text: string;
    }
  >;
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

  const group = (name: GrowthGroup) => {
    const tally = tallyOf(items, name, within);
    const firsts = firstTries(items, name, within);
    const all = items.filter((item) => item.group === name);
    const begun = all.filter(
      ({ first }) => !first.again && within(dayOf(first)),
    );
    const helped = FIRST_WITH.map(([, label]) => ({ label, count: 0 }));
    for (const { first } of begun) {
      const at = FIRST_WITH.findIndex(([fits]) => fits(first));
      if (at >= 0) helped[at].count += 1;
    }
    const before = all.length - begun.length;
    const told = new Set([
      ORDER[0][1],
      STANDINGS.self,
      "自己判断会了",
      ...Object.values(AIDED),
    ]);
    const lines = all.length
      ? [
          `共练习 ${all.length} 题`,
          firsts.total
            ? `独立作答 ${firsts.total} 题，第一次答对 ${firsts.right} 题`
            : begun.length
              ? "还没有独立作答的"
              : "",
          [
            ...helped
              .filter(({ count }) => count)
              .map(({ label, count }) => `${label} ${count} 题`),
            before && `以前练过 ${before} 题`,
          ]
            .filter(Boolean)
            .join("，"),
          // What became of those that were not right alone at once.
          tallyText(tally.rows.filter((row) => !told.has(row.name))).replace(
            /^(?=.)/,
            "第一次没独立答对的，现在：",
          ),
        ].filter(Boolean)
      : [];
    return {
      ...tally,
      total: all.length,
      lines,
      text: lines.join("。") || "还没有逐题记录",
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
    | { type: "vocab"; review?: true }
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
      target: { type: "vocab", review: true },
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
