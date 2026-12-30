import type { TurnResolver } from "../content-types";
import { choice } from "./shared";

const settings = {
  practice: {
    hotel: "Lake Hotel",
    nights: "two nights",
    zh: "两晚",
    quiet: "203",
    lift: "205",
    floor: "second",
    breakfast: "seven",
    issue: "I found your booking, but it says one night. Is that correct?",
  },
  baseline: {
    hotel: "Garden Hotel",
    nights: "three nights",
    zh: "三晚，含早餐",
    quiet: "304",
    lift: "306",
    floor: "third",
    breakfast: "eight",
    issue:
      "Your booking is for three nights, but breakfast is not included. Is that correct?",
  },
  followup: {
    hotel: "Station Hotel",
    nights: "four nights",
    zh: "从今天开始的四晚",
    quiet: "402",
    lift: "408",
    floor: "fourth",
    breakfast: "six thirty",
    issue:
      "Your booking starts tomorrow, for four nights. Are you checking in today?",
  },
} as const;

export const resolveHotel: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (!c) return null;
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "request",
      partner: `Welcome to ${c.hotel}. Do you have a booking, or would you like a room for tonight?`,
      intent: `到达酒店办理入住。说明已有${c.zh}的预订，或临时订一晚。`,
      focus: "说明已有预订还是临时住宿，并说清住宿时间。",
      choices: [
        choice(
          "reserved",
          `已有${c.zh}的预订`,
          [
            variant === "baseline"
              ? "I have a booking for three nights with breakfast."
              : variant === "followup"
                ? "I have a booking for four nights, starting today."
                : "I have a booking for two nights.",
            variant === "baseline"
              ? "I booked three nights, including breakfast."
              : variant === "followup"
                ? "I booked four nights from today."
                : "I booked a room for two nights.",
          ],
          { nights: c.nights, booking: "reserved" },
          "booking",
        ),
        choice(
          "tonight",
          "没有预订，住一晚",
          [
            "I don't have a booking. I'd like a room for one night.",
            "Could I book a room just for tonight?",
          ],
          { nights: "one night", booking: "walk-in" },
          "room",
        ),
      ],
    };
  if (
    ![c.nights, "one night"].includes(slots.nights as typeof c.nights) ||
    !["reserved", "walk-in"].includes(slots.booking)
  )
    return null;
  if (nodeId === "booking") {
    if (slots.booking !== "reserved" || slots.nights !== c.nights) return null;
    const corrections =
      variant === "baseline"
        ? [
            "My booking includes breakfast. Could you check again?",
            "I booked breakfast too. Please check my booking.",
          ]
        : variant === "followup"
          ? [
              "My booking starts today, not tomorrow. Could you check?",
              "I booked from today. Please check the arrival date.",
            ]
          : [
              "I booked two nights, not one. Could you check again?",
              "My booking is for two nights. Please check it again.",
            ];
    return {
      id: nodeId,
      expressionId: "problem",
      partner: c.issue,
      intent:
        variant === "baseline"
          ? "预订里应该含早餐。请前台核查，或决定在外面吃早餐。"
          : variant === "followup"
            ? "预订从今天开始，系统却显示明天。请核查，或临时只住今晚。"
            : "你订了两晚，前台只查到一晚。请核查，或明确改成只住一晚。",
      focus:
        variant === "baseline"
          ? "明确指出早餐是否包含在预订中，不能只说信息有问题。"
          : variant === "followup"
            ? "说明是入住日期不一致，并明确今天需要入住。"
            : "指出两晚与一晚的差别，或明确告诉前台新的住宿决定。",
      choices: [
        choice(
          "correct",
          "请核查原预订",
          corrections,
          { checked: "yes" },
          "room",
        ),
        choice(
          "adjust",
          variant === "baseline" ? "改为在外面吃早餐" : "改成只住今晚",
          variant === "baseline"
            ? [
                "That's okay. I'll have breakfast outside.",
                "I don't need breakfast here. I'll eat outside.",
              ]
            : [
                "I'd like to change it to one night, please.",
                "Could I stay just for tonight instead?",
              ],
          {
            checked: "yes",
            ...(variant === "baseline"
              ? { breakfast: "outside" }
              : { nights: "one night" }),
          },
          "room",
        ),
      ],
    };
  }
  if (slots.booking === "reserved" && slots.checked !== "yes") return null;
  // What was in doubt is settled first: the booking was checked again, or changed.
  const settled =
    slots.booking !== "reserved"
      ? ""
      : variant === "baseline"
        ? slots.breakfast === "outside"
          ? "No problem, a room without breakfast. "
          : "You're right, breakfast is included. "
        : slots.nights === c.nights
          ? variant === "followup"
            ? "You're right, your booking starts today. "
            : "You're right, it's two nights. "
          : "I've changed your booking to one night. ";
  if (nodeId === "room")
    return {
      id: nodeId,
      expressionId: "preference",
      partner: `${settled}Your stay for ${slots.nights} is confirmed. Would you prefer a quiet room, or a room near the lift?`,
      intent: "入住时间已经确认。选择安静的房间，或靠近电梯的房间。",
      focus: "说明对房间位置的偏好，让前台按你的需要安排。",
      choices: [
        choice(
          "quiet",
          "想住安静的房间",
          [
            "I'd prefer a quiet room, please.",
            "Could I have a room away from the lift?",
          ],
          { room: c.quiet, direction: "left" },
          "location",
        ),
        choice(
          "lift",
          "想住靠近电梯的房间",
          [
            "I'd prefer a room near the lift, please.",
            "Could I have a room close to the lift?",
          ],
          { room: c.lift, direction: "right" },
          "location",
        ),
      ],
    };
  if (
    !(
      (slots.room === c.quiet && slots.direction === "left") ||
      (slots.room === c.lift && slots.direction === "right")
    )
  )
    return null;
  if (nodeId === "location")
    return {
      id: nodeId,
      expressionId: "clarify",
      partner: `Room ${slots.room} is on the ${c.floor} floor. Turn ${slots.direction} when you leave the lift. What else would you like to know?`,
      intent: "记住房间的位置，再问早餐时间或无线网络如何连接。",
      focus: "用一个具体问题补齐入住信息，不要只重复房间号码。",
      choices: [
        choice(
          "breakfast",
          "问早餐几点开始",
          [
            "What time does breakfast start?",
            "Could you tell me when breakfast starts?",
          ],
          { question: "breakfast" },
          "confirm",
        ),
        choice(
          "wifi",
          "问如何连接无线网络",
          [
            "How can I connect to the Wi-Fi?",
            "Could you tell me how to use the Wi-Fi?",
          ],
          { question: "wifi" },
          "confirm",
        ),
      ],
    };
  if (!["breakfast", "wifi"].includes(slots.question)) return null;
  if (nodeId === "confirm")
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `${slots.question === "breakfast" ? `Breakfast starts at ${c.breakfast} a.m.` : "Choose the hotel Wi-Fi and enter your room number."} You are in room ${slots.room} for ${slots.nights}. Check-out is at eleven a.m. You can leave your bags here if you're going out. What would you like to do?`,
      intent: "核对房间和住宿晚数，选择直接去客房，或先寄存行李再回来。",
      focus: "说清接下来的安排：去客房或暂存行李，完成入住交流。",
      choices: [
        choice(
          "confirm",
          "信息清楚，现在去客房",
          [
            "Everything is clear. I'll go to my room now.",
            "Thank you. I'll go up to my room.",
          ],
          { decision: "room" },
          null,
        ),
        choice(
          "bags",
          "先寄存行李，稍后回来",
          [
            "I'll leave my bags here and come back later.",
            "I'll leave my bags here while I go out, thank you.",
          ],
          { decision: "bags" },
          null,
        ),
      ],
    };
  return null;
};
