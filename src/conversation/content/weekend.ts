import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    first: "a picnic",
    firstZh: "野餐",
    second: "a museum visit",
    secondZh: "参观博物馆",
    day: "Saturday",
    laterDay: "Sunday",
    problem: "there will be heavy rain on Saturday, while Sunday will be dry",
    problemZh: "周六有大雨，周日放晴",
    firstTime: "eleven a.m.",
    secondTime: "two p.m.",
    reason: "I want to spend time together",
    reasonZh: "想一起度过周末",
    otherReason: "it fits my budget",
    otherReasonZh: "费用合适",
    place: "the station",
    otherPlace: "the library",
  },
  baseline: {
    first: "a bike ride",
    firstZh: "骑车",
    second: "cooking at home",
    secondZh: "在家做饭",
    day: "Sunday",
    laterDay: "Monday",
    problem: "Sunday will be very hot, while Monday will be cooler",
    problemZh: "周日很热，周一凉快一些",
    firstTime: "nine a.m.",
    secondTime: "four p.m.",
    reason: "I want to try something different",
    reasonZh: "想尝试不同的活动",
    otherReason: "we can do it together",
    otherReasonZh: "可以一起参加",
    place: "my building",
    otherPlace: "the bus stop",
  },
  followup: {
    first: "a walk by the river",
    firstZh: "河边散步",
    second: "board games indoors",
    secondZh: "室内桌游",
    day: "Friday",
    laterDay: "Saturday",
    problem: "the river path is closed on Friday and opens again on Saturday",
    problemZh: "河边步道周五关闭，周六开放",
    firstTime: "ten a.m.",
    secondTime: "three p.m.",
    reason: "I need a relaxing break",
    reasonZh: "想放松一下",
    otherReason: "it will be fun with friends",
    otherReasonZh: "和朋友一起很有趣",
    place: "the cafe",
    otherPlace: "the station",
  },
} as const;

export const resolveWeekend: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (!c) return null;
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "compare",
      partner: `Let's make a plan for ${c.day}. Which sounds better: ${c.first} or ${c.second}?`,
      intent: `一起安排活动：比较${c.firstZh}和${c.secondZh}，说出你更想选哪个。`,
      focus: "把两个选择联系起来，明确说出你更喜欢哪一个。",
      choices: [
        choice(
          "outdoors",
          `更想${c.firstZh}`,
          [
            `${c.first[0].toUpperCase()}${c.first.slice(1)} sounds better than ${c.second}.`,
            `I prefer ${c.first} to ${c.second}.`,
          ],
          { activity: c.first, day: c.day, route: "outdoors" },
          "weather",
        ),
        choice(
          "indoors",
          `更想${c.secondZh}`,
          [
            `${c.second[0].toUpperCase()}${c.second.slice(1)} sounds better than ${c.first}.`,
            `I prefer ${c.second} to ${c.first}.`,
          ],
          { activity: c.second, day: c.day, route: "indoors" },
          "reason",
        ),
      ],
    };
  if (nodeId === "weather") {
    if (
      slots.activity !== c.first ||
      slots.day !== c.day ||
      slots.route !== "outdoors"
    )
      return null;
    return {
      id: nodeId,
      expressionId: "change",
      partner: `We chose ${slots.activity}, but ${c.problem}. Shall we change the activity or the day?`,
      intent: `${c.problemZh}。选择改活动，或者保留活动改到另一天。`,
      focus: "明确改变哪一项：活动还是日期，不能只说另想办法。",
      choices: [
        choice(
          "change-activity",
          `改为${c.secondZh}`,
          [
            `Let's choose ${c.second} instead.`,
            `I'd like to change the plan to ${c.second}.`,
          ],
          { activity: c.second, route: "changed activity" },
          "reason",
        ),
        choice(
          "change-day",
          "保留活动，改到另一天",
          [
            `Let's move it to ${c.laterDay}.`,
            `Can we do it on ${c.laterDay} instead?`,
          ],
          { day: c.laterDay, route: "changed day" },
          "reason",
        ),
      ],
    };
  }
  const validPlan =
    (slots.activity === c.second &&
      slots.day === c.day &&
      ["indoors", "changed activity"].includes(slots.route)) ||
    (slots.activity === c.first &&
      slots.day === c.laterDay &&
      slots.route === "changed day");
  if (!validPlan) return null;
  if (nodeId === "reason")
    return {
      id: nodeId,
      expressionId: "reason",
      partner: `Why would you like ${slots.activity} on ${slots.day}?`,
      intent: "计划已经调整好了。告诉朋友为什么这个选择适合你。",
      focus: "补充选择的原因，让朋友理解你的需要，而不是重复活动名称。",
      choices: [
        choice(
          "first-reason",
          c.reasonZh,
          [`Because ${c.reason}.`, `I chose it because ${c.reason}.`],
          { reason: c.reason },
          "time",
        ),
        choice(
          "second-reason",
          c.otherReasonZh,
          [`Because ${c.otherReason}.`, `I chose it because ${c.otherReason}.`],
          { reason: c.otherReason },
          "time",
        ),
      ],
    };
  if (![c.reason, c.otherReason].includes(slots.reason as typeof c.reason))
    return null;
  if (nodeId === "time")
    return {
      id: nodeId,
      expressionId: "plan",
      partner: `For ${slots.activity} on ${slots.day}, would ${c.firstTime} or ${c.secondTime} work for you?`,
      intent: "活动和日期已经确定，现在约定具体见面时间。",
      focus: "选一个明确时间，让计划可以实际执行。",
      choices: [
        choice(
          "earlier",
          "选较早的时间",
          [
            `${c.firstTime[0].toUpperCase()}${c.firstTime.slice(1)} works for me.`,
            `Let's meet at ${c.firstTime}.`,
          ],
          { time: c.firstTime, place: c.place },
          "confirm",
        ),
        choice(
          "later",
          "选较晚的时间",
          [
            `${c.secondTime[0].toUpperCase()}${c.secondTime.slice(1)} works for me.`,
            `Let's meet at ${c.secondTime}.`,
          ],
          { time: c.secondTime, place: c.place },
          "confirm",
        ),
      ],
    };
  if (
    ![c.firstTime, c.secondTime].includes(slots.time as typeof c.firstTime) ||
    slots.place !== c.place
  )
    return null;
  if (nodeId === "confirm")
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `So, ${slots.activity} on ${slots.day}. We'll meet at ${slots.time} at ${slots.place}. Is that right?`,
      intent: "核对活动、日期、时间和集合地点。可以确认，也可以调整地点。",
      focus: "明确确认约定；如果要改地点，需要说出新的集合地点。",
      choices: [
        choice("confirm", "确认，就这样安排", [...yes], {}, null),
        choice(
          "change-place",
          "换一个集合地点",
          [
            `Could we meet at ${c.otherPlace} instead?`,
            `Let's meet at ${c.otherPlace} instead, please.`,
          ],
          { place: c.otherPlace },
          null,
        ),
      ],
    };
  return null;
};
