import {
  addActivityDay,
  parseActivityDays,
  parseDay,
} from "../learning/activity-dates";
import { lineAudioUrl } from "../listen/catalog";
import { findPassage } from "../reader/content";
import { addDays } from "../vocab/engine";
import type { Deadline, Route } from "./directions";

export interface Scene {
  id: string;
  title: string;
  line: number;
  phrase: string;
  word: string;
  rank: number;
  meaning: string;
  question: string;
  options: string[];
  answer: number;
  cue: string;
  model: string;
  hint: string;
  swap: string;
  reply: string;
  tip: string;
  reader: string;
  /** A sample to imitate. Its dates and promises are not the learner's. */
  text: string;
  /** Directions with one right order, for the answer and for the swapped role. */
  route?: Route;
  swapRoute?: Route;
  /** A promise in the swapped role that must keep its deadline. */
  swapPromise?: Deadline;
}

// References are checked against the published media and vocabulary in starter.test.ts.
export const scenes: Scene[] = [
  {
    id: "work",
    title: "第一天见同事",
    line: 3,
    phrase: "Yes. I'm a little nervous.",
    word: "nervous",
    rank: 2078,
    meaning: "紧张的",
    question: "Lin 第一天上班，感觉怎么样？",
    options: ["有点紧张", "非常兴奋", "很生气"],
    answer: 0,
    cue: "同事问你第一天感觉如何。说说自己的心情，再打个招呼。",
    model: "I'm a little nervous, but I'm happy to be here.",
    hint: "a little 可以把语气放轻。也可以用 excited 说自己很兴奋。",
    swap: "今天你是老同事。新人说有点紧张，安慰对方，再主动带路。",
    reply: "Don't worry. Let me show you the office.",
    tip: "Let me show you … 表示主动带对方去某处。可以把 office 换成 meeting room。",
    reader: "new-coworker",
    text: "Hi, I'm Lin. It's my first day here. I'm a little nervous, but I'm happy to be here. Thanks for showing me around.",
  },
  {
    id: "trip",
    title: "机场问路",
    line: 8,
    phrase: "Gate five. Go straight, then turn left.",
    word: "straight",
    rank: 1072,
    meaning: "径直向前",
    question: "去 5 号登机口应怎么走？",
    route: { steps: ["straight", "left"], gate: 5 },
    swapRoute: { steps: ["straight", "right"], gate: 7 },
    options: ["先左转再直走", "直走再左转", "一直向右走"],
    answer: 1,
    cue: "你赶着登机，重复一遍走法，向工作人员确认。",
    model: "Straight, then left. Is that right?",
    hint: "先说路线，再用 Is that right? 确认自己没听错。",
    swap: "现在你来指路。旅客要去 7 号登机口，告诉他直走再右转。",
    reply: "Gate seven. Go straight, then turn right.",
    tip: "用 then 把两个动作连起来。注意这次是 right。",
    reader: "asking-the-way",
    text: "Excuse me. Where is gate five? Straight, then left. Is that right? Thanks for your help.",
  },
  {
    id: "career",
    title: "项目会上确认范围",
    line: 3,
    phrase: "March? That sounds pretty tight. Have we agreed on the scope yet?",
    word: "scope",
    rank: 2559,
    meaning: "工作范围",
    question: "同事担心进度，想先弄清什么？",
    swapPromise: { verb: "confirm", by: "friday" },
    options: ["谁订酒店", "谁负责付款", "项目范围是否已确定"],
    answer: 2,
    cue: "客户希望三月上线。你担心工期，想先确认工作范围。",
    model: "March sounds tight. Have we agreed on the scope yet?",
    hint: "tight 可以形容工期很紧。用 Have we … yet? 询问事情是否已经确定。",
    swap: "这次你是负责人。范围还没定，表示你会在周五前确认。",
    reply: "Not yet. I'll confirm the scope by Friday.",
    tip: "Not yet 直接回应了对方的问题。by Friday 给出了明确的期限。",
    reader: "project-update",
    text: "Thanks for joining. March sounds tight. I'll confirm the scope with the client by Friday. Then we can agree on a launch date.",
  },
];

