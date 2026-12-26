/**
 * Once a month after the first weekly task: one new episode, one new text and one new situation
 * at the level of the first records. Each keeps its own result. There is no overall score.
 */
import { firstTryAlone, type Evidence } from "../learning/evidence";
import type { Progress } from "../learning/types";
import {
  episodeId,
  isEpisodeId,
  listenCatalog,
  parseEpisodeId,
} from "../listen/catalog";
import { findPassage, readerPassages } from "../reader/content";
import { addDays } from "../vocab/engine";
import { challengeRecords, challengeTasks, nextChallenge } from "./challenge";

const LENGTH = 30;
export interface MonthEntry {
  /** Day it was opened. */
  day: string;
  listen?: string;
  read?: string;
  speak?: string;
}
export interface MonthState {
  /** By month since the first weekly task: "1", "2", … */
  items: Record<string, MonthEntry>;
  /** The last month the learner passed on. */
  skipped?: number;
}
export type MonthEvent =
  | ({ type: "open"; month: number } & MonthEntry)
  | { type: "skip"; month: number };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const known = {
  listen: isEpisodeId,
  read: (id: string) => Boolean(findPassage(id)),
  speak: (id: string) => challengeTasks.some((task) => task.id === id),
};
const PARTS = ["listen", "read", "speak"] as const;
export type MonthPart = (typeof PARTS)[number];

function fail(): never {
  throw new Error("月度挑战记录格式无效，请保留备份后重试。");
}
const month = (value: unknown): value is number =>
  Number.isSafeInteger(value) &&
  (value as number) > 0 &&
  (value as number) < 600;
function parseEntry(value: unknown): MonthEntry {
  const raw = value as MonthEntry | null;
  if (
    !raw ||
    typeof raw !== "object" ||
    typeof raw.day !== "string" ||
    !DAY.test(raw.day)
  )
    fail();
  const entry: MonthEntry = { day: raw.day };
  for (const part of PARTS) {
    const id = raw[part];
    if (id === undefined) continue;
    if (typeof id !== "string") fail();
    // Retired material is left out. What was answered is still in its own record.
    if (known[part](id)) entry[part] = id;
  }
  return entry;
}
export function parseMonthState(value: unknown): MonthState {
  const raw = value as MonthState | null;
  if (
    !raw ||
    typeof raw !== "object" ||
    !raw.items ||
    typeof raw.items !== "object" ||
    Object.keys(raw.items).length > 600 ||
    (raw.skipped !== undefined && !month(raw.skipped))
  )
    fail();
  return {
    items: Object.fromEntries(
      Object.entries(raw.items).map(([key, entry]) => {
        if (!month(Number(key))) fail();
        return [String(Number(key)), parseEntry(entry)];
      }),
    ),
    ...(raw.skipped === undefined ? {} : { skipped: raw.skipped }),
  };
}
export function applyMonth(
  state: MonthState | undefined,
  event: MonthEvent,
): MonthState {
  const base = state ?? { items: {} };
  if (!month(event.month)) return base;
  if (event.type === "skip")
    return (base.skipped ?? 0) >= event.month
      ? base
      : { ...base, skipped: event.month };
  // Another device may have opened it first. The set must not change under way.
  if (base.items[event.month]) return base;
  const { type: _type, month: key, ...entry } = event;
  return { ...base, items: { ...base.items, [key]: parseEntry(entry) } };
}

/** The first weekly task starts the count. */
function startDay(progress: Progress): string | null {
  const records = challengeRecords(progress.challenge);
  return records.length ? records[records.length - 1].day : null;
}
/** Which month today belongs to, and when the next one opens. Month 0 is still the first one. */
export function monthNow(
  progress: Progress,
  today: string,
): { month: number; opens: string } | null {
  const start = startDay(progress);
  if (!start) return null;
  const days = Math.round(
    (Date.parse(`${today}T12:00:00`) - Date.parse(`${start}T12:00:00`)) /
      86_400_000,
  );
  const now = Math.max(0, Math.floor(days / LENGTH));
  return { month: now, opens: addDays(start, (now + 1) * LENGTH) };
}

const slots = (progress: Progress, id: string, letter: string): Evidence[] =>
  Object.entries(progress.evidence?.items[id] ?? {})
    .filter(([slot, entry]) => slot.startsWith(letter) && entry.first)
    .map(([, entry]) => entry);
/** Two questions each: answered at all, right alone, and whether help was used. */
function firstResult(progress: Progress, id: string, letter: "b" | "q") {
  const list = slots(progress, id, letter);
  return list.length < 2
    ? null
    : {
        total: list.length,
        right: list.filter(firstTryAlone).length,
        helped: list.some(({ first }) => first?.aids?.length || first?.again),
        at: list.map(({ first }) => first!.at).sort()[0],
      };
}
type Result = NonNullable<ReturnType<typeof firstResult>>;
const levelOf = (id: string) => {
  const { storyId, n } = parseEpisodeId(id);
  return listenCatalog
    .find((story) => story.id === storyId)
    ?.episodes.find((item) => item.n === n)?.level;
};
const allEpisodes = listenCatalog.flatMap((story) =>
  story.episodes.map(({ n }) => episodeId(story.id, n)),
);
/** The earliest result of a kind that was done without help, as the one to compare with. */
function baseline(
  progress: Progress,
  ids: string[],
  letter: "b" | "q",
): { id: string; result: Result } | null {
  return (
    ids
      .flatMap((id) => {
        const result = firstResult(progress, id, letter);
        return result && !result.helped ? [{ id, result }] : [];
      })
      .sort((a, b) => a.result.at.localeCompare(b.result.at))[0] ?? null
  );
}

