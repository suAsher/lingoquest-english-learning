/**
 * Seven workplace tasks, from the first day to a client who wants an earlier date. Each has one
 * thing to listen to or read and one thing to say. Handing something in opens the next task;
 * what was done alone is counted apart. Learners' words are never stored here.
 */
import { localDate } from "../learning/activity-dates";
import type { Progress } from "../learning/types";
import { sentencesIn } from "./answer-key";
import { addAttempt, validTime, validTries, type Attempts } from "./attempts";
import { alone as invitedAlone, challengeRecords, tryText } from "./challenge";
import type { InviteVerdict } from "./invite-check";
import {
  checkNegotiation,
  NEGOTIATION,
  type PartCheck,
} from "./negotiate-check";

export const ROUTE_TITLE = "职场路线";
/** Raise this when the check of the last task changes what passes. */
export const ROUTE_RULES = 1;

export interface RouteInput {
  type: "episode" | "passage";
  id: string;
  title: string;
}
export interface RouteStep {
  id: string;
  title: string;
  goal: string;
  inputs: RouteInput[];
  /** "own" is compared by the learner, "invite" is the weekly task, "parts" is checked. */
  kind: "own" | "invite" | "parts";
  prompt: string;
  /** What to look for in one's own answer. */
  points: string[];
  hint: string;
  sample: string;
  /** Sentences the task asks for. */
  sentences?: number;
}
const episode = (id: string, title: string): RouteInput => ({
  type: "episode",
  id,
  title,
});
const passage = (id: string, title: string): RouteInput => ({
  type: "passage",
  id,
  title,
});

export const routeSteps: RouteStep[] = [
  {
    id: "first-day",
    title: "第一天",
    goal: "介绍自己，说清身份和来意",
    inputs: [episode("work-1", "第一天"), passage("new-coworker", "新同事")],
    kind: "own",
    prompt:
      "今天是你入职第一天，前台的 Emma 问你是谁。用两三句话介绍自己：叫什么、做什么工作、今天来做什么。",
    points: ["说了名字", "说了做什么工作", "说了今天来做什么"],
    hint: "可以用 I'm … 说名字，I'm the new … 说工作，It's my first day … 说来意。",
    sample:
      "Hi, I'm Wei. I'm the new designer on Mark's team. It's my first day, and I'm here to see Mark.",
    sentences: 2,
  },
  {
    id: "colleagues",
    title: "认识同事",
    goal: "听懂怎么开门，再主动带路",
    inputs: [episode("work-2", "领工牌和电脑")],
    kind: "own",
    prompt:
      "这次你是老同事。新来的 Ana 拿着工牌，不知道怎么开门。告诉她怎么做，再主动带她去座位。",
    points: ["说清怎么用工牌开门", "主动提出带路"],
    hint: "开门可以用 Touch your badge here to …，带路可以用 Let me show you …。",
    sample:
      "Touch your badge here to open the door. Let me show you your desk.",
    sentences: 2,
  },
  {
    id: "meeting",
    title: "团队会议",
    goal: "邀请一位同事参加会议",
    inputs: [episode("work-3", "第一次团队会议")],
    kind: "invite",
    prompt:
      "写一条消息，邀请同事参加电话会议。这一题的第一次结果会留下来，以后换人、换时间再做，就能对照。",
    points: [],
    hint: "",
    sample: "",
  },
  {
    id: "scope",
    title: "项目范围",
    goal: "先确认做哪些，再说何时答复",
    inputs: [episode("career-1", "项目启动会")],
    kind: "own",
    prompt:
      "客户希望三月上线，会上又提出加一个新功能。先确认这次到底做哪些，再说你什么时候给答复。",
    points: ["先确认工作范围", "说了什么时候答复"],
    hint: "确认范围可以用 Have we agreed on …? 或 Could we confirm …?，答复时间用 by + 星期。",
    sample:
      "Before we agree on March, could we confirm the scope? I'll get back to you about the new feature by Friday.",
    sentences: 2,
  },
  {
    id: "update",
    title: "汇报进展",
    goal: "三句话说清做完、在做和可能延误的事",
    inputs: [
      passage("project-update", "每周项目进展"),
      episode("work-7", "向经理汇报"),
    ],
    kind: "own",
    prompt:
      "经理只有一分钟。用三句话汇报：什么已经做完，什么正在做，什么可能会晚。",
    points: ["说了已经做完的事", "说了正在做的事", "说了可能延误的事"],
    hint: "做完用 We finished …，正在做用 We're working on …，可能延误用 … might be late。",
    sample:
      "We finished testing the login page. We're now working on the payment page. The report might be a day late.",
    sentences: 3,
  },
  {
    id: "options",
    title: "协商日期",
    goal: "给出两个方案，并说明前提",
    inputs: [episode("career-2", "和客户谈截止日期")],
    kind: "own",
    prompt:
      "客户想加一个功能，又不想推迟上线。给出两个方案让对方选，再说明你要提前开工，需要什么前提。",
    points: ["第一个方案", "第二个方案", "提前开工的前提"],
    hint: "两个方案可以用 We could … or we could …，前提用 provided (that) …。",
    sample:
      "We could launch the main app in March and add the new feature in May, or we could launch everything in April. We can start early, provided that you send us your requirements this month.",
    sentences: 2,
  },
  {
    id: "final",
    title: "综合挑战",
    goal: "客户要求提前一周，自己把三件事说清楚",
    inputs: [],
    kind: "parts",
    prompt: NEGOTIATION.prompt,
    points: NEGOTIATION.parts.map((part) => part.label),
    hint: "原因可以用 … won't be finished until …，日期用 We could launch on …，询问用 Would that work for you?",
    sample: NEGOTIATION.parts.map((part) => part.sample).join(" "),
  },
];
export const routeParts = NEGOTIATION.parts;
const FINAL = routeSteps[routeSteps.length - 1];

