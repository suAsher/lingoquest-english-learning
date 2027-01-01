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
import { sentencesIn } from "./answer-key";
import { clocksIn, clockZh, plainTimes, type Clock } from "./clock";
import { checkDiet, foodInPlace } from "./diet";
import { claimOf, stanceOf, unclear } from "./stance";
import { plainWords } from "./talk-order";

export interface TalkContext {
  scene: ScenarioId;
  /** What is settled, with the answer being given now already in it. */
  slots: Slots;
  /** What this very answer settles. The rest was agreed before and need not be said again. */
  updates?: Slots;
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
  item: "物品",
};
/** What the other person may name as a number, and the learner say back. */
const UNITS: [string, string][] = [
  ["minutes?", "分钟"],
  ["hours?", "小时"],
  ["dollars?", "美元"],
  ["days?", "天"],
  ["people", "人"],
];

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
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const figure = (word: string) =>
  word === "a" || word === "an"
    ? "1"
    : NUMBERS.includes(word)
      ? String(NUMBERS.indexOf(word))
      : TENS.includes(word)
        ? String(TENS.indexOf(word) * 10 + 20)
        : word;
const count = (text: string, unit: string) =>
  [...text.matchAll(new RegExp(`\\b(\\w+) (?:more )?${unit}\\b`, "g"))]
    .map(([, word]) => figure(word))
    .filter((word) => /^\d+$/.test(word));
/**
 * How many people, also where it is only said in passing: "Three inside.", "For three, please.".
 * "Two waters" and "for seven o'clock" are no guests.
 */
const ENDS =
  "(?=$| (?:inside|outside|indoors|outdoors|in|out|please|by|near|at|with|and|thanks|thank|we|i|water|orange)\\b)";
const GROUPS = new RegExp(
  [
    `\\b(?:table|party|group|seats?|booking|reservation|room)(?: inside| outside)? (?:for|of) (\\w+)${ENDS}`,
    "\\b(\\w+) (?:guests|persons|adults|seats)\\b",
    `^(?:(?:yes|yeah|ok|okay|sure|right|no|sorry|actually|just|so|hi|hello|there are|there will be|we are|it is) )*(?:for )?(\\w+)${ENDS}`,
    `\\bfor (\\w+) (?=(?:inside|outside|indoors|outdoors|please)\\b)`,
  ].join("|"),
  "g",
);
const guests = (answer: string) =>
  sentencesIn(answer.replace(/,/g, "."))
    .map((part) => plainWords(part))
    .flatMap((part) => [
      ...count(part, "of us"),
      ...count(part, "people"),
      ...[...part.matchAll(GROUPS)].map((found) =>
        figure(found.slice(1).find(Boolean) ?? ""),
      ),
    ])
    // "A quiet table" and "one inside" are about the table.
    .filter((word) => /^\d+$/.test(word) && word !== "1" && word !== "0");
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
const NAMED: [string, string][] = [
  ["breakfast", "早餐时间"],
  ["check ?out", "退房时间"],
];
/** The times of a text, each with what it is the time of, where that is said. */
function namedTimes(text: string): { what: string | null; time: Clock }[] {
  return sentencesIn(text).flatMap((sentence) => {
    const plain = plainTimes(sentence);
    const names = NAMED.flatMap(([source, label]) =>
      [...plain.matchAll(new RegExp(`\\b${source}\\b`, "g"))].map(
        ({ index }) => ({ index, label }),
      ),
    ).sort((a, b) => a.index - b.index);
    const times = clocksIn(plain);
    return times.map((time, i) => {
      const before = names.filter(({ index }) => index < time.from).pop();
      const next = names.find(({ index }) => index > time.from);
      // "Six thirty for breakfast": named right after it, before any other time.
      const after =
        next && !(times[i + 1] && times[i + 1].from < next.index) ? next : null;
      return { what: (before ?? after)?.label ?? null, time };
    });
  });
}
/** The time that was offered, said back with the other half of the day. */
function otherHalf(slot: string, text: string): string | null {
  const [wanted] = clocksIn(plainTimes(slot));
  if (!wanted?.half) return null;
  const said = clocksIn(plainTimes(text)).find(
    ({ face, half }) => face === wanted.face && half && half !== wanted.half,
  );
  return said ? clockZh(said) : null;
}

export interface Details {
  /** What is stated differently, ready to show. */
  off: string[];
  /** Names of the facts that were stated and are right. */
  right: string[];
  /** What can be read two ways, with a way to make it clear. */
  unclear: string[];
}
/** A question that asks for the food, and one that only asks whether it is in there. */
const ORDERS =
  /\b(?:with|add|put|extra)\b|\b(?:can|could|may) (?:i|we) (?:please )?(?:have|get|order)\b/i;
const WONDERS =
  /\b(?:does|do|is there|are there|contains?|check|sure|know|made with|cooked with|come with)\b/i;
