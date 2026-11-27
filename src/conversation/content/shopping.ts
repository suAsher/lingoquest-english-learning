import type { TurnResolver } from "../content-types";
import { choice } from "./shared";

const settings = {
  practice: {
    item: "shirt",
    zh: "衬衫",
    first: "blue",
    firstZh: "蓝色",
    second: "green",
    secondZh: "绿色",
    cheap: "twenty",
    price: "twenty-five",
    days: "fourteen",
  },
  baseline: {
    item: "jacket",
    zh: "夹克",
    first: "black",
    firstZh: "黑色",
    second: "brown",
    secondZh: "棕色",
    cheap: "forty",
    price: "fifty",
    days: "seven",
  },
  followup: {
    item: "sweater",
    zh: "毛衣",
    first: "red",
    firstZh: "红色",
    second: "grey",
    secondZh: "灰色",
    cheap: "thirty",
    price: "thirty-five",
    days: "thirty",
  },
} as const;

export const resolveShopping: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (!c) return null;
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "request",
      partner: `Are you looking for a ${c.first} ${c.item} or a ${c.second} one? What size do you need?`,
      intent: `你想买${c.zh}。说明想要${c.firstZh}或${c.secondZh}，并要中码。`,
      focus: "需要同时说明颜色和尺码，让店员找得到你需要的衣服。",
      choices: [
        choice(
          "first",
          `要${c.firstZh}中码`,
          [
            `I'd like a ${c.first} ${c.item} in medium, please.`,
            `Do you have a medium ${c.first} ${c.item}?`,
          ],
          { color: c.first, size: "medium" },
          "stock",
        ),
        choice(
          "second",
          `要${c.secondZh}中码`,
          [
            `I'd like a ${c.second} ${c.item} in medium, please.`,
            `Do you have a medium ${c.second} ${c.item}?`,
          ],
          { color: c.second, size: "medium" },
          "compare",
        ),
      ],
    };
  if (
    ![c.first, c.second].includes(slots.color as typeof c.first) ||
    !["medium", "large", "extra large"].includes(slots.size)
  )
    return null;
  if (nodeId === "stock") {
    if (slots.color !== c.first || slots.size !== "medium") return null;
    return {
      id: nodeId,
      expressionId: "change",
      partner: `We don't have the ${slots.color} ${c.item} in ${slots.size}. We have ${c.second} in medium, or ${c.first} in large.`,
      intent: `原来的颜色和尺码组合没货。换${c.secondZh}中码，或试${c.firstZh}大码。`,
      focus: "说明你选哪个替代组合，不能只说换一件。",
      choices: [
        choice(
          "different-color",
          `换${c.secondZh}中码`,
          [
            `I'll try the medium ${c.second} one, please.`,
            `Could I try the ${c.second} one in medium instead?`,
          ],
          { color: c.second, size: "medium" },
          "fit",
        ),
        choice(
          "different-size",
          `试${c.firstZh}大码`,
          [
            `I'll try the large ${c.first} one, please.`,
            `Could I try the ${c.first} one in large instead?`,
          ],
          { color: c.first, size: "large" },
          "fit",
        ),
      ],
    };
  }
  if (nodeId === "compare") {
    if (slots.color !== c.second || slots.size !== "medium") return null;
    return {
      id: nodeId,
      expressionId: "compare",
      partner: `The medium ${c.second} ${c.item} is ${c.cheap} dollars. The large ${c.first} one is ${c.price} dollars. Which would you like to try?`,
      intent: `比较价格和尺码，选较便宜的${c.secondZh}中码，或试更喜欢的${c.firstZh}大码。`,
      focus: "说清选择与理由：较便宜，或更喜欢另一种颜色。",
      choices: [
        choice(
          "cheaper",
          `选较便宜的${c.secondZh}`,
          [
            `The ${c.second} one is cheaper. I'll try that one.`,
            `I'll try the ${c.second} one because it costs less.`,
          ],
          { color: c.second, size: "medium" },
          "fit",
        ),
        choice(
          "preferred-color",
          `更喜欢${c.firstZh}`,
          [
            `I prefer ${c.first}. I'll try the large one.`,
            `I like the ${c.first} color better. Can I try it in large?`,
          ],
          { color: c.first, size: "large" },
          "fit",
        ),
      ],
    };
  }
  if (nodeId === "fit") {
    const nextSize = slots.size === "medium" ? "large" : "extra large";
    return {
      id: nodeId,
      expressionId: "describe",
      partner: `Here's the ${slots.color} ${c.item} in ${slots.size}. How does it fit?`,
      intent: "试穿以后说明合身，或有点紧、需要更大一码。",
      focus: "用试穿感受解释是否换尺码，不只是重复颜色。",
      choices: [
        choice(
          "fits",
          "合身，保留这一件",
          [
            "It fits well. I'll keep this size.",
            "This size is right for me, thank you.",
          ],
          { fitted: "yes" },
          "policy",
        ),
        choice(
          "larger",
          "有点紧，换大一码",
          [
            `It's too tight. Could I try ${nextSize}?`,
            `This one is too small. Do you have it in ${nextSize}?`,
          ],
          { size: nextSize, fitted: "yes" },
          "policy",
        ),
      ],
    };
  }
  if (slots.fitted !== "yes") return null;
  if (nodeId === "policy")
    return {
      id: nodeId,
      expressionId: "clarify",
      partner: `The ${slots.color} ${c.item} in ${slots.size} is ready. Do you have any questions before you decide?`,
      intent: "付款前问清换货期限，或确认能拿到购物小票。",
      focus: "主动问出你需要的信息，不能用一句好的代替询问。",
      choices: [
        choice(
          "exchange",
          "问清多久可以换货",
          [
            "How many days do I have to exchange it?",
            "Could you tell me the exchange period?",
          ],
          { question: "exchange" },
          "confirm",
        ),
        choice(
          "receipt",
          "确认能拿到小票",
          ["Can I get a receipt, please?", "Will you give me a receipt?"],
          { question: "receipt" },
          "confirm",
        ),
      ],
    };
  if (!["exchange", "receipt"].includes(slots.question)) return null;
  if (nodeId === "confirm")
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `You can exchange it within ${c.days} days with the receipt. I'll include one. Would you like the ${slots.color} ${c.item} in ${slots.size}?`,
      intent: "你已经问清换货信息。决定买下，或礼貌地表示再考虑。",
      focus: "明确表达购买决定，完成这次交流；不购买也可以说清意思。",
      choices: [
        choice(
          "buy",
          "买下这一件",
          [
            "Yes, I'll take it. Thank you.",
            "I'd like to buy this one, please.",
          ],
          { decision: "buy" },
          null,
        ),
        choice(
          "consider",
          "先再考虑一下",
          [
            "I'll think about it. Thank you for your help.",
            "I need some time to decide. Thank you.",
          ],
          { decision: "consider" },
          null,
        ),
      ],
    };
  return null;
};
