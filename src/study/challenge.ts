/**
 * The same goal in a situation not met before. The first answer to each task is kept as it was,
 * with the help used, so that two attempts weeks apart can be compared. Results and conditions
 * are stored, never the learner's words.
 */
import { localDate } from "../learning/activity-dates";
import { getLearningDays } from "../learning/learning-days";
import type { Progress } from "../learning/types";
import { addDays } from "../vocab/engine";
import {
  checkInvite,
  dayZh,
  INVITE_CONDITIONS,
  inviteIssues,
  type InviteCheck,
  type InviteCondition,
  type InviteTask,
  type InviteVerdict,
} from "./invite-check";

/** Raise this when the check changes what passes. Older results are then no longer compared. */
export const CHALLENGE_RULES = 1;

export interface ChallengeTask extends InviteTask {
  id: string;
  prompt: string;
  sample: string;
  /** Days after the first task of the goal. The last one replaces a task done with help. */
  after: number;
}
const task = (
  id: string,
  to: string,
  day: string,
  after: number,
): ChallengeTask => ({
  id,
  to,
  day,
  after,
  prompt: `你正在给 ${to} 写消息。请礼貌地邀请对方本人参加${dayZh(day)}的电话会议。`,
  sample: `Hi ${to}, could you join the conference call on ${day[0].toUpperCase()}${day.slice(1)}?`,
});
/**
 * One goal, one level, five things to say each. Thursday is left out: an example sentence of
 * the course already says "join the call on Thursday".
 */
export const challengeTasks: ChallengeTask[] = [
  task("invite-a", "Alex", "tuesday", 0),
  task("invite-b", "Mia", "friday", 7),
  task("invite-c", "Ben", "monday", 30),
  task("invite-d", "Sara", "wednesday", 37),
];
export const CHALLENGE_GOAL = "邀请同事参加电话会议";
export const CHALLENGE_HINT =
  "可以用 I was wondering if you could … 或 Could you …。电话会议是 conference call，星期前用 on。";
/** Shown before the hint opens, because opening it cannot be undone. */
export const CHALLENGE_HINT_NOTICE =
  "看了提示，这一题会记为“看提示完成”，不算独立做到。仍然可以继续练。";
const GAP = 7;

export interface ChallengeTry {
  at: string;
  verdict: InviteVerdict;
  miss?: InviteCondition[];
  /** The hint was open before this answer. */
  hint?: true;
  rules: number;
}
export interface ChallengeEntry {
  first?: ChallengeTry;
  last?: ChallengeTry;
  tries?: number;
  hint?: true;
}
export interface ChallengeState {
  items: Record<string, ChallengeEntry>;
  /** Monday of the week in which the learner passed on the invitation. */
  skipped?: string;
}
export type ChallengeEvent =
  | { type: "hint"; id: string }
  | {
      type: "answer";
      id: string;
      verdict: InviteVerdict;
      miss: InviteCondition[];
    }
  | { type: "skip"; week: string };

const VERDICTS: InviteVerdict[] = ["pass", "conflict", "incomplete", "unsure"];
const CONDITIONS = INVITE_CONDITIONS.map((item) => item.id);
const known = (id: string) => challengeTasks.some((item) => item.id === id);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function fail(): never {
  throw new Error("挑战记录格式无效，请保留备份后重试。");
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  return value as Record<string, unknown>;
}
function parseTry(value: unknown): ChallengeTry {
  const raw = object(value);
  const miss = raw.miss ?? [];
  if (
    typeof raw.at !== "string" ||
    raw.at.length > 40 ||
    Number.isNaN(Date.parse(raw.at)) ||
    !VERDICTS.includes(raw.verdict as InviteVerdict) ||
    !Array.isArray(miss) ||
    miss.length > 20 ||
    !Number.isSafeInteger(raw.rules)
  )
    fail();
  const kept = CONDITIONS.filter((id) => (miss as unknown[]).includes(id));
  return {
    at: raw.at,
    verdict: raw.verdict as InviteVerdict,
    ...(kept.length ? { miss: kept } : {}),
    ...(raw.hint === true ? { hint: true as const } : {}),
    rules: raw.rules as number,
  };
}
export function parseChallengeState(value: unknown): ChallengeState {
  const raw = object(value);
  const entries = Object.entries(object(raw.items));
  if (
    entries.length > 200 ||
    (raw.skipped !== undefined &&
      (typeof raw.skipped !== "string" || !DAY.test(raw.skipped)))
  )
    fail();
  return {
    items: Object.fromEntries(
      entries
        .filter(([id]) => known(id))
        .map(([id, value]) => {
          const entry = object(value);
          const tries = entry.tries ?? 0;
          if (
            typeof tries !== "number" ||
            !Number.isSafeInteger(tries) ||
            tries < 0 ||
            tries > 9_999 ||
            (entry.last !== undefined && entry.first === undefined)
          )
            fail();
          return [
            id,
            {
              ...(entry.first === undefined
                ? {}
                : { first: parseTry(entry.first) }),
              ...(entry.last === undefined
                ? {}
                : { last: parseTry(entry.last) }),
              ...(tries ? { tries } : {}),
              ...(entry.hint === true ? { hint: true as const } : {}),
            },
          ];
        }),
    ),
    ...(raw.skipped === undefined ? {} : { skipped: raw.skipped as string }),
  };
}

