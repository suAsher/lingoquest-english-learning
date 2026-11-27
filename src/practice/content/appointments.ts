import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "appointments",
  version: 1,
  title: "约一个双方方便的时间",
  goal: "询问时间是否方便，不合适时提出新时间，并确认见面地点。",
  prerequisites: ["introductions", "directions"],
  expressions: [
    {
      phraseId: "practice-free-at",
      english: "Are you free at three?",
      meaning: "你三点有空吗？",
      tip: "Are you free at 后接时间；three 和 four 分别是三点和四点。",
    },
    {
      phraseId: "practice-how-about-time",
      english: "How about four?",
      meaning: "四点怎么样？",
      tip: "How about 后可接替代时间，帮双方找到合适安排。",
    },
    {
      phraseId: "practice-meet-at",
      english: "Let's meet at the cafe.",
      meaning: "我们在咖啡馆见吧。",
      tip: "Let's meet at 后接地点；确认时间以后还要说清在哪里见。",
    },
  ],
  dialogue: [
    {
      speaker: "Lin",
      en: "Are you free at three?",
      zh: "你三点有空吗？",
    },
    {
      speaker: "Alex",
      en: "Sorry, I'm busy at three.",
      zh: "抱歉，我三点有事。",
    },
    {
      speaker: "Lin",
      en: "How about four?",
      zh: "四点怎么样？",
    },
    {
      speaker: "Alex",
      en: "Four works for me.",
      zh: "我四点可以。",
    },
    {
      speaker: "Lin",
      en: "Let's meet at the cafe.",
      zh: "我们在咖啡馆见吧。",
    },
    {
      speaker: "Alex",
      en: "Great. See you there at four.",
      zh: "好，四点在那里见。",
    },
  ],
  listen: {
    prompt: "两人最后约在哪里、几点见？",
    options: ["四点在咖啡馆", "三点在咖啡馆", "四点在车站"],
    answer: "四点在咖啡馆",
    explanation: "三点被拒绝了，双方同意 four，随后确定在 the cafe 见。",
  },
  guided: [
    {
      id: "appointments-guided-1",
      phraseId: "practice-free-at",
      situation: "你想邀请朋友今天三点见面。",
      partner: "When would you like to meet?",
      intent: "问朋友三点有没有空。",
      accepted: ["Are you free at three?", "Are you available at three?"],
      focus: "是否用问题询问 three 这个时间是否方便？",
      omission: {
        example: "At three.",
        reason: "直接说时间可以提议，但本轮练习询问对方是否有空。",
      },
      success: "朋友可以说明三点是否方便。",
    },
    {
      id: "appointments-guided-2",
      phraseId: "practice-how-about-time",
      situation: "朋友三点不方便，你可以改为四点。",
      partner: "I'm busy at three.",
      intent: "提出四点作为替代时间。",
      accepted: ["How about four?", "Would four work for you?"],
      focus: "是否给出新的 four，而不是重复已经不行的三点？",
      omission: {
        example: "Okay.",
        reason: "接受信息后还没有提出可用的新时间。",
      },
      success: "朋友可以考虑四点的新安排。",
    },
  ],
  challenge: [
    {
      id: "appointments-challenge-1",
      phraseId: "practice-meet-at",
      situation: "双方已经同意四点，现在还需要确定地点。",
      partner: "Where shall we meet?",
      intent: "提议在咖啡馆见。",
      accepted: ["Let's meet at the cafe.", "How about meeting at the cafe?"],
      focus: "是否说出地点 cafe？",
      omission: {
        example: "At four.",
        reason: "这说的是时间，不能回答在哪里见。",
      },
      success: "双方可以把见面地点定在咖啡馆。",
    },
    {
      id: "appointments-challenge-2",
      phraseId: "practice-free-at",
      situation: "你想和同事明天两点碰面。",
      partner: "I'm free tomorrow afternoon.",
      intent: "询问明天两点是否有空。",
      accepted: [
        "Are you free at two tomorrow?",
        "Are you available at two tomorrow?",
      ],
      focus: "是否同时交代 two 和 tomorrow？",
      omission: {
        example: "Are you free?",
        reason: "问题缺少时间，无法确认这次安排。",
      },
      success: "同事可以确认明天两点的安排。",
    },
  ],
  transfer: [
    {
      id: "appointments-transfer-1",
      phraseId: "practice-how-about-time",
      situation: "同事明天两点有会，你能改成五点。",
      partner: "Two doesn't work for me.",
      intent: "提出五点作为替代时间。",
      accepted: ["How about five?", "Would five work for you?"],
      focus: "是否根据本轮可用时间提出 five？",
      omission: {
        example: "How about two?",
        reason: "两点已被拒绝，需要提出不同时间。",
      },
      success: "对方可以考虑五点见面。",
    },
    {
      id: "appointments-transfer-2",
      phraseId: "practice-meet-at",
      situation: "你们约好五点，打算在车站会合。",
      partner: "Where should I meet you?",
      intent: "提议在车站见。",
      accepted: [
        "Let's meet at the station.",
        "How about meeting at the station?",
      ],
      focus: "是否把新的见面地点 station 说清楚？",
      omission: {
        example: "See you at five.",
        reason: "这只确认时间，没有回答地点。",
      },
      success: "双方知道要去车站会合。",
    },
    {
      id: "appointments-transfer-3",
      phraseId: "practice-free-at",
      situation: "你想约同事明天下午五点喝茶。",
      partner: "Tomorrow afternoon could work.",
      intent: "问对方明天五点是否有空。",
      accepted: [
        "Are you free at five tomorrow?",
        "Are you available at five tomorrow?",
      ],
      focus: "是否给出 five 和 tomorrow，形成具体可确认的时间？",
      omission: {
        example: "Are you free tomorrow?",
        reason: "这只确认日期，仍没有说清几点。",
      },
      success: "同事可以确认明天五点的安排。",
    },
  ],
};
