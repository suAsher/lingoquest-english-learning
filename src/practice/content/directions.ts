import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "directions",
  version: 1,
  title: "问路并确认听懂了",
  goal: "询问目的地、确认左右方向，听得太快时请对方慢一点。",
  prerequisites: ["introductions"],
  expressions: [
    {
      phraseId: "expr-station",
      english: "Where is the station?",
      meaning: "车站在哪里？",
      tip: "Where is 后接要找的地方；station 是车站，cafe 是咖啡馆。",
    },
    {
      phraseId: "camp-directions-market-2",
      english: "Is it on the left?",
      meaning: "它在左边吗？",
      tip: "Left 是左边，right 是右边；用问题确认方向，避免走错。",
    },
    {
      phraseId: "path-clarifying-speak-slowly",
      english: "Could you speak more slowly?",
      meaning: "你能说慢一点吗？",
      tip: "Slowly 表示慢一点，适合对方说得太快时使用。",
    },
  ],
  dialogue: [
    {
      speaker: "访客",
      en: "Excuse me. Where is the station?",
      zh: "打扰一下，车站在哪里？",
    },
    {
      speaker: "路人",
      en: "Go straight. It's on the left.",
      zh: "直走，它在左边。",
    },
    {
      speaker: "访客",
      en: "Could you speak slowly, please?",
      zh: "你能说慢一点吗？",
    },
    {
      speaker: "路人",
      en: "Go straight. Then look to your left.",
      zh: "直走，然后看你的左边。",
    },
    {
      speaker: "访客",
      en: "Is it on the left?",
      zh: "它在左边吗？",
    },
    {
      speaker: "路人",
      en: "Yes, on the left.",
      zh: "是的，在左边。",
    },
  ],
  listen: {
    prompt: "车站在道路哪一边？",
    options: ["左边", "右边", "没有说明"],
    answer: "左边",
    explanation:
      "路人先后使用 on the left 和 to your left，访客也再次确认了左边。",
  },
  guided: [
    {
      id: "directions-guided-1",
      phraseId: "expr-station",
      situation: "你刚出酒店，想找车站。",
      partner: "Hello. Can I help you?",
      intent: "询问车站在哪里。",
      accepted: [
        "Where is the station?",
        "Could you tell me where the station is?",
      ],
      focus: "是否说出了目的地 station？",
      omission: {
        example: "Where is it?",
        reason: "没有上下文时，it 不能告诉路人你在找哪里。",
      },
      success: "路人知道目的地，可以给你指路。",
    },
    {
      id: "directions-guided-2",
      phraseId: "camp-directions-market-2",
      situation: "对方刚说车站在左边，你想确认。",
      partner: "It's on the left.",
      intent: "确认是不是在左边。",
      accepted: ["Is it on the left?", "On the left?"],
      focus: "是否明确复述 left 让对方确认？",
      omission: {
        example: "Is it near?",
        reason: "这问的是远近，没有确认左右方向。",
      },
      success: "路人可以确认左边，减少走错的可能。",
    },
  ],
  challenge: [
    {
      id: "directions-challenge-1",
      phraseId: "path-clarifying-speak-slowly",
      situation: "路人说得很快，你没有跟上指路信息。",
      partner: "Go straight past the shop, then turn right.",
      intent: "礼貌请对方说慢一点。",
      accepted: [
        "Could you speak slowly, please?",
        "Could you say that more slowly, please?",
      ],
      focus: "是否提出慢一点的请求，而不是直接结束对话？",
      omission: {
        example: "Thank you. Goodbye.",
        reason: "这会结束交流，仍没有获得能听懂的指路信息。",
      },
      success: "对方知道需要放慢语速。",
    },
    {
      id: "directions-challenge-2",
      phraseId: "expr-station",
      situation: "在社区散步时，你想找咖啡馆。",
      partner: "Are you looking for something?",
      intent: "询问咖啡馆在哪里。",
      accepted: ["Where is the cafe?", "Could you tell me where the cafe is?"],
      focus: "是否把目的地改为本轮要找的 cafe？",
      omission: {
        example: "Where is the station?",
        reason: "这句话问了另一个目的地。",
      },
      success: "路人可以指向咖啡馆。",
    },
  ],
  transfer: [
    {
      id: "directions-transfer-1",
      phraseId: "camp-directions-market-2",
      situation: "你找洗手间，对方说它在右边。",
      partner: "The bathroom is on your right.",
      intent: "确认洗手间是不是在右边。",
      accepted: ["Is it on the right?", "On the right?"],
      focus: "是否听到并确认了 right，而不是沿用左边？",
      omission: {
        example: "On the left?",
        reason: "这确认成了相反方向，需要重新听对方的话。",
      },
      success: "对方可以再次确认右边。",
    },
    {
      id: "directions-transfer-2",
      phraseId: "path-clarifying-speak-slowly",
      situation: "在车站听到一串站台说明，你需要对方放慢。",
      partner: "Platform two is downstairs, next to the ticket office.",
      intent: "请工作人员说慢一点。",
      accepted: [
        "Could you speak slowly, please?",
        "Could you say that more slowly, please?",
      ],
      focus: "是否明确请求放慢速度，给自己理解的机会？",
      omission: {
        example: "Platform two.",
        reason: "重复一个词还没有告诉对方你需要放慢。",
      },
      success: "工作人员可以放慢说明站台的位置。",
    },
    {
      id: "directions-transfer-3",
      phraseId: "expr-station",
      situation: "你在陌生街区准备坐火车回家。",
      partner: "Where are you trying to go?",
      intent: "询问车站在哪里。",
      accepted: [
        "Where is the station?",
        "Could you tell me where the station is?",
      ],
      focus: "是否问到 station 的具体位置？",
      omission: {
        example: "I want to go home.",
        reason: "这说明愿望，却没有问出车站在哪里。",
      },
      success: "路人可以指明车站位置。",
    },
  ],
};