export interface RouteTry {
  at: string;
  hint?: true;
  /** One result for each part of the last task. */
  parts?: InviteVerdict[];
  /** The learner's own comparison of this very answer. */
  self?: boolean;
  rules: number;
}
export interface RouteEntry extends Attempts<RouteTry> {
  hint?: true;
  /** Passed over for now. Handing something in later clears it. */
  skipped?: true;
  /** The learner's own comparison. It never counts as done alone. */
  self?: boolean;
}
export interface RouteState {
  /** The task opened last, so that coming back finds it again. */
  at?: string;
  items: Record<string, RouteEntry>;
}
export type RouteEvent = { id: string } & (
  | { type: "open" | "hint" | "skip" }
  | { type: "self"; ok: boolean }
  | { type: "answer"; parts?: InviteVerdict[] }
);

const VERDICTS: InviteVerdict[] = ["pass", "conflict", "incomplete", "unsure"];
const known = (id: unknown): id is string =>
  routeSteps.some((step) => step.id === id);

function fail(): never {
  throw new Error("职场路线记录格式无效，请保留备份后重试。");
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  return value as Record<string, unknown>;
}
function parseTry(value: unknown): RouteTry {
  const raw = object(value);
  const parts = raw.parts as InviteVerdict[] | undefined;
  if (
    !validTime(raw.at) ||
    !Number.isSafeInteger(raw.rules) ||
    (raw.self !== undefined && typeof raw.self !== "boolean") ||
    (parts !== undefined &&
      (!Array.isArray(parts) ||
        parts.length > 10 ||
        !parts.every((part) => VERDICTS.includes(part))))
  )
    fail();
  return {
    at: raw.at as string,
    ...(raw.hint === true ? { hint: true as const } : {}),
    ...(parts ? { parts: [...parts] } : {}),
    ...(raw.self === undefined ? {} : { self: raw.self as boolean }),
    rules: raw.rules as number,
  };
}
export function parseRouteState(value: unknown): RouteState {
  const raw = object(value);
  const entries = Object.entries(object(raw.items));
  if (
    entries.length > 200 ||
    (raw.at !== undefined && typeof raw.at !== "string")
  )
    fail();
  return {
    ...(known(raw.at) ? { at: raw.at } : {}),
    items: Object.fromEntries(
      entries
        .filter(([id]) => known(id))
        .map(([id, value]) => {
          const entry = object(value);
          if (
            !validTries(entry.tries) ||
            (entry.last !== undefined && entry.first === undefined) ||
            (entry.self !== undefined && typeof entry.self !== "boolean")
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
              ...(entry.tries ? { tries: entry.tries as number } : {}),
              ...(entry.hint === true ? { hint: true as const } : {}),
              ...(entry.skipped === true ? { skipped: true as const } : {}),
              ...(entry.self === undefined
                ? {}
                : { self: entry.self as boolean }),
            },
          ];
        }),
    ),
  };
}

