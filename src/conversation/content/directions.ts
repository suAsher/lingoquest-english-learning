import type { TurnResolver } from "../content-types";
import { choice } from "./shared";

const settings = {
  practice: {
    origin: "the town square",
    places: ["library", "museum"],
    labels: ["图书馆", "博物馆"],
    landmarks: ["traffic lights", "bank"],
    landmarkZh: ["红绿灯", "银行"],
    minutes: ["five", "ten"],
    buses: ["12", "8"],
  },
  baseline: {
    origin: "the train station",
    places: ["park", "market"],
    labels: ["公园", "市场"],
    landmarks: ["bridge", "hotel"],
    landmarkZh: ["桥", "酒店"],
    minutes: ["ten", "five"],
    buses: ["6", "15"],
  },
  followup: {
    origin: "the bus station",
    places: ["bookshop", "cafe"],
    labels: ["书店", "咖啡馆"],
    landmarks: ["school", "supermarket"],
    landmarkZh: ["学校", "超市"],
    minutes: ["five", "ten"],
    buses: ["3", "9"],
  },
} as const;

export const resolveDirections: TurnResolver = (variant, nodeId, slots) => {
  const config = settings[variant];
  if (nodeId === "destination")
    return {
      id: nodeId,
      partner: `We're at ${config.origin}. Where would you like to go?`,
      intent: `你在陌生的地方。向对方询问去${config.labels[0]}或${config.labels[1]}的路。`,
      focus: "先说清楚目的地，对方才知道该给你哪条路线。",
      choices: config.places.map((place, index) =>
        choice(
          `destination-${index + 1}`,
          `我要去${config.labels[index]}`,
          [
            `How do I get to the ${place}?`,
            `Could you tell me the way to the ${place}?`,
          ],
          { destination: place },
          "route",
        ),
      ),
    };
  const index = (config.places as readonly string[]).indexOf(slots.destination);
  if (index < 0) return null;
  const destination = config.places[index];
  const direction = index === 0 ? "left" : "right";
  const directionZh = index === 0 ? "左" : "右";
  const landmark = config.landmarks[index];
  if (nodeId === "route")
    return {
      id: nodeId,
      partner: `For the ${destination}, go straight and turn ${direction} at the ${landmark}. Is that clear?`,
      intent: "听一听路线。听清了就确认转弯方向；没听清可以请对方再说一次。",
      focus: `核对在${config.landmarkZh[index]}向${directionZh}转；没听清时可以明确请求重复。`,
      choices: [
        choice(
          "clarify",
          "我没听清，请重复",
          [
            "Could you say that again, please?",
            "Sorry, could you repeat that?",
          ],
          {},
          "repeat",
        ),
        choice(
          "understood",
          `我确认向${directionZh}转`,
          [
            `So I turn ${direction} at the ${landmark}?`,
            `Turn ${direction} at the ${landmark}, right?`,
          ],
          {},
          "travel",
        ),
      ],
    };
  if (nodeId === "repeat")
    return {
      id: nodeId,
      partner: `Of course. Go straight. Turn ${direction} at the ${landmark}. Which way will you turn?`,
      intent: "对方已经慢慢重复了。把转弯方向确认清楚。",
      focus: `这一句要确认向${directionZh}转，不能只说听懂了却不核对方向。`,
      choices: [
        choice(
          "confirm-turn",
          `我确认向${directionZh}转`,
          [
            `I'll turn ${direction} at the ${landmark}.`,
            `I need to turn ${direction} at the ${landmark}.`,
          ],
          {},
          "travel",
        ),
      ],
    };
  if (nodeId === "travel")
    return {
      id: nodeId,
      partner: `The ${destination} is ${config.minutes[index]} minutes away on foot. Bus ${config.buses[index]} goes there too. Will you walk or take the bus?`,
      intent: "根据对方提供的信息，选择步行或乘公交，并告诉对方。",
      focus: "说清楚你选择怎样过去，这样对方才能补充对应的提醒。",
      choices: [
        choice(
          "walk",
          "我选择步行",
          ["I'll walk, thank you.", "I'll go on foot, thanks."],
          { method: "walk" },
          "confirm",
        ),
        choice(
          "bus",
          "我选择乘公交",
          [
            `I'll take bus ${config.buses[index]}, thank you.`,
            `I'll go by bus ${config.buses[index]}, thanks.`,
          ],
          { method: "bus" },
          "confirm",
        ),
      ],
    };
  if (nodeId === "confirm") {
    if (slots.method !== "walk" && slots.method !== "bus") return null;
    const reminder =
      slots.method === "walk"
        ? `Remember to turn ${direction} at the ${landmark}.`
        : `Take bus ${config.buses[index]} and get off at the ${destination}.`;
    return {
      id: nodeId,
      partner: `${reminder} Can you confirm where you're going and how?`,
      intent: "结束前，把目的地和出行方式一起确认清楚。",
      focus: "这一句应同时包含目的地和出行方式，只说谢谢还没有完成确认。",
      choices: [
        choice(
          "confirm",
          `我确认去${config.labels[index]}的方式`,
          slots.method === "walk"
            ? [
                `I'm walking to the ${destination}. Thank you.`,
                `I'll go to the ${destination} on foot. Thanks.`,
              ]
            : [
                `I'm taking bus ${config.buses[index]} to the ${destination}. Thank you.`,
                `I'll go to the ${destination} on bus ${config.buses[index]}. Thanks.`,
              ],
          {},
          null,
        ),
      ],
    };
  }
  return null;
};
