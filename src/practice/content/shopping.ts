import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "shopping",
  version: 1,
  title: "问清价格再做选择",
  goal: "询问商品价格，预算不够时找便宜一点的选项，再明确选择。",
  prerequisites: ["drinks", "corrections"],
  expressions: [
    {
      phraseId: "practice-how-much",
      english: "How much is this?",
      meaning: "这个多少钱？",
      tip: "指着商品时可以说 this；需要更具体时用 this bag 等商品名。",
    },
    {
      phraseId: "practice-cheaper",
      english: "Do you have a cheaper one?",
      meaning: "有便宜一点的吗？",
      tip: "Cheaper 表示更便宜。先听价格，不合预算再提出请求。",
    },
    {
      phraseId: "practice-take-it",
      english: "I'll take it.",
      meaning: "我就买这个。",
      tip: "I'll take it 表达购买决定；还没决定时不要急着用这句。",
    },
  ],
  dialogue: [
    {
      speaker: "顾客",
      en: "How much is this bag?",
      zh: "这个包多少钱？",
    },
    {
      speaker: "店员",
      en: "It's twenty dollars.",
      zh: "二十美元。",
    },
    {
      speaker: "顾客",
      en: "Do you have a cheaper one?",
      zh: "有便宜一点的吗？",
    },
    {
      speaker: "店员",
      en: "This blue bag is ten dollars.",
      zh: "这个蓝色的包十美元。",
    },
    {
      speaker: "顾客",
      en: "Ten dollars?",
      zh: "十美元？",
    },
    {
      speaker: "店员",
      en: "Yes, ten.",
      zh: "是的，十美元。",
    },
    {
      speaker: "顾客",
      en: "I'll take it.",
      zh: "我就买这个。",
    },
  ],
  listen: {
    prompt: "顾客决定买哪个包？",
    options: ["十美元的蓝包", "二十美元的包", "没有决定"],
    answer: "十美元的蓝包",
    explanation: "顾客先问有没有更便宜的，确认 ten dollars 后说 I'll take it。",
  },
  guided: [
    {
      id: "shopping-guided-1",
      phraseId: "practice-how-much",
      situation: "你在小店里看到一个包，但没有价签。",
      partner: "Can I help you?",
      intent: "询问这个包的价格。",
      accepted: ["How much is this bag?", "How much does this bag cost?"],
      focus: "是否问价格并指明 this bag？",
      omission: {
        example: "I like this bag.",
        reason: "表达喜欢还没有问出价格。",
      },
      success: "店员可以报出包的价格。",
    },
    {
      id: "shopping-guided-2",
      phraseId: "practice-cheaper",
      situation: "包卖二十美元，你的预算只有十美元。",
      partner: "It's twenty dollars.",
      intent: "询问有没有更便宜的选择。",
      accepted: ["Do you have a cheaper one?", "Is there a cheaper one?"],
      focus: "是否提出寻找 cheaper 的选项？",
      omission: {
        example: "It's twenty dollars.",
        reason: "重复价格还没有说明你需要便宜一点的。",
      },
      success: "店员可以介绍较便宜的商品。",
    },
  ],
  challenge: [
    {
      id: "shopping-challenge-1",
      phraseId: "practice-how-much",
      situation: "你在文具店拿起一本没有标价的笔记本。",
      partner: "That's a nice notebook.",
      intent: "询问这本笔记本多少钱。",
      accepted: [
        "How much is this notebook?",
        "How much does this notebook cost?",
      ],
      focus: "是否问清 notebook 的价格？",
      omission: {
        example: "How much?",
        reason: "这里练习补全商品名，让对方知道你问哪件商品。",
      },
      success: "店员知道要报笔记本的价格。",
    },
    {
      id: "shopping-challenge-2",
      phraseId: "practice-take-it",
      situation: "店员给你看一本五美元、符合预算的笔记本。",
      partner: "This one is five dollars.",
      intent: "告诉店员你决定买这一本。",
      accepted: ["I'll take it.", "I'll take this one, please."],
      focus: "是否明确作出购买决定？",
      omission: {
        example: "Five dollars.",
        reason: "重复金额没有说明你是否购买。",
      },
      success: "店员可以为你结账。",
    },
  ],
  transfer: [
    {
      id: "shopping-transfer-1",
      phraseId: "practice-cheaper",
      situation: "旅行时想买雨伞，眼前这把超过预算。",
      partner: "This umbrella is thirty dollars.",
      intent: "询问有没有便宜一点的雨伞。",
      accepted: [
        "Do you have a cheaper umbrella?",
        "Do you have a cheaper one?",
      ],
      focus: "是否提出便宜一点的替代品，而不是仅说喜欢？",
      omission: {
        example: "It's nice.",
        reason: "喜欢商品不代表提出了预算需求。",
      },
      success: "店员可以寻找更便宜的雨伞。",
    },
    {
      id: "shopping-transfer-2",
      phraseId: "practice-take-it",
      situation: "对方拿出十美元的雨伞，你决定购买。",
      partner: "This one is ten dollars. Would you like it?",
      intent: "明确表示要买这一把。",
      accepted: ["I'll take it.", "I'll take this one, please."],
      focus: "是否表达确定购买，而非继续询问价格？",
      omission: {
        example: "How much is it?",
        reason: "价格已说明，本轮需要作出购买决定。",
      },
      success: "店员可以按你的选择结账。",
    },
    {
      id: "shopping-transfer-3",
      phraseId: "practice-how-much",
      situation: "在旅行用品店，你拿起一把没标价的雨伞。",
      partner: "Are you interested in that umbrella?",
      intent: "询问这把雨伞的价格。",
      accepted: [
        "How much is this umbrella?",
        "How much does this umbrella cost?",
      ],
      focus: "是否说清 umbrella 并询问价格？",
      omission: {
        example: "I need an umbrella.",
        reason: "这说明需求，还没有问出价格。",
      },
      success: "店员可以报出雨伞的价格。",
    },
  ],
};