export function applyRoute(
  state: RouteState | undefined,
  event: RouteEvent,
  now = new Date().toISOString(),
): RouteState {
  const base = state ?? { items: {} };
  if (!known(event.id)) return base;
  const entry: RouteEntry = base.items[event.id] ?? {};
  const save = (next: RouteEntry): RouteState =>
    next === entry
      ? base
      : { ...base, items: { ...base.items, [event.id]: next } };
  switch (event.type) {
    case "open":
      return base.at === event.id ? base : { ...base, at: event.id };
    case "hint":
      return entry.hint || entry.first ? base : save({ ...entry, hint: true });
    case "skip":
      return entry.first || entry.skipped
        ? base
        : save({ ...entry, skipped: true });
    case "self":
      if (!entry.first || (entry.last ?? entry.first).self === event.ok)
        return base;
      return save({
        ...entry,
        self: event.ok,
        ...(entry.last
          ? { last: { ...entry.last, self: event.ok } }
          : { first: { ...entry.first, self: event.ok } }),
      });
    case "answer": {
      // Up to 0.51 the comparison was kept beside the task only. It belongs to the answer it was
      // made about, and stays with it when another one follows.
      const { first, self } = entry;
      const held: RouteEntry =
        self !== undefined && first && !entry.last && first.self === undefined
          ? { ...entry, first: { ...first, self } }
          : entry;
      const next = addAttempt<RouteTry, RouteEntry>(held, {
        at: now,
        ...(entry.hint ? { hint: true as const } : {}),
        ...(event.parts ? { parts: event.parts } : {}),
        rules: ROUTE_RULES,
      });
      if (next === held) return base;
      const { skipped: _skipped, self: before, ...rest } = next;
      // With two answers and one comparison from then, nobody can tell which it was about.
      return save(
        before === undefined || rest.first?.self !== undefined
          ? rest
          : { ...rest, self: before },
      );
    }
  }
}

/** Judges the last task part by part and gives the event to save. */
export function answerFinal(texts: string[]): {
  checks: PartCheck[];
  event: RouteEvent;
} {
  const checks = routeParts.map((part, i) =>
    checkNegotiation(part.id, texts[i] ?? ""),
  );
  return {
    checks,
    event: {
      type: "answer",
      id: FINAL.id,
      parts: checks.map((check) => check.verdict),
    },
  };
}