export type StarterEntry = {
  choice: number;
  finished?: string;
  recalled?: string;
};
export type StarterState = {
  entries: Record<string, StarterEntry>;
  days: string[];
};
export type StarterEvent = { id: string; day: string } & (
  | { type: "choose"; choice: number }
  | { type: "finish" | "recall" }
);
function bad(): never {
  throw new Error("情景练习记录无效，请保留备份后重试。");
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) bad();
  return value as Record<string, unknown>;
}
export function parseStarterState(value: unknown): StarterState {
  const raw = object(value);
  const entries: StarterState["entries"] = {};
  for (const [id, entry] of Object.entries(object(raw.entries))) {
    const scene = scenes.find((s) => s.id === id);
    if (!scene) continue;
    const { choice, finished, recalled } = object(entry);
    if (
      typeof choice !== "number" ||
      !Number.isInteger(choice) ||
      !scene.options[choice]
    )
      bad();
    const item: StarterEntry = { choice };
    if (finished !== undefined) item.finished = parseDay(finished);
    if (recalled !== undefined) {
      if (!item.finished || parseDay(recalled) <= item.finished) bad();
      item.recalled = parseDay(recalled);
    }
    entries[id] = item;
  }
  return { entries, days: parseActivityDays(raw.days) };
}

/** A practice day without a scene of its own, such as a finished dialogue. */
export const addPracticeDay = (
  state: StarterState | undefined,
  day: string,
): StarterState => ({
  entries: state?.entries ?? {},
  days: addActivityDay(state?.days ?? [], day),
});

export function applyStarterEvent(
  state: StarterState | undefined,
  event: StarterEvent,
): StarterState {
  const base = state ?? { entries: {}, days: [] };
  const scene = scenes.find((s) => s.id === event.id);
  if (!scene) return base;
  const prev = base.entries[event.id];
  let entry: StarterEntry;
  if (event.type === "choose") {
    if (prev || !scene.options[event.choice]) return base;
    entry = { choice: event.choice };
  } else if (event.type === "finish") {
    if (!prev || prev.finished) return base;
    entry = { ...prev, finished: event.day };
  } else {
    if (!prev?.finished || prev.recalled || event.day <= prev.finished)
      return base;
    entry = { ...prev, recalled: event.day };
  }
  const entries = { ...base.entries };
  // The order tells which scene was practised last, where the day alone cannot.
  if (event.type !== "choose") delete entries[event.id];
  return {
    entries: { ...entries, [event.id]: entry },
    days:
      event.type === "choose"
        ? base.days
        : addActivityDay(base.days, event.day),
  };
}

export function starterLesson(
  state: StarterState | undefined,
  day: string,
  id?: string,
) {
  const entries = state?.entries ?? {};
  const ready = (key: string) =>
    Boolean(
      entries[key]?.finished &&
      entries[key].finished! < day &&
      !entries[key].recalled,
    );
  const doneOn = (key: string) =>
    entries[key]?.recalled ?? entries[key]?.finished ?? "";
  // With nothing left to do, looking back begins with the latest one.
  const latest = Object.keys(entries)
    .flatMap((key) => scenes.find((scene) => scene.id === key) ?? [])
    .reduce(
      (best, scene) => (doneOn(scene.id) >= doneOn(best.id) ? scene : best),
      scenes[0],
    );
  const scene =
    scenes.find((s) => s.id === id) ??
    scenes.find((s) => ready(s.id)) ??
    scenes.find((s) => entries[s.id] && !entries[s.id].finished) ??
    scenes.find((s) => !entries[s.id]) ??
    latest;
  const entry = entries[scene.id];
  const phase = !entry
    ? "listen"
    : !entry.finished
      ? "answer"
      : ready(scene.id)
        ? "recall"
        : "summary";
  return {
    ...scene,
    phase,
    choice: entry?.choice ?? -1,
    readerTitle: findPassage(scene.reader)!.titleZh,
    due: entry?.finished && !entry.recalled ? addDays(entry.finished, 1) : "",
    audio: lineAudioUrl(scene.id, 1, scene.line),
    episode: scene.id + "-1",
    label:
      phase === "recall"
        ? "换个角色再说一次"
        : phase === "listen"
          ? "先试一句 · 2 分钟"
          : phase === "answer"
            ? "继续练这一句"
            : "回看情景练习",
  };
}
