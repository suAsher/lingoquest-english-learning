import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "everyday-mission",
  version: 1,
  title: "把几件日常小事连起来",
  goal: "在一次出门中问路、点饮料并安排会面，遇到变化时继续交流。",
  prerequisites: [
    "corrections",
    "shopping",
    "appointments",
    "preferences",
    "help",
    "stories",
    "plans",
  ],
  expressions: [
    {
      phraseId: "expr-station",
      english: "Where is the station?",
      meaning: "车站在哪里？",
      tip: "复用问地点的句型，本单元会在不同任务之间切换。",
    },
    {
      phraseId: "expr-coffee",
      english: "I'd like a coffee, please.",
      meaning: "请给我一杯咖啡。",
      tip: "听完对方的话再决定如何回应；可把饮料换成已经学过的词。",
    },
    {
      phraseId: "practice-how-about-time",
      english: "How about four?",
      meaning: "四点怎么样？",
      tip: "原时间不合适时提出替代方案，不需要从头背完整对话。",
    },
  ],
  dialogue: [
    {
      speaker: "Lin",
      en: "Excuse me. Where is the station?",
      zh: "打扰一下，车站在哪里？",
    },
    {
      speaker: "路人",
      en: "It's on the left, next to the cafe.",
      zh: "它在左边，在咖啡馆旁边。",
    },
    {
      speaker: "店员",
      en: "Hello! What would you like?",
      zh: "你好！想要点什么？",
    },
    {
      speaker: "Lin",
      en: "I'd like a coffee, please.",
      zh: "请给我一杯咖啡。",
    },
    {
      speaker: "Alex",
      en: "I'm at the station. Can we meet at three?",
      zh: "我在车站，我们可以三点见吗？",
    },
    {
      speaker: "Lin",
      en: "Sorry, I'm busy at three. How about four?",
      zh: "抱歉，我三点有事。四点怎么样？",
    },
    {
      speaker: "Alex",
      en: "Four is good. See you at the cafe.",
      zh: "四点可以，咖啡馆见。",
    },
  ],
  listen: {
    prompt: "Alex 和林最后约在哪里、几点见？",
    options: ["四点在咖啡馆", "三点在车站", "四点在商店"],
    answer: "四点在咖啡馆",
    explanation:
      "前面问车站和点咖啡是不同任务。最后会面的信息是 four 和 at the cafe。",
  },
  guided: [
    {
      id: "everyday-mission-guided-1",
      phraseId: "expr-station",
      situation: "你准备去车站接朋友，先向路人问路。",
      partner: "Hello. Are you looking for somewhere?",
      intent: "询问车站在哪里。",
      accepted: [
        "Where is the station?",
        "Could you tell me where the station is?",
      ],
      focus: "是否在当前任务中明确目的地 station？",
      omission: {
        example: "I'd like a coffee.",
        reason: "这属于点饮料任务，当前对方在帮你指路。",
      },
      success: "路人可以先帮你找到车站。",
    },
    {
      id: "everyday-mission-guided-2",
      phraseId: "expr-coffee",
      situation: "到达附近的咖啡馆后，你决定点咖啡。",
      partner: "What can I get you?",
      intent: "礼貌提出要一杯咖啡。",
      accepted: [
        "I'd like a coffee, please.",
        "Could I have a coffee, please?",
      ],
      focus: "是否从问路切换到点单，回应当前店员？",
      omission: {
        example: "Where is the station?",
        reason: "这没有回应店员询问想要什么。",
      },
      success: "店员可以开始为你准备咖啡。",
    },
  ],
  challenge: [
    {
      id: "everyday-mission-challenge-1",
      phraseId: "practice-how-about-time",
      situation: "朋友提议三点见，但你只能四点到。",
      partner: "Can we meet at three?",
      intent: "说明三点不行，提议四点。",
      accepted: [
        "Sorry, I can't meet at three. How about four?",
        "Three doesn't work for me. Could we meet at four?",
      ],
      focus: "是否既说明原时间不行，又给出 four 的替代方案？",
      omission: {
        example: "Sorry, I can't.",
        reason: "对方知道你不能来，但还没有可以商量的新时间。",
      },
      success: "朋友可以考虑把见面时间改到四点。",
    },
    {
      id: "everyday-mission-challenge-2",
      phraseId: "expr-coffee",
      situation: "咖啡馆的咖啡售罄了，你决定改喝茶。",
      partner: "Sorry, we're out of coffee. We have tea.",
      intent: "接受变化，改要一杯茶。",
      accepted: [
        "I'd like a tea, please.",
        "Could I have a tea instead, please?",
      ],
      focus: "是否根据售罄信息改为 tea，而不是继续点咖啡？",
      omission: {
        example: "I'd like a coffee, please.",
        reason: "对方已说咖啡售罄，需要选择可提供的饮料。",
      },
      success: "店员可以改为准备茶。",
    },
  ],
  transfer: [
    {
      id: "everyday-mission-transfer-1",
      phraseId: "expr-station",
      situation: "在新街区，你先去咖啡馆等朋友。",
      partner: "Can I help you find something?",
      intent: "询问咖啡馆在哪里。",
      accepted: ["Where is the cafe?", "Could you tell me where the cafe is?"],
      focus: "是否依据这次目的地询问 cafe？",
      omission: {
        example: "Where is the station?",
        reason: "本次要去咖啡馆，旧任务的目的地不适用。",
      },
      success: "路人可以为你指出咖啡馆的位置。",
    },
    {
      id: "everyday-mission-transfer-2",
      phraseId: "practice-how-about-time",
      situation: "朋友四点赶不到，你五点也有空。",
      partner: "Sorry, I can't get there by four.",
      intent: "提出五点作为替代会面时间。",
      accepted: ["How about five?", "Would five work for you?"],
      focus: "是否听懂时间变动，并提出 five 的新选择？",
      omission: {
        example: "See you at four.",
        reason: "这忽略了对方四点无法到达的信息。",
      },
      success: "朋友可以确认五点的替代安排。",
    },
    {
      id: "everyday-mission-transfer-3",
      phraseId: "expr-coffee",
      situation: "在果汁吧，你听到原想要的茶已经卖完。",
      partner: "We don't have tea today, but we have juice.",
      intent: "改要一杯果汁，完成这次点单。",
      accepted: [
        "I'd like a juice, please.",
        "Could I have a juice instead, please?",
      ],
      focus: "是否利用对方提供的信息，把商品改为 juice？",
      omission: {
        example: "I'd like a tea.",
        reason: "重复已售罄的茶无法完成新的点单意图。",
      },
      success: "店员可以准备有供应的果汁。",
    },
  ],
};