/** New material at the level of the first records. Opened material stays as it is. */
export function pickMonth(progress: Progress, today: string): MonthEntry {
  const heard = baseline(progress, allEpisodes, "b");
  const read = baseline(
    progress,
    readerPassages.map(({ id }) => id),
    "q",
  );
  const level = heard ? levelOf(heard.id) : undefined;
  const stage = read ? findPassage(read.id)?.stage : undefined;
  const freshEpisodes = allEpisodes.filter(
    (id) =>
      !progress.listen?.episodes[id]?.blind && !slots(progress, id, "b").length,
  );
  const freshTexts = readerPassages.filter(
    ({ id }) =>
      !progress.reader?.passages[id] && !slots(progress, id, "q").length,
  );
  const listen =
    freshEpisodes.find((id) => levelOf(id) === level) ?? freshEpisodes[0];
  const text = freshTexts.find((item) => item.stage === stage) ?? freshTexts[0];
  const next = nextChallenge(progress.challenge);
  return {
    day: today,
    ...(listen ? { listen } : {}),
    ...(text ? { read: text.id } : {}),
    ...(next && (!next.opens || next.opens <= today)
      ? { speak: next.task.id }
      : {}),
  };
}

export interface MonthPartView {
  part: MonthPart;
  id: string;
  label: string;
  title: string;
  done: boolean;
  text: string;
  /** Said only when both results were reached without help at the same level. */
  change?: string;
}
const names = { listen: "听力", read: "阅读", speak: "表达" };

function partView(
  progress: Progress,
  part: MonthPart,
  id: string,
): MonthPartView {
  const base = { part, id, label: names[part] };
  if (part === "speak") {
    const record = challengeRecords(progress.challenge).find(
      ({ task }) => task.id === id,
    );
    const task = challengeTasks.find((item) => item.id === id)!;
    return {
      ...base,
      title: `邀请 ${task.to} 参加会议`,
      done: Boolean(record),
      text: record?.text ?? "待做",
    };
  }
  const letter = part === "listen" ? "b" : "q";
  const result = firstResult(progress, id, letter);
  const { storyId, n } =
    part === "listen" ? parseEpisodeId(id) : { storyId: "", n: 0 };
  const title =
    part === "listen"
      ? listenCatalog
          .find((story) => story.id === storyId)!
          .episodes.find((item) => item.n === n)!.titleZh
      : findPassage(id)!.titleZh;
  if (!result)
    return { ...base, title: `《${title}》`, done: false, text: "待做" };
  const plays = progress.listen?.episodes[id]?.blind?.plays;
  const same =
    part === "listen"
      ? allEpisodes.filter((other) => levelOf(other) === levelOf(id))
      : readerPassages
          .filter((other) => other.stage === findPassage(id)!.stage)
          .map((other) => other.id);
  const before = result.helped
    ? null
    : baseline(
        progress,
        same.filter((other) => other !== id),
        letter,
      );
  return {
    ...base,
    title: `《${title}》`,
    done: true,
    text: [
      result.helped
        ? "用了帮助"
        : `第一次独立答对 ${result.right}/${result.total}`,
      part === "listen" && plays ? `听了 ${plays} 遍后作答` : "",
    ]
      .filter(Boolean)
      .join("，"),
    ...(before && before.result.at < result.at
      ? {
          change: `第一份同难度记录是 ${before.result.right}/${before.result.total}，这次 ${result.right}/${result.total}。`,
        }
      : {}),
  };
}

export interface MonthReport {
  month: number;
  opens: string;
  /** A new set can be opened, or the open one goes on. */
  open: boolean;
  started: boolean;
  skipped: boolean;
  parts: MonthPartView[];
  /** "阅读已记录，听力、表达待做" */
  status: string;
  finished: boolean;
}
export function monthReport(
  progress: Progress,
  today: string,
): MonthReport | null {
  const now = monthNow(progress, today);
  if (!now) return null;
  const items = progress.month?.items ?? {};
  const entry = items[now.month];
  const parts = entry
    ? PARTS.flatMap((part) =>
        entry[part] ? [partView(progress, part, entry[part]!)] : [],
      )
    : [];
  const list = (done: boolean) =>
    parts
      .filter((part) => part.done === done)
      .map((part) => part.label)
      .join("、");
  return {
    ...now,
    open: now.month > 0,
    started: Boolean(entry),
    skipped: (progress.month?.skipped ?? 0) >= now.month && now.month > 0,
    parts,
    status: [
      list(true) && `${list(true)}已记录`,
      list(false) && `${list(false)}待做`,
    ]
      .filter(Boolean)
      .join("，"),
    finished: parts.length > 0 && parts.every((part) => part.done),
  };
}

const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
export function monthNote(progress: Progress, today: string): string {
  const report = monthReport(progress, today);
  if (!report) return "做完第一道「换个情境试试」，满 30 天后开放";
  if (!report.open) return `${monthDay(report.opens)}开放`;
  if (report.finished) return `这个月已完成，下一次 ${monthDay(report.opens)}`;
  return report.started ? report.status : "这个月的可以开始了";
}
/** Whether Today should mention it. */
export function offerMonth(progress: Progress, today: string): boolean {
  const report = monthReport(progress, today);
  return Boolean(report?.open && !report.skipped && !report.finished);
}