export function applyChallenge(
  state: ChallengeState | undefined,
  event: ChallengeEvent,
  now = new Date().toISOString(),
): ChallengeState {
  const base = state ?? { items: {} };
  if (event.type === "skip")
    return DAY.test(event.week) && !(base.skipped && base.skipped >= event.week)
      ? { ...base, skipped: event.week }
      : base;
  if (!known(event.id)) return base;
  const entry = base.items[event.id] ?? {};
  const save = (next: ChallengeEntry): ChallengeState => ({
    ...base,
    items: { ...base.items, [event.id]: next },
  });
  if (event.type === "hint")
    return entry.hint || entry.first ? base : save({ ...entry, hint: true });
  const { first, last, hint, tries = 0 } = entry;
  // A resent or doubly tapped submission carries the same time.
  if (now === first?.at || now === last?.at) return base;
  const attempt: ChallengeTry = {
    at: now,
    verdict: event.verdict,
    ...(event.miss.length ? { miss: event.miss } : {}),
    ...(hint ? { hint } : {}),
    rules: CHALLENGE_RULES,
  };
  const more = {
    tries: Math.min(tries + 1, 9_999),
    ...(hint ? { hint } : {}),
  };
  if (!first) return save({ first: attempt, ...more });
  // Another device answered earlier and has only now come online.
  if (now < first.at)
    return save({ first: attempt, last: last ?? first, ...more });
  return save({ first, last: last && now < last.at ? last : attempt, ...more });
}

/** Judges an answer and gives the event to save. The text itself goes no further. */
export function answerChallenge(
  item: ChallengeTask,
  text: string,
): { check: InviteCheck; event: ChallengeEvent } {
  const check = checkInvite(item, text);
  return {
    check,
    event: {
      type: "answer",
      id: item.id,
      verdict: check.verdict,
      miss: check.miss,
    },
  };
}

const dayOf = (attempt: ChallengeTry) => localDate(new Date(attempt.at));
/** Did it alone: a first answer that passed, without the hint. */
export const alone = (entry: ChallengeEntry | undefined) =>
  entry?.first?.verdict === "pass" && !entry.first.hint;

/** The next task not answered yet and the day it opens, or null when all are used. */
export function nextChallenge(
  state: ChallengeState | undefined,
): { task: ChallengeTask; opens: string | null } | null {
  const items = state?.items ?? {};
  const open = challengeTasks.filter(({ id }) => !items[id]?.first);
  if (!open.length) return null;
  const done = challengeTasks.flatMap(({ id }) => items[id]?.first ?? []);
  if (!done.length) return { task: challengeTasks[0], opens: null };
  const days = done.map(dayOf).sort();
  const pause = addDays(days[days.length - 1], GAP);
  // With help there is nothing to compare yet, so the spare task fills in early.
  const helped = done.some((attempt) => attempt.hint);
  const spare = challengeTasks[challengeTasks.length - 1];
  const [first] = open
    .map((item) => {
      const planned = addDays(
        days[0],
        item === spare && helped ? 0 : item.after,
      );
      return { task: item, opens: planned > pause ? planned : pause };
    })
    .sort((a, b) => a.opens.localeCompare(b.opens));
  return first;
}

export const weekStart = (day: string) =>
  addDays(day, -((new Date(`${day}T12:00:00`).getDay() + 6) % 7));

/**
 * Whether Today should mention it: once the learner has practised on an earlier day, when a new
 * task is open, unless one was answered or passed on this week.
 */