/** How many sentences are still missing from what the task asks for. */
export function sentencesShort(step: RouteStep, text: string): number {
  const written = sentencesIn(text).filter(
    (part) => (part.match(/[A-Za-z']+/g) ?? []).length > 1,
  ).length;
  return Math.max(0, (step.sentences ?? 1) - written);
}

export type RouteStatus = "done" | "skipped" | "todo";
export interface RouteView {
  step: RouteStep;
  status: RouteStatus;
  /** Finished without a hint, whoever judged it. */
  noHint: boolean;
  text: string;
}
/** The learner's own comparison of one answer. */
const ownText = (self: boolean | undefined) =>
  self === undefined
    ? "已提交"
    : self
      ? "自己对照：说到了"
      : "自己对照：还要改";
const passedParts = (attempt: RouteTry) =>
  (attempt.parts ?? []).filter((part) => part === "pass").length;
/** Every part right on the first try and without the hint. */
export const finalAlone = (entry: RouteEntry | undefined) =>
  Boolean(
    entry?.first &&
    !entry.first.hint &&
    passedParts(entry.first) === routeParts.length,
  );

function view(step: RouteStep, progress: Progress): RouteView {
  const entry = progress.route?.items[step.id];
  if (step.kind === "invite") {
    const tries = Object.values(progress.challenge?.items ?? {}).filter(
      (item) => item.first,
    );
    if (tries.length) {
      const alone = tries.some(invitedAlone);
      return {
        step,
        status: "done",
        noHint: tries.some((item) => !item.first!.hint),
        text: alone ? "已独立做到" : "已提交",
      };
    }
  }
  const first = entry?.first;
  if (!first)
    return entry?.skipped
      ? { step, status: "skipped", noHint: false, text: "先跳过了，还没做" }
      : {
          step,
          status: "todo",
          noHint: false,
          text: entry?.hint ? "看过提示，还没提交" : "还没做",
        };
  const parts = [first.hint ? "看了提示" : "没看提示"];
  if (first.parts) {
    const right = `${passedParts(first)}/${routeParts.length} 项`;
    parts.push(
      first.hint ? `说对 ${right}` : `第一次独立通过 ${right}`,
      ...(entry.last &&
      passedParts(entry.last) === routeParts.length &&
      passedParts(first) < routeParts.length
        ? ["已订正"]
        : []),
    );
  } else
    parts.push(
      entry.last
        ? `第一次${ownText(first.self)}，最近一次${ownText(entry.last.self)}`
        : ownText(first.self ?? entry.self),
    );
  return { step, status: "done", noHint: !first.hint, text: parts.join("，") };
}

export interface RouteReport {
  started: boolean;
  steps: RouteView[];
  done: number;
  /** Where to go on: the open task, then the next one, then what was skipped. */
  current: RouteView | null;
  /** All seven handed in. */
  finished: boolean;
  /** Finished tasks that used a hint. */
  hinted: number;
  finalAlone: boolean;
}
export function routeReport(progress: Progress): RouteReport {
  const steps = routeSteps.map((step) => view(step, progress));
  const done = steps.filter((item) => item.status === "done").length;
  const at = steps.find(({ step }) => step.id === progress.route?.at);
  return {
    started: Boolean(progress.route),
    steps,
    done,
    current:
      (at?.status === "todo" ? at : undefined) ??
      steps.find((item) => item.status === "todo") ??
      steps.find((item) => item.status === "skipped") ??
      null,
    finished: done === steps.length,
    hinted: steps.filter((item) => item.status === "done" && !item.noHint)
      .length,
    finalAlone: finalAlone(progress.route?.items[FINAL.id]),
  };
}
export interface RouteResult {
  id: string;
  title: string;
  prompt: string;
  /** An invitation of the weekly task, which has a page of its own. */
  invite?: true;
  /** The first result and, once there is one, the latest. */
  first: { day: string; text: string };
  last: { day: string; text: string } | null;
  tries: number;
}
const monthDay = (at: string) => {
  const day = localDate(new Date(at));
  return `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
};
/** One answer in words. `own` is a comparison from before it was kept with its answer. */
export function routeTryText(attempt: RouteTry, own?: boolean): string {
  const self = attempt.self ?? own;
  const open = routeParts.filter((_, i) => attempt.parts?.[i] !== "pass");
  const text = !attempt.parts
    ? self === undefined
      ? "已提交，没有自己对照"
      : self
        ? "自己对照：说到了"
        : "自己对照：还要改"
    : open.length
      ? `说清 ${passedParts(attempt)}/${routeParts.length} 项，没说清：${open.map(({ label }) => label).join("、")}`
      : `${routeParts.length} 项都说清了`;
  return (attempt.hint ? "看了提示，" : "") + text;
}
/** Every task and invitation handed in so far with its results, the latest on top. */
export function routeResults(progress: Progress): RouteResult[] {
  const invitations = challengeRecords(progress.challenge).map(
    ({ task, entry: { first, last, tries } }) => ({
      at: (last ?? first).at,
      id: task.id,
      title: `团队会议 · 邀请 ${task.to}`,
      prompt: task.prompt,
      invite: true as const,
      first: { day: monthDay(first.at), text: tryText(first) },
      last: last ? { day: monthDay(last.at), text: tryText(last) } : null,
      tries: tries ?? 1,
    }),
  );
  const tasks = routeSteps.flatMap(({ id, title, prompt, kind }) => {
    const entry = progress.route?.items[id];
    if (kind === "invite" || !entry?.first) return [];
    const { first, last, tries, self } = entry;
    return [
      {
        at: (last ?? first).at,
        id,
        title,
        prompt,
        first: {
          day: monthDay(first.at),
          text: routeTryText(first, last ? undefined : self),
        },
        last: last
          ? { day: monthDay(last.at), text: routeTryText(last) }
          : null,
        tries: tries ?? 1,
      },
    ];
  });
  return [...invitations, ...tasks]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ at: _at, ...row }) => row);
}

/** The task after this one that is still open. */
export function nextRouteStep(
  progress: Progress,
  id: string,
): RouteView | null {
  const { steps } = routeReport(progress);
  const from = steps.findIndex((item) => item.step.id === id) + 1;
  const open = (item: RouteView) =>
    item.status === "todo" && item.step.id !== id;
  return steps.slice(from).find(open) ?? steps.find(open) ?? null;
}

export function routeNote(progress: Progress): string {
  const { started, done, finished, current } = routeReport(progress);
  return finished
    ? "七站都走完了"
    : started && current
      ? `已完成 ${done}/${routeSteps.length} · 接着做「${current.step.title}」`
      : "一共七站，从入职第一天到和客户协商";
}

/** What a kept answer is filed under. */
export function routeKept(
  step: RouteStep,
  answer: string,
  /** The record with this answer in it, to say which attempt it was. */
  entry?: RouteEntry,
) {
  const attempt = entry?.last ?? entry?.first;
  return {
    title: `${ROUTE_TITLE} · ${step.title}`,
    prompt: step.prompt,
    answer,
    sample: step.sample,
    ...(attempt
      ? {
          mark: `第 ${entry!.tries ?? 1} 次提交${attempt.parts ? `，${routeTryText(attempt)}` : attempt.hint ? "，看了提示" : ""}`,
        }
      : {}),
  };
}
