import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    shop: "Green Cafe",
    drinks: ["coffee", "tea"],
    labels: ["咖啡", "茶"],
  },
  baseline: {
    shop: "Sunny Cafe",
    drinks: ["orange juice", "apple juice"],
    labels: ["橙汁", "苹果汁"],
  },
  followup: {
    shop: "River Cafe",
    drinks: ["hot chocolate", "milk"],
    labels: ["热巧克力", "牛奶"],
  },
} as const;

export const resolveCafe: TurnResolver = (variant, nodeId, slots) => {
  const config = settings[variant];
  const [first, second] = config.drinks;
  const [firstZh, secondZh] = config.labels;
  if (nodeId === "order")
    return {
      id: nodeId,
      partner: `Welcome to ${config.shop}. Would you like ${first} or ${second}?`,
      intent: `你来买一杯饮料。说清楚想要${firstZh}还是${secondZh}。`,
      focus: "这一句要说清楚想要哪种饮料，只打招呼还不能完成点单。",
      choices: [
        choice(
          "first-drink",
          `我要${firstZh}`,
          [`I'd like ${first}, please.`, `Can I have ${first}, please?`],
          { drink: first },
          "stock",
        ),
        choice(
          "second-drink",
          `我要${secondZh}`,
          [`I'd like ${second}, please.`, `Can I have ${second}, please?`],
          { drink: second },
          "size",
        ),
      ],
    };
  if (nodeId === "stock") {
    if (slots.drink !== first) return null;
    return {
      id: nodeId,
      partner: `Sorry, we're out of ${slots.drink}. Would ${second} or water be okay?`,
      intent: `刚才选的${firstZh}卖完了。换成${secondZh}或水，并告诉店员。`,
      focus: "这次需要说明替代饮料；只说没关系，店员还不知道给你什么。",
      choices: [
        choice(
          "replace-second",
          `换成${secondZh}`,
          [
            `${second[0].toUpperCase()}${second.slice(1)} is fine, thank you.`,
            `I'll have ${second} instead, please.`,
          ],
          { drink: second },
          "size",
        ),
        choice(
          "replace-water",
          "换成水",
          ["Water is fine, thank you.", "I'll have water instead, please."],
          { drink: "water" },
          "size",
        ),
      ],
    };
  }
  if (![second, "water"].includes(slots.drink as typeof second)) return null;
  if (nodeId === "size")
    return {
      id: nodeId,
      partner: `Would you like a small or a large ${slots.drink}?`,
      intent: "选择小杯或大杯，让店员知道份量。",
      focus: "这次只需把杯型说清楚，不能只重复饮料名称。",
      choices: [
        choice(
          "small",
          "我要小杯",
          ["A small one, please.", "I'd like a small one, please."],
          { size: "small" },
          "service",
        ),
        choice(
          "large",
          "我要大杯",
          ["A large one, please.", "I'd like a large one, please."],
          { size: "large" },
          "service",
        ),
      ],
    };
  if (!["small", "large"].includes(slots.size)) return null;
  if (nodeId === "service")
    return {
      id: nodeId,
      partner: `One ${slots.size} ${slots.drink}. Is that for here or to go?`,
      intent: "告诉店员要在店里喝，还是带走。",
      focus: "这句需要说明堂食或带走；杯型已经确认，不必重新点单。",
      choices: [
        choice(
          "here",
          "我在店里喝",
          ["For here, please.", "I'll have it here, please."],
          { service: "for here" },
          "confirm",
        ),
        choice(
          "takeaway",
          "我要带走",
          ["To go, please.", "I'd like it to go, please."],
          { service: "to go" },
          "confirm",
        ),
      ],
    };
  if (!["for here", "to go"].includes(slots.service)) return null;
  if (nodeId === "confirm") {
    const otherSize = slots.size === "small" ? "large" : "small";
    return {
      id: nodeId,
      partner: `That's one ${slots.size} ${slots.drink}, ${slots.service}. Is that right?`,
      intent: "核对订单。可以确认，也可以最后调整一次杯型。",
      focus: "确认是否符合你的意思；要改杯型时，需要明确说出新的杯型。",
      choices: [
        choice("confirm", "订单正确", [...yes], {}, null),
        choice(
          "change-size",
          `改成${otherSize === "small" ? "小杯" : "大杯"}`,
          [
            `Actually, a ${otherSize} one, please.`,
            `Can I change it to a ${otherSize} one, please?`,
          ],
          { size: otherSize },
          null,
        ),
      ],
    };
  }
  return null;
};
