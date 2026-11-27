import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "drinks",
  version: 1,
  title: "点一杯自己想喝的",
  goal: "提出饮料请求，回应大小的追问，再清楚结束点单。",
  prerequisites: ["introductions"],
  expressions: [
    {
      phraseId: "expr-coffee",
      english: "I'd like a coffee, please.",
      meaning: "请给我一杯咖啡。",
      tip: "I'd like 表示我想要；把 a coffee 换成 a tea 或 a juice。",
    },
    {
      phraseId: "practice-small-please",
      english: "Small, please.",
      meaning: "请给我小杯。",
      tip: "Small 是小杯，large 是大杯。对方问大小时可以简短回应。",
    },
    {
      phraseId: "practice-thats-all",
      english: "That's all, thank you.",
      meaning: "就这些，谢谢。",
      tip: "对方问 Anything else? 时，用这句明确结束点单。",
    },
  ],
  dialogue: [
    {
      speaker: "店员",
      en: "Hi! What would you like?",
      zh: "你好！想要点什么？",
    },
    {
      speaker: "顾客",
      en: "I'd like a coffee, please.",
      zh: "请给我一杯咖啡。",
    },
    {
      speaker: "店员",
      en: "Small or large?",
      zh: "小杯还是大杯？",
    },
    {
      speaker: "顾客",
      en: "Small, please.",
      zh: "小杯，谢谢。",
    },
    {
      speaker: "店员",
      en: "Anything else?",
      zh: "还需要别的吗？",
    },
    {
      speaker: "顾客",
      en: "That's all, thank you.",
      zh: "就这些，谢谢。",
    },
  ],
  listen: {
    prompt: "顾客最终点了什么？",
    options: ["一杯小杯咖啡", "一杯大杯茶", "两杯果汁"],
    answer: "一杯小杯咖啡",
    explanation: "顾客先说 coffee，随后用 Small 回答大小，最后结束点单。",
  },
  guided: [
    {
      id: "drinks-guided-1",
      phraseId: "expr-coffee",
      situation: "你来到咖啡店，想喝一杯咖啡。",
      partner: "What would you like?",
      intent: "礼貌地要一杯咖啡。",
      accepted: [
        "I'd like a coffee, please.",
        "Could I have a coffee, please?",
      ],
      focus: "是否说出 coffee，并清楚表达想要它？",
      omission: {
        example: "Please.",
        reason: "只有礼貌词，店员不知道你想喝什么。",
      },
      success: "店员知道了饮料种类，可以继续确认大小。",
    },
    {
      id: "drinks-guided-2",
      phraseId: "practice-small-please",
      situation: "店员已经知道你要咖啡，现在确认杯型。",
      partner: "Small or large?",
      intent: "告诉店员你要小杯。",
      accepted: ["Small, please.", "A small one, please."],
      focus: "是否说出 small，回应了大小的选择？",
      omission: {
        example: "Coffee, please.",
        reason: "这只重复了饮料，没有告诉店员大小。",
      },
      success: "店员可以把订单记为小杯。",
    },
  ],
  challenge: [
    {
      id: "drinks-challenge-1",
      phraseId: "expr-coffee",
      situation: "你来到茶饮店，想点一杯茶。",
      partner: "Hello! What can I get you?",
      intent: "礼貌地要一杯茶。",
      accepted: ["I'd like a tea, please.", "Could I have a tea, please?"],
      focus: "是否用 tea 表达本轮想要的饮料？",
      omission: {
        example: "I'd like a coffee.",
        reason: "句子完整，但商品与本轮意图不同。",
      },
      success: "店员知道你想要茶，可以继续点单。",
    },
    {
      id: "drinks-challenge-2",
      phraseId: "practice-thats-all",
      situation: "茶已经点好，你不需要再加别的东西。",
      partner: "Anything else?",
      intent: "告诉店员就这些，并道谢。",
      accepted: ["That's all, thank you.", "Nothing else, thank you."],
      focus: "是否明确表示不再加点，而不只是道谢？",
      omission: {
        example: "Thank you.",
        reason: "只道谢可能仍不清楚你是否还想加点。",
      },
      success: "订单可以结束，店员开始准备饮料。",
    },
  ],
  transfer: [
    {
      id: "drinks-transfer-1",
      phraseId: "expr-coffee",
      situation: "在早餐摊，你决定点一杯果汁。",
      partner: "What would you like to drink?",
      intent: "礼貌地要一杯果汁。",
      accepted: ["I'd like a juice, please.", "Could I have a juice, please?"],
      focus: "是否把饮料换成这次需要的 juice？",
      omission: {
        example: "I'd like a drink.",
        reason: "只说饮料，没有说明想要果汁。",
      },
      success: "摊主知道要准备果汁。",
    },
    {
      id: "drinks-transfer-2",
      phraseId: "practice-small-please",
      situation: "果汁有大杯和小杯，你今天想要大杯。",
      partner: "Would you like a small or a large one?",
      intent: "回答要大杯。",
      accepted: ["Large, please.", "A large one, please."],
      focus: "是否根据新的需要说 large，而不是照背 small？",
      omission: {
        example: "Yes, please.",
        reason: "面对两个选项，Yes 不能说明选择哪一个。",
      },
      success: "摊主可以准备大杯果汁。",
    },
    {
      id: "drinks-transfer-3",
      phraseId: "practice-thats-all",
      situation: "你在果汁摊已经点好饮料，不想再加零食。",
      partner: "Would you like anything else with that?",
      intent: "表示不需要其他东西，并道谢。",
      accepted: ["That's all, thank you.", "Nothing else, thank you."],
      focus: "是否明确表示点单已结束，而不只是说饮料名称？",
      omission: {
        example: "Juice, please.",
        reason: "重复商品不能回答还要不要其他东西。",
      },
      success: "摊主知道可以结束点单。",
    },
  ],
};
