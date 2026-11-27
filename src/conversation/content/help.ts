import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    desk: "station",
    items: ["bag", "phone"],
    labels: ["包", "手机"],
    places: ["the waiting room", "the bus"],
    placeZh: ["候车室", "巴士上"],
    colors: ["black", "blue"],
    colorZh: ["黑色", "蓝色"],
  },
  baseline: {
    desk: "library",
    items: ["wallet", "umbrella"],
    labels: ["钱包", "雨伞"],
    places: ["the reading room", "the cafe"],
    placeZh: ["阅览室", "咖啡馆"],
    colors: ["red", "green"],
    colorZh: ["红色", "绿色"],
  },
  followup: {
    desk: "sports centre",
    items: ["jacket", "bottle"],
    labels: ["外套", "水瓶"],
    places: ["the changing room", "the park"],
    placeZh: ["更衣室", "公园"],
    colors: ["white", "yellow"],
    colorZh: ["白色", "黄色"],
  },
} as const;

export const resolveHelp: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  const itemIndex = c.items.findIndex((item) => item === slots.item);
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "problem",
      partner: `Welcome to the ${c.desk} help desk. Have you lost a ${c.items[0]} or ${c.items[1] === "umbrella" ? "an" : "a"} ${c.items[1]}?`,
      intent: `你丢了东西，向服务台说明丢的是${c.labels[0]}还是${c.labels[1]}。`,
      focus: "先说明遗失了哪件物品，让对方知道你遇到的具体问题。",
      choices: c.items.map((item, index) =>
        choice(
          item,
          `我丢了${c.labels[index]}`,
          [`I've lost my ${item}.`, `I can't find my ${item}.`],
          { item },
          "detail",
        ),
      ),
    };
  if (itemIndex < 0) return null;
  if (nodeId === "detail")
    return {
      id: nodeId,
      expressionId: "describe",
      partner: `I'm sorry about your ${slots.item}. What colour is it?`,
      intent: `描述丢失的${c.labels[itemIndex]}是${c.colorZh[0]}还是${c.colorZh[1]}。`,
      focus: "说出颜色等能辨认的特征，只重复物品名称还不能帮助寻找。",
      choices: c.colors.map((color, index) =>
        choice(
          color,
          `它是${c.colorZh[index]}的`,
          [`It's ${color}.`, `My ${slots.item} is ${color}.`],
          { description: `${color} ${slots.item}` },
          "last-seen",
        ),
      ),
    };
  if (!c.colors.some((color) => slots.description === `${color} ${slots.item}`))
    return null;
  if (nodeId === "last-seen")
    return {
      id: nodeId,
      expressionId: "past",
      partner: `A ${slots.description}. Where did you last see it: ${c.places[0]} or ${c.places[1]}?`,
      intent: `回想最后一次见到它，是在${c.placeZh[0]}还是${c.placeZh[1]}。`,
      focus: "用过去的经历说明最后出现地点，方便工作人员缩小寻找范围。",
      choices: [
        choice(
          "nearby",
          `最后在${c.placeZh[0]}见到`,
          [
            `I last saw it in ${c.places[0]}.`,
            `I think I left it in ${c.places[0]}.`,
          ],
          { place: c.places[0] },
          "found",
        ),
        choice(
          "elsewhere",
          `最后在${c.placeZh[1]}见到`,
          [
            `I last saw it ${c.places[1] === "the bus" ? "on" : "in"} ${c.places[1]}.`,
            `I think I left it ${c.places[1] === "the bus" ? "on" : "in"} ${c.places[1]}.`,
          ],
          { place: c.places[1] },
          "search",
        ),
      ],
    };
  if (!c.places.some((place) => place === slots.place)) return null;
  if (nodeId === "found" && slots.place === c.places[0])
    return {
      id: nodeId,
      expressionId: "request",
      partner: `Someone brought a ${slots.description} from ${slots.place} to this desk. Would you like to check it now, or ask us to keep it until this afternoon?`,
      intent: "找到了一件相似物品。提出现在核对，或请服务台保管到下午。",
      focus: "相似不等于确认是你的；先提出核对或保管请求，再决定如何处理。",
      choices: [
        choice(
          "check",
          "我想现在核对一下",
          [
            "Could I check it now, please?",
            "I'd like to check it now, please.",
          ],
          { action: "check it now" },
          "confirm",
        ),
        choice(
          "keep",
          "请帮我保管到下午",
          [
            "Could you keep it until this afternoon?",
            "Please keep it for me until this afternoon.",
          ],
          { action: "keep it until this afternoon" },
          "confirm",
        ),
      ],
    };
  if (nodeId === "search" && slots.place === c.places[1])
    return {
      id: nodeId,
      expressionId: "request",
      partner: `We don't have your ${slots.description} here. We can ask the staff to check ${slots.place}, or write down a lost-property report.`,
      intent: "这里还没找到。请工作人员联系最后地点，或者登记失物报告。",
      focus: "提出一个可执行的求助请求，帮助对方决定下一步要做什么。",
      choices: [
        choice(
          "contact",
          "请联系最后地点的工作人员",
          [
            "Could you contact the staff there, please?",
            "Please ask the staff there to check.",
          ],
          { action: "contact the staff there" },
          "confirm",
        ),
        choice(
          "report",
          "请帮我登记失物报告",
          [
            "Could you help me make a lost-property report?",
            "I'd like to make a lost-property report, please.",
          ],
          { action: "make a lost-property report" },
          "confirm",
        ),
      ],
    };
  const validAction =
    slots.place === c.places[0]
      ? ["check it now", "keep it until this afternoon"].includes(slots.action)
      : ["contact the staff there", "make a lost-property report"].includes(
          slots.action,
        );
  if (nodeId === "confirm" && validAction)
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `Let me check: a ${slots.description}, last seen ${slots.place === "the bus" ? "on" : "in"} ${slots.place}. Your request is to ${slots.action}. Have I got that right?`,
      intent: "核对物品特征、最后出现地点和刚才提出的求助方式。",
      focus: "检查工作人员记录的信息是否与你说的一致，再明确确认。",
      choices: [
        choice("confirm", "记录正确，谢谢帮助", [...yes], {}, null),
        choice(
          "repeat-description",
          "再确认物品特征",
          [
            `Yes, the ${slots.description}. Thank you for your help.`,
            `That's right. I'm looking for a ${slots.description}.`,
          ],
          {},
          null,
        ),
      ],
    };
  return null;
};
