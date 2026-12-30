/**
 * The facts a dialogue has already settled: which room, how many nights, which day. A typed
 * reply that states one of them differently is wrong however well it is put. Only what is said
 * is compared; nothing has to be repeated.
 */
import { conversationVariants } from "../conversation/content/shared";
import {
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import type { ScenarioId, Slots } from "../conversation/content-types";
import { plainWords } from "./talk-order";

export interface TalkContext {
  scene: ScenarioId;
  /** What is settled, with the answer being given now already in it. */
  slots: Slots;
  /** What the other person has just said. */
  partner: string;
}

const LABELS: Record<string, string> = {
  room: "房号",
  nights: "晚数",
  time: "时间",
  day: "日期",
  place: "地点",
  people: "人数",
  seating: "座位",
  size: "大小",
  color: "颜色",
  drink: "饮料",
  meal: "菜",
  destination: "目的地",
  mode: "交通方式",
};

const known = new Map<ScenarioId, Map<string, Set<string>>>();
/** Every value each fact can have in a scene, from walking through all its dialogues. */
function valuesOf(scene: ScenarioId) {
  const found = known.get(scene) ?? new Map<string, Set<string>>();
  if (known.has(scene)) return found;
  known.set(scene, found);
  for (const variant of conversationVariants) {
    const start = createConversationContext(scene, variant);
    const open: [string, Slots][] = [[start.nodeId, start.slots]];
    const seen = new Set<string>();
    for (const [node, slots] of open) {
      const key = node + JSON.stringify(slots);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const { updates, next } of getConversationTurn(
        scene,
        variant,
        node,
        slots,
      )?.choices ?? []) {
        for (const [name, value] of Object.entries(updates))
          if (LABELS[name])
            found.set(name, (found.get(name) ?? new Set()).add(value));
        if (next) open.push([next, { ...slots, ...updates }]);
      }
    }
  }
  return found;
}

const NUMBERS =
  "zero one two three four five six seven eight nine ten eleven twelve".split(
    " ",
  );
const figure = (word: string) =>
  word === "a" || word === "an"
    ? "1"
    : NUMBERS.includes(word)
      ? String(NUMBERS.indexOf(word))
      : word;
const count = (text: string, unit: string) =>
  [...text.matchAll(new RegExp(`\\b(\\w+) (?:more )?${unit}\\b`, "g"))]
    .map(([, word]) => figure(word))
    .filter((word) => /^\d+$/.test(word));
/** "room three oh six" is room 306. */
const inFigures = (text: string) =>
  text.replace(/\broom((?: (?:oh|o|[a-z]+)){3})/g, (whole, said: string) => {
    const digits = said
      .trim()
      .split(" ")
      .map((word) => (/^oh?$/.test(word) ? "0" : figure(word)));
    return digits.every((digit) => /^\d$/.test(digit))
      ? `room ${digits.join("")}`
      : whole;
  });
/** "Breakfast starts at eight a.m." and "check-out is at eleven" */
const hour = (text: string, what: string) =>
  new RegExp(`\\b${what}\\b(?: \\w+){0,3}? at (\\w+)`).exec(text)?.[1];

export interface Details {
  /** What is stated differently, ready to show. */
  off: string[];
  /** Names of the facts that were stated and are right. */
  right: string[];
}
export function checkDetails(
  { scene, slots, partner }: TalkContext,
  /** Wordings that may name another value on purpose: "two nights, not one". */
  accepted: readonly string[],
  answer: string,
): Details {
  const text = plainWords(answer);
  const off: string[] = [];
  const right: string[] = [];
  const says = (value: string, where = text) =>
    ` ${where} `.includes(` ${plainWords(value)} `);
  const differs = (name: string, wanted: string, written: string) =>
    off.push(
      `${LABELS[name] ?? name}不对：是 ${wanted}，你写的是 ${written}。`,
    );
  for (const [name, values] of valuesOf(scene)) {
    const wanted = slots[name];
    if (!wanted) continue;
    if (name === "room" || name === "nights") {
      const written =
        name === "room"
          ? [...inFigures(text).matchAll(/\b\d{3,4}\b/g)].map(([room]) => room)
          : count(text, "nights?");
      const real =
        name === "room" ? wanted : figure(plainWords(wanted).split(" ")[0]);
      const other = written.find((value) => value !== real);
      if (written.includes(real)) right.push(LABELS[name]);
      else if (other)
        differs(
          name,
          name === "room" ? real : `${real} 晚`,
          name === "room" ? other : `${other} 晚`,
        );
      continue;
    }
    if (says(wanted)) {
      right.push(LABELS[name]);
      continue;
    }
    const other = [...values].find(
      (value) =>
        value !== wanted &&
        !plainWords(wanted).includes(plainWords(value)) &&
        says(value) &&
        !accepted.some((line) => says(value, plainWords(line))),
    );
    if (other) differs(name, wanted, other);
  }
  const heard = plainWords(partner);
  for (const [what, label] of [
    ["breakfast", "早餐时间"],
    ["check ?out", "退房时间"],
  ]) {
    const wanted = hour(heard, what);
    const written = hour(text, what);
    if (!wanted || !written) continue;
    if (figure(wanted) === figure(written)) right.push(label);
    else differs(label, wanted, written);
  }
  return { off, right };
}
