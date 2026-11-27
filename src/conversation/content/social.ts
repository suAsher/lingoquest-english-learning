import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    name: "Jamie",
    setting: "neighbourhood picnic",
    hobbies: ["reading", "walking"],
    labels: ["读书", "散步"],
    events: ["a book club meeting", "a short walk"],
    reasons: [
      ["it helps me relax", "I enjoy learning new things"],
      ["it keeps me active", "I enjoy being outside"],
    ],
    reasonZh: [
      ["帮助放松", "喜欢学新东西"],
      ["保持活力", "喜欢户外"],
    ],
    day: "Saturday",
    time: "ten",
    alternate: "Sunday",
    places: ["the cafe", "the library"],
    placeZh: ["咖啡馆", "图书馆"],
  },
  baseline: {
    name: "Alex",
    setting: "community welcome evening",
    hobbies: ["music", "cooking"],
    labels: ["音乐", "烹饪"],
    events: ["a music evening", "a cooking class"],
    reasons: [
      ["it helps me relax", "I enjoy discovering new songs"],
      ["I like trying new food", "I enjoy cooking for friends"],
    ],
    reasonZh: [
      ["帮助放松", "喜欢发现新歌"],
      ["喜欢尝试新食物", "喜欢为朋友做饭"],
    ],
    day: "Friday",
    time: "six",
    alternate: "Saturday",
    places: ["the community centre", "the station"],
    placeZh: ["社区中心", "车站"],
  },
  followup: {
    name: "Sam",
    setting: "new members' lunch",
    hobbies: ["swimming", "cycling"],
    labels: ["游泳", "骑自行车"],
    events: ["a swimming session", "a bike ride"],
    reasons: [
      ["it keeps me fit", "it helps me relax"],
      ["I enjoy exploring new places", "it keeps me active"],
    ],
    reasonZh: [
      ["保持健康", "帮助放松"],
      ["喜欢探索新地方", "保持活力"],
    ],
    day: "Sunday",
    time: "nine",
    alternate: "Monday",
    places: ["the sports centre", "the park entrance"],
    placeZh: ["运动中心", "公园入口"],
  },
} as const;