export function checkDetails(
  { scene, slots, partner }: TalkContext,
  /** Wordings that may name another value on purpose: "two nights, not one". */
  accepted: readonly string[],
  answer: string,
): Details {
  // "Water, not orange juice" names one drink. What is ruled out is no statement of its own.
  const text = plainWords(claimOf(answer));
  const off: string[] = [];
  const right: string[] = [];
  const twoWays: string[] = [];
  const differs = (name: string, wanted: string, written: string) =>
    off.push(
      `${LABELS[name] ?? name}不对：是 ${wanted}，你写的是 ${written}。`,
    );
  const named = (value: string) =>
    accepted.some((line) => stanceOf(line, value));
  for (const [name, values] of valuesOf(scene)) {
    const wanted = slots[name];
    if (!wanted) continue;
    if (name === "room" || name === "nights" || name === "people") {
      const written =
        name === "room"
          ? [...inFigures(text).matchAll(/\b\d{3,4}\b/g)].map(([room]) => room)
          : name === "nights"
            ? count(text, "nights?")
            : guests(claimOf(answer));
      const real =
        name === "room" ? wanted : figure(plainWords(wanted).split(" ")[0]);
      const unit = { room: "", nights: " 晚", people: " 人" }[name];
      const other = written.find((value) => value !== real);
      if (written.includes(real)) right.push(LABELS[name]);
      else if (other) differs(name, real + unit, other + unit);
      continue;
    }
    // "No cheese on the tomato soup" is no word against the soup.
    const stance = stanceOf(
      name === "meal"
        ? foodInPlace(answer).replace(
            /\b((?:no|without) \w+|(?:don['’]t|do not) (?:add|put)(?: any)? \w+) (?=(?:on|in|to|with) (?:the|my)\b)/gi,
            "$1, ",
          )
        : answer,
      wanted,
    );
    if (stance === "yes" || stance === "both") {
      right.push(LABELS[name]);
      continue;
    }
    if (stance === "no" && unclear(answer, wanted)) {
      twoWays.push(
        `前面的否定会连着管到 and 后面的 ${wanted}，对方可能以为你不要 ${wanted}。想要的话，在 and 前面加逗号，或者分成两句说。`,
      );
      continue;
    }
    if (stance === "no") {
      off.push(`${LABELS[name]}说反了：要的是 ${wanted}，你说的是不要。`);
      continue;
    }
    const other = [...values].find(
      (value) =>
        value !== wanted &&
        !plainWords(wanted).includes(plainWords(value)) &&
        stanceOf(answer, value) === "yes" &&
        !named(value),
    );
    if (other) differs(name, wanted, other);
  }
  // "No nuts" is what the kitchen has to know. Asking whether there are any is fine.
  const without = /^no (.+)$/.exec(slots.diet ?? "")?.[1];
  if (without) {
    const stance = stanceOf(
      answer.replace(/[^.!?]*\?/g, (question) =>
        ORDERS.test(question) && !WONDERS.test(question) ? question : "",
      ),
      without,
    );
    const named = checkDiet(without, answer);
    if (named.against.length)
      off.push(
        `前后说的不一样：不要${named.zh}，又要了 ${named.against.join("、")}，${named.against.join("、")} 就是${named.zh}。`,
      );
    else if (stance === "both")
      off.push(
        `前后说的不一样：一处说不要 ${without}，一处又说要。只留下不含 ${without}（no ${without}）的说法。`,
      );
    else if (named.open.length)
      twoWays.push(
        `你提到了 ${named.open.join("、")}。对方不一定知道你是要还是不要，把它和不吃${named.zh}的关系说清楚。`,
      );
    else if (stance === "no") right.push("忌口");
    else if (stance === "yes")
      off.push(
        `忌口说反了：要的是不含 ${without}（no ${without}），你写的是要有。`,
      );
  }
  for (const [unit, label] of UNITS) {
    const told = [partner, ...accepted, ...Object.values(slots)].flatMap(
      (line) => count(plainWords(line), unit),
    );
    if (!told.length || (unit === "people" && slots.people)) continue;
    const written = count(text, unit);
    const other = written.find((value) => !told.includes(value));
    if (other)
      off.push(
        `数字不对：说好的是 ${[...new Set(told)].join("、")} ${label}，你写的是 ${other} ${label}。`,
      );
    else if (written.length) right.push("数字");
  }
  const said = claimOf(answer);
  const written = namedTimes(said);
  // Breakfast and leaving the room are in the morning, also where nobody says so.
  const told = namedTimes(partner).filter(({ what }) => what);
  for (const { what, time: wanted } of told) {
    const half = wanted.half ?? "am";
    const own = written.filter((item) => item.what === what);
    const times = own.length
      ? own
      : // "6:30 p.m., thanks" names nothing, but the clock is the one of the breakfast.
        written.filter((item) => !item.what && item.time.face === wanted.face);
    if (!times.length) continue;
    const wrong = times.find(
      ({ time }) =>
        time.face !== wanted.face || (time.half && time.half !== half),
    );
    if (!wrong) right.push(what!);
    else if (wrong.time.face === wanted.face)
      off.push(
        `${what}的上午和下午说反了：是${clockZh(wanted, half)}，你写的是${clockZh(wrong.time)}。`,
      );
    else
      off.push(
        `${what}不对：是${clockZh(wanted, half)}，你写的是${clockZh(wrong.time)}。`,
      );
  }
  const slot = slots.time ?? slots.deadline;
  const half = slot && otherHalf(slot, said);
  if (half)
    off.push(`时间的上午和下午说反了：约的是 ${slot}，你写的是${half}。`);
  return { off, right, unclear: twoWays };
}
