import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    purpose: "study English together",
    days: ["Monday", "Tuesday", "Wednesday"],
    dayZh: ["周一", "周二", "周三"],
    times: ["three p.m.", "four p.m."],
    timeZh: ["下午三点", "下午四点"],
    places: ["library", "cafe"],
    placeZh: ["图书馆", "咖啡馆"],
  },
  baseline: {
    purpose: "visit the park together",
    days: ["Thursday", "Friday", "Saturday"],
    dayZh: ["周四", "周五", "周六"],
    times: ["ten a.m.", "eleven a.m."],
    timeZh: ["上午十点", "上午十一点"],
    places: ["station", "park entrance"],
    placeZh: ["车站", "公园入口"],
  },
  followup: {
    purpose: "visit the museum together",
    days: ["Wednesday", "Thursday", "Friday"],
    dayZh: ["周三", "周四", "周五"],
    times: ["one p.m.", "two p.m."],
    timeZh: ["下午一点", "下午两点"],
    places: ["museum entrance", "cafe"],
    placeZh: ["博物馆入口", "咖啡馆"],
  },
} as const;

export const resolveAppointment: TurnResolver = (variant, nodeId, slots) => {
  const config = settings[variant];
  if (nodeId === "day")
    return {
      id: nodeId,
      partner: `Let's ${config.purpose}. Would ${config.days[0]} or ${config.days[1]} work for you?`,
      intent: `你和朋友商量见面。提出${config.dayZh[0]}或${config.dayZh[1]}。`,
      focus: "这次先提出具体哪一天，只说有空还不能确定安排。",
      choices: config.days
        .slice(0, 2)
        .map((day, index) =>
          choice(
            `day-${index + 1}`,
            `我提出${config.dayZh[index]}`,
            [`How about ${day}?`, `${day} works for me.`],
            { day },
            index === 0 ? "reschedule" : "time",
          ),
        ),
    };
  if (nodeId === "reschedule") {
    if (slots.day !== config.days[0]) return null;
    return {
      id: nodeId,
      partner: `Sorry, I can't make it on ${slots.day}. Could we meet on ${config.days[1]} or ${config.days[2]} instead?`,
      intent: `朋友在${config.dayZh[0]}没空。商量改到${config.dayZh[1]}或${config.dayZh[2]}。`,
      focus: "这句需要给出新的日期，让对方知道你接受哪一个替代安排。",
      choices: [1, 2].map((index) =>
        choice(
          `change-day-${index + 1}`,
          `改到${config.dayZh[index]}`,
          [
            `${config.days[index]} is fine with me.`,
            `Let's meet on ${config.days[index]} instead.`,
          ],
          { day: config.days[index] },
          "time",
        ),
      ),
    };
  }
  if (!(config.days.slice(1) as readonly string[]).includes(slots.day))
    return null;
  if (nodeId === "time")
    return {
      id: nodeId,
      partner: `On ${slots.day}, I can meet at ${config.times[0]} or ${config.times[1]} Which time works for you?`,
      intent: "日期已经确定。再选一个具体时间，避免只说上午或下午。",
      focus: "核对是否说清具体几点；只有日期还不足以按时见面。",
      choices: config.times.map((time, index) =>
        choice(
          `time-${index + 1}`,
          `我选择${config.timeZh[index]}`,
          [
            `Let's meet at ${time}`,
            `${time[0].toUpperCase()}${time.slice(1)} works for me.`,
          ],
          { time },
          "place",
        ),
      ),
    };
  if (!(config.times as readonly string[]).includes(slots.time)) return null;
  if (nodeId === "place")
    return {
      id: nodeId,
      partner: `${slots.time[0].toUpperCase()}${slots.time.slice(1)} on ${slots.day} works. Shall we meet at the ${config.places[0]} or the ${config.places[1]}?`,
      intent: "已经约好时间，再把见面地点说清楚。",
      focus: "这句需要补充见面地点；重复时间不能代替地点。",
      choices: config.places.map((place, index) =>
        choice(
          `place-${index + 1}`,
          `约在${config.placeZh[index]}`,
          [`Let's meet at the ${place}.`, `How about meeting at the ${place}?`],
          { place },
          "confirm",
        ),
      ),
    };
  if (!(config.places as readonly string[]).includes(slots.place)) return null;
  if (nodeId === "confirm")
    return {
      id: nodeId,
      partner: `So, ${slots.day} at ${slots.time} at the ${slots.place}. Are we agreed?`,
      intent: "最后核对日期、时间和地点，再确认这个约定。",
      focus: "确认三个信息都符合你的意思；发现不确定时应先重听或核对。",
      choices: [
        choice(
          "confirm",
          "我确认这个约定",
          [...yes, `See you on ${slots.day} at ${slots.time}`],
          {},
          null,
        ),
      ],
    };
  return null;
};
