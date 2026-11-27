import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "routines",
  version: 1,
  title: "聊聊你平常的一天",
  goal: "说明自己通常做什么、几点做，并向对方询问频率或时间。",
  prerequisites: ["appointments"],
  expressions: [
    {
      phraseId: "path-routine-get-up",
      english: "I get up at seven.",
      meaning: "我七点起床。",
      tip: "日常习惯用一般现在时；at 后接时间，get up 表示起床。",
    },
    {
      phraseId: "practice-usually-walk",
      english: "I usually walk to work.",
      meaning: "我通常走路上班。",
      tip: "Usually 表示通常；walk to work 表示走路上班，可换成熟悉的动作。",
    },
    {
      phraseId: "practice-how-often",
      english: "How often do you exercise?",
      meaning: "你多久锻炼一次？",
      tip: "How often 问频率，every day 是每天，twice a week 是每周两次。",
    },
  ],
  dialogue: [
    {
      speaker: "Alex",
      en: "What time do you get up?",
      zh: "你几点起床？",
    },
    {
      speaker: "Lin",
      en: "I get up at seven.",
      zh: "我七点起床。",
    },
    {
      speaker: "Alex",
      en: "How do you get to work?",
      zh: "你怎么去上班？",
    },
    {
      speaker: "Lin",
      en: "I usually walk to work.",
      zh: "我通常走路上班。",
    },
    {
      speaker: "Alex",
      en: "That's a good habit.",
      zh: "这是个好习惯。",
    },
    {
      speaker: "Lin",
      en: "How often do you exercise?",
      zh: "你多久锻炼一次？",
    },
    {
      speaker: "Alex",
      en: "Twice a week.",
      zh: "每周两次。",
    },
  ],
  listen: {
    prompt: "Alex 多久锻炼一次？",
    options: ["每周两次", "每天", "七点"],
    answer: "每周两次",
    explanation:
      "Twice a week 指每周两次；seven 是林的起床时间，不能用来回答频率。",
  },
  guided: [
    {
      id: "routines-guided-1",
      phraseId: "path-routine-get-up",
      situation: "朋友想知道你通常几点起床。本轮角色七点起床。",
      partner: "What time do you get up?",
      intent: "告诉对方你七点起床。",
      accepted: ["I get up at seven.", "I usually get up at seven."],
      focus: "是否同时说出起床动作和 seven 这个时间？",
      omission: {
        example: "In the morning.",
        reason: "早上范围太宽，还没有说清几点。",
      },
      success: "朋友知道了你的起床时间。",
    },
    {
      id: "routines-guided-2",
      phraseId: "practice-usually-walk",
      situation: "本轮角色通常步行去上班。",
      partner: "How do you get to work?",
      intent: "告诉对方你通常走路上班。",
      accepted: ["I usually walk to work.", "I walk to work most days."],
      focus: "是否说出 walk to work，而不只是说去上班？",
      omission: {
        example: "I go to work.",
        reason: "这没有说明用什么方式去上班。",
      },
      success: "朋友知道了你的日常通勤方式。",
    },
  ],
  challenge: [
    {
      id: "routines-challenge-1",
      phraseId: "practice-how-often",
      situation: "对方提到喜欢运动，你想了解频率。",
      partner: "I like exercising.",
      intent: "问对方多久锻炼一次。",
      accepted: [
        "How often do you exercise?",
        "How many times a week do you exercise?",
      ],
      focus: "是否询问频率，而不是只问喜不喜欢？",
      omission: {
        example: "Do you like exercise?",
        reason: "对方已表达喜欢，本轮需要了解多久一次。",
      },
      success: "对方可以说明锻炼的频率。",
    },
    {
      id: "routines-challenge-2",
      phraseId: "path-routine-get-up",
      situation: "同事问你吃早餐的时间。本轮角色八点吃早餐。",
      partner: "When do you have breakfast?",
      intent: "告诉同事你八点吃早餐。",
      accepted: [
        "I have breakfast at eight.",
        "I usually have breakfast at eight.",
      ],
      focus: "是否把动作换成 have breakfast，并给出 eight？",
      omission: {
        example: "I get up at eight.",
        reason: "这回答了起床时间，没有回答早餐。",
      },
      success: "同事知道你通常八点吃早餐。",
    },
  ],
  transfer: [
    {
      id: "routines-transfer-1",
      phraseId: "practice-usually-walk",
      situation: "周末散步时，你向朋友介绍平常的通勤习惯。",
      partner: "Do you usually take the bus to work?",
      intent: "说明你通常走路上班。",
      accepted: ["No, I usually walk to work.", "I usually walk to work."],
      focus: "是否回应了问题，并说明实际习惯 walk？",
      omission: {
        example: "Yes.",
        reason: "这与本轮要表达的步行习惯不同。",
      },
      success: "朋友知道你平常步行通勤。",
    },
    {
      id: "routines-transfer-2",
      phraseId: "practice-how-often",
      situation: "同事说他喜欢做饭，你想继续聊。",
      partner: "I really like cooking.",
      intent: "询问对方多久做一次饭。",
      accepted: [
        "How often do you cook?",
        "How many times a week do you cook?",
      ],
      focus: "是否用频率问题并把动作换成 cook？",
      omission: {
        example: "What do you cook?",
        reason: "这问做什么菜，本轮要问做饭频率。",
      },
      success: "对方可以介绍做饭的频率。",
    },
    {
      id: "routines-transfer-3",
      phraseId: "path-routine-get-up",
      situation: "聊天时朋友问你几点开始工作，本轮角色九点开始。",
      partner: "What time do you start work?",
      intent: "告诉朋友你九点开始工作。",
      accepted: ["I start work at nine.", "I usually start work at nine."],
      focus: "是否回答 start work 的时间 nine，而非起床时间？",
      omission: {
        example: "I get up at nine.",
        reason: "起床和开始工作是不同动作，需要回应当前问题。",
      },
      success: "朋友知道你日常开始工作的时间。",
    },
  ],
};
