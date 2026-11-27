import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    destination: "Oxford",
    zh: "牛津",
    early: "ten thirty",
    late: "eleven",
    train: "platform two",
    bus: "bay four",
  },
  baseline: {
    destination: "York",
    zh: "约克",
    early: "one fifteen",
    late: "two",
    train: "platform five",
    bus: "bay one",
  },
  followup: {
    destination: "Bath",
    zh: "巴斯",
    early: "three twenty",
    late: "four",
    train: "platform three",
    bus: "bay six",
  },
} as const;

/** A missed connection changes the request, but every route ends with a usable journey. */
export const resolveTransport: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "problem",
      partner: `This is the ticket desk for ${c.destination}. Do you need a new ticket, or have you missed your train?`,
      intent: `你要去${c.zh}。说明是还没买票，还是已经错过原来的火车。`,
      focus: "先把当前状况说清楚，工作人员才能决定是售票还是协助换乘。",
      choices: [
        choice(
          "new",
          "我还没有车票",
          ["I don't have a ticket yet.", "I still need to buy a ticket."],
          { destination: c.destination, situation: "new" },
          "ticket",
        ),
        choice(
          "missed",
          "我错过火车了",
          ["I've missed my train.", "I missed the train I booked."],
          { destination: c.destination, situation: "missed" },
          "change",
        ),
      ],
    };
  if (
    slots.destination !== c.destination ||
    !["new", "missed"].includes(slots.situation)
  )
    return null;
  if (nodeId === "ticket" && slots.situation === "new")
    return {
      id: nodeId,
      expressionId: "preference",
      partner: `For ${slots.destination}, a train leaves at ${c.early}, and a cheaper bus leaves at ${c.late}. Which would you prefer?`,
      intent: "火车较早出发，巴士更便宜。选择一种出行方式。",
      focus: "明确选择火车或巴士，只说想买票还不能确定班次。",
      choices: [
        choice(
          "train",
          "选择较早的火车",
          ["I'd prefer the earlier train.", "The earlier train, please."],
          { mode: "train", time: c.early, boarding: c.train },
          "clarify",
        ),
        choice(
          "bus",
          "选择便宜的巴士",
          ["I'd prefer the cheaper bus.", "The cheaper bus, please."],
          { mode: "bus", time: c.late, boarding: c.bus },
          "clarify",
        ),
      ],
    };
  if (nodeId === "change" && slots.situation === "missed")
    return {
      id: nodeId,
      expressionId: "change",
      partner: `Your train to ${slots.destination} has left. You can change to the train at ${c.early}, or take the bus at ${c.late}.`,
      intent: "原来的火车已经开走。提出换到下一班火车，或者改坐巴士。",
      focus: "这次要明确说出换乘方案，单说已经误车还没有解决问题。",
      choices: [
        choice(
          "train",
          "换下一班火车",
          [
            "Could I change to the next train?",
            "I'd like to change to the next train.",
          ],
          { mode: "train", time: c.early, boarding: c.train },
          "clarify",
        ),
        choice(
          "bus",
          "改坐巴士",
          [
            "Could I take the bus instead?",
            "I'd like to take the bus instead.",
          ],
          { mode: "bus", time: c.late, boarding: c.bus },
          "clarify",
        ),
      ],
    };
  const validJourney =
    slots.mode === "train"
      ? slots.time === c.early && slots.boarding === c.train
      : slots.mode === "bus" &&
        slots.time === c.late &&
        slots.boarding === c.bus;
  if (!validJourney) return null;
  if (nodeId === "clarify")
    return {
      id: nodeId,
      expressionId: "clarify",
      partner: `Your ${slots.mode} to ${slots.destination} leaves at ${slots.time} from ${slots.boarding}. What would you like me to repeat?`,
      intent: "你想再确认一项信息：出发时间，或者上车地点。",
      focus: "指出没听清的具体信息，请对方重复时间或上车地点。",
      choices: [
        choice(
          "time",
          "请重复出发时间",
          [
            "Could you repeat the departure time?",
            "What time does it leave again, please?",
          ],
          { clarification: "time" },
          "repeat-time",
        ),
        choice(
          "boarding",
          "请重复上车地点",
          [
            "Could you repeat where I should board?",
            "Where do I get on again, please?",
          ],
          { clarification: "boarding" },
          "repeat-place",
        ),
      ],
    };
  if (
    (nodeId === "repeat-time" && slots.clarification === "time") ||
    (nodeId === "repeat-place" && slots.clarification === "boarding")
  )
    return {
      id: nodeId,
      expressionId: "request",
      partner:
        slots.clarification === "time"
          ? `It leaves at ${slots.time}. Would you like the details written down, or printed on your ticket?`
          : `Please go to ${slots.boarding}. Would you like the details written down, or printed on your ticket?`,
      intent: "选择一种方便查看行程信息的方式，礼貌地请工作人员帮忙。",
      focus: "提出具体请求：写下来，或者把信息打印在车票上。",
      choices: [
        choice(
          "write",
          "请把信息写下来",
          [
            "Could you write the details down, please?",
            "Please write the details down for me.",
          ],
          { reminder: "written down" },
          "confirm",
        ),
        choice(
          "print",
          "请打印在车票上",
          [
            "Could you print the details on my ticket?",
            "Please print the details on the ticket.",
          ],
          { reminder: "printed on the ticket" },
          "confirm",
        ),
      ],
    };
  if (
    nodeId === "confirm" &&
    ["written down", "printed on the ticket"].includes(slots.reminder) &&
    ["time", "boarding"].includes(slots.clarification)
  )
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `Here are your details: ${slots.mode} to ${slots.destination}, ${slots.time}, ${slots.boarding}. The details are ${slots.reminder}. Is everything clear?`,
      intent: "核对目的地、时间和上车地点，然后确认已经清楚。",
      focus: "这轮应确认行程信息；如果仍有疑问，可以先回听对方的说明再回应。",
      choices: [
        choice("confirm", "这些信息都清楚了", [...yes], {}, null),
        choice(
          "repeat-journey",
          "用完整行程再确认一次",
          [
            `Yes, the ${slots.mode} to ${slots.destination} at ${slots.time}, from ${slots.boarding}.`,
            `That's clear: ${slots.destination}, ${slots.time}, ${slots.boarding}. Thank you.`,
          ],
          {},
          null,
        ),
      ],
    };
  return null;
};