export const resolveSocial: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  const hobbyIndex = c.hobbies.findIndex((hobby) => hobby === slots.hobby);
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "preference",
      partner: `Hi, I'm ${c.name}. Welcome to the ${c.setting}! Do you enjoy ${c.hobbies[0]} or ${c.hobbies[1]}?`,
      intent: `你在活动中认识新朋友。说说更喜欢${c.labels[0]}还是${c.labels[1]}。`,
      focus: "用自己的兴趣接住话题，让对方有内容可以继续聊。",
      choices: c.hobbies.map((hobby, index) =>
        choice(
          hobby,
          `我喜欢${c.labels[index]}`,
          [`I really enjoy ${hobby}.`, `I like ${hobby} in my free time.`],
          { hobby, event: c.events[index] },
          "reason",
        ),
      ),
    };
  if (hobbyIndex < 0 || slots.event !== c.events[hobbyIndex]) return null;
  if (nodeId === "reason")
    return {
      id: nodeId,
      expressionId: "reason",
      partner: `You enjoy ${slots.hobby}! What do you like about it?`,
      intent: `对方想了解你喜欢${c.labels[hobbyIndex]}的原因。选一个符合你的理由。`,
      focus: "补充一个原因，帮助话题继续；只重复喜欢什么还没有回答为什么。",
      choices: c.reasons[hobbyIndex].map((reason, index) =>
        choice(
          `reason-${index}`,
          c.reasonZh[hobbyIndex][index],
          [`I like it because ${reason}.`, `Because ${reason}.`],
          { reason },
          "invite",
        ),
      ),
    };
  if (!c.reasons[hobbyIndex].some((reason) => reason === slots.reason))
    return null;
  if (nodeId === "invite")
    return {
      id: nodeId,
      expressionId: "plan",
      partner: `That sounds good. I'm planning ${slots.event} on ${c.day} at ${c.time}. Would you like to come?`,
      intent: `对方邀请你在${c.day}参加活动。你可以接受，或者说明当天没空并提出改期。`,
      focus: "回应邀请时说明能否参加；有冲突时要提出另约时间。",
      choices: [
        choice(
          "accept",
          "这个时间可以，我愿意参加",
          [
            "I'd love to. That time works for me.",
            "Yes, I'd like to come. I'm free then.",
          ],
          { day: c.day, time: c.time, invitation: "accepted" },
          "meeting",
        ),
        choice(
          "reschedule",
          "当天没空，想另约时间",
          [
            "I'm busy that day. Could we choose another day?",
            "I can't make that day. Can we meet another time?",
          ],
          { invitation: "reschedule" },
          "reschedule",
        ),
      ],
    };
  if (
    nodeId === "meeting" &&
    slots.invitation === "accepted" &&
    slots.day === c.day &&
    slots.time === c.time
  )
    return {
      id: nodeId,
      expressionId: "plan",
      partner: `Great, ${slots.event} on ${slots.day} at ${slots.time}. Shall we meet at ${c.places[0]} or ${c.places[1]}?`,
      intent: `时间已经定好，再约好在${c.placeZh[0]}还是${c.placeZh[1]}见面。`,
      focus: "把见面地点说清楚，这样计划才方便实际执行。",
      choices: c.places.map((place, index) =>
        choice(
          `place-${index}`,
          `在${c.placeZh[index]}见面`,
          [`Let's meet at ${place}.`, `Could we meet at ${place}?`],
          { place },
          "confirm",
        ),
      ),
    };
  if (nodeId === "reschedule" && slots.invitation === "reschedule")
    return {
      id: nodeId,
      expressionId: "change",
      partner: `No problem. We could arrange ${slots.event} on ${c.alternate}, at ${c.time} or an hour later. Let's meet at ${c.places[0]}. Which time works?`,
      intent: `对方同意改到${c.alternate}。选原来的钟点，或者晚一小时；地点定在${c.placeZh[0]}。`,
      focus: "改期后需要明确新的时间，不能只说另一天可以。",
      choices: [
        choice(
          "same-time",
          "改天，保持原来的钟点",
          [
            `${c.alternate} at ${c.time} works for me.`,
            `Let's meet on ${c.alternate} at ${c.time}.`,
          ],
          { day: c.alternate, time: c.time, place: c.places[0] },
          "confirm",
        ),
        choice(
          "later",
          "改天，并晚一小时",
          [
            "Could we meet an hour later that day?",
            "An hour later that day would be better for me.",
          ],
          {
            day: c.alternate,
            time:
              c.time === "ten" ? "eleven" : c.time === "six" ? "seven" : "ten",
            place: c.places[0],
          },
          "confirm",
        ),
      ],
    };
  const later =
    c.time === "ten" ? "eleven" : c.time === "six" ? "seven" : "ten";
  const validPlan =
    slots.invitation === "accepted"
      ? slots.day === c.day &&
        slots.time === c.time &&
        c.places.some((place) => place === slots.place)
      : slots.invitation === "reschedule" &&
        slots.day === c.alternate &&
        [c.time, later].includes(slots.time) &&
        slots.place === c.places[0];
  if (nodeId === "confirm" && validPlan)
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `So, ${slots.event} on ${slots.day} at ${slots.time}, meeting at ${slots.place}. Does that work for you?`,
      intent:
        "核对最后约定的日期、时间和地点。确认安排，或在离开前礼貌说明无法参加。",
      focus: "明确表达最终是否参加，避免对方误以为约定已经确定。",
      choices: [
        choice(
          "confirm",
          "确认安排，到时见",
          [...yes, "That works for me. See you then."],
          {},
          null,
        ),
        choice(
          "decline",
          "还是无法参加，礼貌告知",
          [
            "Actually, I can't make it. Maybe next time.",
            "I'm sorry, I won't be able to come after all.",
          ],
          { invitation: "declined" },
          null,
        ),
      ],
    };
  return null;
};
