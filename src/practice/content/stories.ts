import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "stories",
  version: 1,
  title: "讲清刚刚发生的一件事",
  goal: "用简单过去式说一件事，再交代先后顺序和结果。",
  prerequisites: ["routines", "preferences"],
  expressions: [
    {
      phraseId: "practice-went-to",
      english: "I went to the park.",
      meaning: "我去了公园。",
      tip: "Went 是 go 的过去式；讲昨天或刚刚发生的事情时使用。",
    },
    {
      phraseId: "practice-then-called",
      english: "Then I called a friend.",
      meaning: "然后我给一个朋友打了电话。",
      tip: "Then 帮你连接先后顺序；called 是 call 的过去式。",
    },
    {
      phraseId: "path-storytelling-end-well",
      english: "In the end, everything was fine.",
      meaning: "最后，一切都很好。",
      tip: "In the end 引出结果；先说发生了什么，再交代最后怎么样。",
    },
  ],
  dialogue: [
    {
      speaker: "Alex",
      en: "What did you do yesterday?",
      zh: "你昨天做了什么？",
    },
    {
      speaker: "Lin",
      en: "I went to the park.",
      zh: "我去了公园。",
    },
    {
      speaker: "Alex",
      en: "What happened next?",
      zh: "接着发生了什么？",
    },
    {
      speaker: "Lin",
      en: "It started to rain. Then I called a friend.",
      zh: "开始下雨了。然后我给一个朋友打了电话。",
    },
    {
      speaker: "Alex",
      en: "Did your friend help?",
      zh: "朋友帮到你了吗？",
    },
    {
      speaker: "Lin",
      en: "Yes. In the end, everything was fine.",
      zh: "是的，最后一切都很好。",
    },
  ],
  listen: {
    prompt: "下雨之后，林做了什么？",
    options: ["给朋友打电话", "先去上班", "去买咖啡"],
    answer: "给朋友打电话",
    explanation: "Then I called a friend 紧接下雨之后，表明这是接下来做的事。",
  },
  guided: [
    {
      id: "stories-guided-1",
      phraseId: "practice-went-to",
      situation: "朋友问你昨天去了哪里。本轮角色去了公园。",
      partner: "What did you do yesterday?",
      intent: "说你昨天去了公园。",
      accepted: ["I went to the park.", "I went to the park yesterday."],
      focus: "是否使用过去式 went，说明已经发生的事情？",
      omission: {
        example: "I go to the park.",
        reason: "这是一般现在时，通常描述习惯，未清楚表达昨天。",
      },
      success: "朋友知道了故事开始的地点。",
    },
    {
      id: "stories-guided-2",
      phraseId: "practice-then-called",
      situation: "你刚说在公园遇到下雨，接着打电话给朋友。",
      partner: "What did you do next?",
      intent: "说接着给一个朋友打了电话。",
      accepted: ["Then I called a friend.", "Next, I called a friend."],
      focus: "是否用顺序词并说出 called a friend？",
      omission: {
        example: "My friend.",
        reason: "只有人物，没有讲出接下来发生的动作。",
      },
      success: "朋友知道了你之后采取的行动。",
    },
  ],
  challenge: [
    {
      id: "stories-challenge-1",
      phraseId: "path-storytelling-end-well",
      situation: "你已解释朋友接你回家，对方关心结果。",
      partner: "Was everything okay in the end?",
      intent: "告诉对方最后一切都好。",
      accepted: [
        "In the end, everything was fine.",
        "Yes, everything was fine in the end.",
      ],
      focus: "是否明确交代最终结果，而不是重新开始故事？",
      omission: {
        example: "It rained.",
        reason: "这只重复事件，没有回答最后是否顺利。",
      },
      success: "听者知道故事最后顺利结束。",
    },
    {
      id: "stories-challenge-2",
      phraseId: "practice-went-to",
      situation: "同事问你昨天做了什么，本轮你去了市场。",
      partner: "How did you spend yesterday morning?",
      intent: "说明你昨天上午去了市场。",
      accepted: [
        "I went to the market.",
        "I went to the market yesterday morning.",
      ],
      focus: "是否把地点换成 market，并使用 went？",
      omission: {
        example: "I'm going to the market.",
        reason: "这是未来计划，不是昨天已经做过的事。",
      },
      success: "同事知道了你昨天上午的活动。",
    },
  ],
  transfer: [
    {
      id: "stories-transfer-1",
      phraseId: "practice-then-called",
      situation: "你买完东西发现忘带钥匙，随后给朋友打电话。",
      partner: "What happened after you got home?",
      intent: "说接着给一个朋友打了电话。",
      accepted: ["Then I called a friend.", "Next, I called a friend."],
      focus: "是否说明后续动作和先后顺序？",
      omission: {
        example: "I call my friend every day.",
        reason: "这是日常习惯，没有描述这次的后续行动。",
      },
      success: "听者能接着理解事情如何发展。",
    },
    {
      id: "stories-transfer-2",
      phraseId: "path-storytelling-end-well",
      situation: "朋友送来了备用钥匙，对方问问题解决了吗。",
      partner: "Did it work out?",
      intent: "告诉对方最后一切都好。",
      accepted: [
        "In the end, everything was fine.",
        "Yes, everything was fine in the end.",
      ],
      focus: "是否回答最终结果，使用过去时 was？",
      omission: {
        example: "Maybe tomorrow.",
        reason: "这没有回答已经发生的事情如何结束。",
      },
      success: "听者知道问题最后已解决。",
    },
    {
      id: "stories-transfer-3",
      phraseId: "practice-went-to",
      situation: "邻居问昨天的行程，本轮角色昨天去了车站。",
      partner: "Where did you go yesterday?",
      intent: "告诉邻居你昨天去了车站。",
      accepted: ["I went to the station.", "I went to the station yesterday."],
      focus: "是否用 went 描述昨天，并给出 station？",
      omission: {
        example: "I go to the station.",
        reason: "一般现在时没有清楚表达昨天的行程。",
      },
      success: "邻居知道了你昨天去的地方。",
    },
  ],
};