export function offerChallenge(
  progress: Progress,
  today: string,
): ChallengeTask | null {
  const state = progress.challenge;
  const next = nextChallenge(state);
  const week = weekStart(today);
  if (
    !next ||
    (next.opens && next.opens > today) ||
    state?.skipped === week ||
    Object.values(state?.items ?? {}).some(
      ({ first }) => first && dayOf(first) >= week,
    ) ||
    !getLearningDays(progress).some((day) => day < today)
  )
    return null;
  return next.task;
}

export function tryText(attempt: ChallengeTry): string {
  const issues = inviteIssues(attempt.miss ?? []);
  const result =
    attempt.verdict === "pass"
      ? "五项都说对了"
      : attempt.verdict === "unsure"
        ? "已提交，意思待确认"
        : attempt.verdict === "conflict"
          ? `${issues}有误`
          : `${issues}没说清`;
  return attempt.hint ? `看了提示，${result}` : result;
}

export interface ChallengeRecord {
  task: ChallengeTask;
  entry: ChallengeEntry & { first: ChallengeTry };
  day: string;
  text: string;
  /** Right only after a first answer that was not. */
  corrected: boolean;
}
/** Answered tasks, the latest first answer on top. */
export function challengeRecords(
  state: ChallengeState | undefined,
): ChallengeRecord[] {
  return challengeTasks
    .flatMap((item) => {
      const entry = state?.items[item.id];
      if (!entry?.first) return [];
      const corrected =
        entry.first.verdict !== "pass" && entry.last?.verdict === "pass";
      return [
        {
          task: item,
          entry: { ...entry, first: entry.first },
          day: dayOf(entry.first),
          text: `${entry.first.verdict === "pass" && !entry.first.hint ? "第一次独立做到" : tryText(entry.first)}${corrected ? "，已订正" : ""}`,
          corrected,
        },
      ];
    })
    .sort((a, b) => b.entry.first.at.localeCompare(a.entry.first.at));
}

export interface ChallengePair {
  before: ChallengeRecord;
  now: ChallengeRecord;
  /** Whole days between the two first answers. */
  days: number;
  headline: string;
  /** Both were done alone and could be judged, so a difference means something. */
  comparable: boolean;
}

/** The last two tasks side by side, with only as much said as both results allow. */
export function challengePair(
  state: ChallengeState | undefined,
  /** Only pairs finished within these days. */
  within: (day: string) => boolean = () => true,
): ChallengePair | null {
  const records = challengeRecords(state);
  const at = records.findIndex((record) => within(record.day));
  const now = records[at];
  const before = records[at + 1];
  if (at < 0 || !before) return null;
  const a = before.entry.first;
  const b = now.entry.first;
  const judged = a.verdict !== "unsure" && b.verdict !== "unsure";
  const sameRules = a.rules === b.rules;
  const comparable = !a.hint && !b.hint && judged && sameRules;
  const headline = !sameRules
    ? "两次的核对规则不同，只分别列出结果。"
    : a.hint && b.hint
      ? "两次都看了提示。下次试着自己写。"
      : a.hint
        ? "上次看了提示，这次独立提交。"
        : b.hint
          ? "这次看了提示，上次是独立提交。"
          : !judged
            ? "有一次的意思还没法确认，先不比较。"
            : a.verdict === "pass" && b.verdict === "pass"
              ? "两次都独立做到了。"
              : b.verdict === "pass"
                ? `上次${tryText(a)}，这次五项都说对了。`
                : a.verdict === "pass"
                  ? `上次独立做到了，这次${tryText(b)}，再练一下就好。`
                  : `上次${tryText(a)}，这次${tryText(b)}。`;
  return {
    before,
    now,
    days: Math.round(
      (Date.parse(`${now.day}T12:00:00`) -
        Date.parse(`${before.day}T12:00:00`)) /
        86_400_000,
    ),
    headline,
    comparable,
  };
}

const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
/** One line for the entry: what has been shown so far and when the next task opens. */
export function challengeNote(
  state: ChallengeState | undefined,
  today: string,
): string {
  const count = Object.values(state?.items ?? {}).filter(alone).length;
  const next = nextChallenge(state);
  const when = !next
    ? "新任务准备中"
    : next.opens && next.opens > today
      ? `下一题 ${monthDay(next.opens)}开放`
      : "有一题可以试";
  return count ? `独立做到 ${count} 个新情境 · ${when}` : when;
}

/** What a kept answer to a task is filed under. */
export const challengeKept = (item: ChallengeTask, answer: string) => ({
  title: `新情境 · ${CHALLENGE_GOAL}`,
  prompt: item.prompt,
  answer,
  sample: item.sample,
});
