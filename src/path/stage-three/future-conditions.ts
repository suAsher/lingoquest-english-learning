import { buildUnit, question, turn, word } from "./build-unit";

export const futureConditionsUnit = buildUnit({
  id: "future-conditions",
  day: 23,
  title: "给计划准备一个如果",
  theme: "真实未来条件句",
  emoji: "☔",
  location: "社区野餐备用计划",
  goal: "用 if + 现在时、will + 动词原形说明可能的未来条件与应对。",
  words: [
    word(
      "forecast",
      "天气预报；预测",
      "/ˈfɔːkɑːst/",
      "The forecast says it may rain tomorrow.",
      "天气预报说明天可能下雨。",
    ),
    word(
      "backup",
      "备用的；后备方案",
      "/ˈbækʌp/",
      "We need a backup plan.",
      "我们需要一个备用计划。",
    ),
    word(
      "shelter",
      "遮蔽处；避雨处",
      "/ˈʃeltə/",
      "There is a shelter beside the playground.",
      "操场旁有一个避雨处。",
    ),
    word(
      "confirm",
      "确认",
      "/kənˈfɜːm/",
      "Please confirm the plan before ten.",
      "请在十点前确认计划。",
    ),
    word(
      "If it rains, we will meet at the café.",
      "如果下雨，我们就在咖啡馆见。",
      "",
      "If it rains, we will meet at the café.",
      "如果下雨，我们就在咖啡馆见。",
      true,
    ),
    word(
      "We will go outside if the weather improves.",
      "如果天气转好，我们就到外面去。",
      "",
      "We will go outside if the weather improves.",
      "如果天气转好，我们就到外面去。",
      true,
    ),
  ],
  slides: [
    {
      title: "把可能条件与应对连起来",
      body: "讨论可能发生的未来情况：if 从句使用现在时，结果句常用 will + 动词原形。这种表达不是说事情已经确定。",
      en: "If it rains, we will meet at the café.",
      zh: "如果下雨，我们就在咖啡馆见。",
      tip: "这里 if 后用 rains，而不是 will rain。",
    },
    {
      title: "先说结果也可以",
      body: "结果句可以在前。If 从句在前时，通常用逗号隔开；放在后面时通常不加这个逗号。",
      en: "We will go outside if the weather improves.",
      zh: "如果天气转好，我们就到外面去。",
      tip: "不要只说 If it rains… 却让对方猜结果。",
    },
    {
      title: "说明行动和确认时间",
      body: "精读里区分坏天气的备用地点、天气好转后的安排与通知时间。条件句要帮助对方做决定。",
      en: "If the café is full, we will use the community room.",
      zh: "如果咖啡馆满座，我们就使用社区活动室。",
      tip: "第二个备用方案也可以用同样的句型。",
    },
  ],
  checks: [
    question(
      "choice",
      "如果明天下雨，就坐公交。选正确句子。",
      "Choose a possible future condition.",
      "选择可能的未来条件与结果。",
      [
        "If it will rain, we go by bus yesterday.",
        "If it rains, we will take the bus.",
        "If it raining, we took the bus.",
      ],
      "If it rains, we will take the bus.",
      "If 从句用 rains，未来应对用 will take。",
    ),
    question(
      "listen",
      "听计划：下雨时在哪里见？",
      "If it rains, we will meet at the café.",
      "如果下雨，我们就在咖啡馆见。",
      ["咖啡馆", "山顶", "机场"],
      "咖啡馆",
      "听到 if it rains 后继续听结果句中的地点。",
    ),
    question(
      "build",
      "拼出备用计划",
      "If it rains, we will meet at the café.",
      "如果下雨，我们就在咖啡馆见。",
      ["If", "it", "rains,", "we", "will", "meet", "at", "the", "café."],
      "If it rains, we will meet at the café.",
      "条件在前，用逗号连接结果。",
    ),
    question(
      "choice",
      "精读课文里，咖啡馆满座后怎么办？",
      "What will they do if the café is full?",
      "如果咖啡馆满座，他们会怎么办？",
      ["使用社区活动室", "不通知任何人就取消", "到河里等候"],
      "使用社区活动室",
      "Maya 已经询问社区活动室是否可用，作为另一种备用方案。",
    ),
    question(
      "choice",
      "换场景：早点完成工作就打电话。",
      "Choose the sentence that links condition and action.",
      "选择把条件和行动连起来的句子。",
      [
        "If I finish early, I will call you.",
        "If I will finish early, I called you.",
        "If I finished yesterday, I call now tomorrow.",
      ],
      "If I finish early, I will call you.",
      "可能的未来条件使用 finish，应对使用 will call。",
    ),
    question(
      "build",
      "先说结果，再补条件",
      "We will go outside if the weather improves.",
      "如果天气转好，我们就到外面去。",
      ["We", "will", "go", "outside", "if", "the", "weather", "improves."],
      "We will go outside if the weather improves.",
      "If 从句放在后面，结果和条件仍保持同样关系。",
    ),
  ],
  steps: [
    turn(
      "What will we do if it rains?",
      "如果下雨，我们怎么办？",
      "角色卡：下雨就在咖啡馆见。",
      "If it rains, we will meet at the café.",
      "Good. We can still talk there.",
      "句子同时说明条件与结果。",
      [
        ["We met there yesterday.", "这句说过去，没有说明下雨时的应对。"],
        ["If it will rain, we met there.", "这里的条件和结果时态不匹配。"],
      ],
    ),
    turn(
      "And if the café is full?",
      "如果咖啡馆满座呢？",
      "角色卡：使用社区活动室。",
      "We will use the community room.",
      "That gives us another option.",
      "对方已说出条件，回应可直接给结果。",
      [
        ["We will stand in the river.", "不是角色卡给定的安全备用地点。"],
        ["It was sunny last week.", "没有回应满座时的方案。"],
      ],
    ),
    turn(
      "What if the weather improves?",
      "如果天气转好呢？",
      "角色卡：天气转好就到外面去。输入 We will go outside if the weather improves.。",
      "We will go outside if the weather improves.",
      "Then we can enjoy the park too.",
      "结果先说，if 后用 improves。",
      [
        ["We go outside if it will improved.", "Will improved 的形式不正确。"],
        ["We stayed home yesterday.", "没有回应未来条件。"],
      ],
      [
        "We will go outside if the weather improves.",
        "If the weather improves, we will go outside.",
      ],
    ),
    turn(
      "When will you confirm the plan?",
      "你什么时候确认计划？",
      "角色卡：十点前发消息。输入 I will send a message before ten.。",
      "I will send a message before ten.",
      "Thanks. I will check my phone.",
      "明确行动与时间，帮助大家安排。",
      [
        ["I sent a message last year.", "没有给出这次计划的确认时间。"],
        ["I never need to confirm anything.", "与需要通知大家的任务不符。"],
      ],
      ["I will send a message before ten.", "I'll send a message before ten."],
    ),
  ],
  study: {
    title: "A Picnic with Two Plans",
    paragraphs: [
      {
        en: "Maya is organising a picnic for her neighbours on Saturday. The forecast says the morning may be wet, so she writes a clear message instead of cancelling immediately.",
        zh: "Maya 正在为邻居们组织周六的野餐。天气预报说早上可能下雨，所以她写了一条清楚的消息，而不是立刻取消活动。",
      },
      {
        en: "If it rains, they will meet at a café beside the park. Everyone can bring a small game. If the café is full, they will use the community room.",
        zh: "如果下雨，他们就在公园旁的咖啡馆见。每个人都可以带一个小游戏。如果咖啡馆满座，他们就使用社区活动室。",
      },
      {
        en: "Maya has already asked about the room. It has enough chairs and a kitchen. If the weather improves after lunch, the group will walk outside and share their food.",
        zh: "Maya 已经询问过活动室的情况。那里有足够的椅子和一间厨房。如果午饭后天气转好，大家就到外面散步，分享食物。",
      },
      {
        en: "She will send a final message before ten on Saturday. Her neighbours appreciate having choices. A backup plan does not promise perfect weather, but it helps everyone feel prepared.",
        zh: "她会在周六十点前发送最后的消息。邻居们很高兴有不同选择。备用计划不能保证好天气，但能让大家感到准备充分。",
      },
    ],
    grammar: [
      {
        title: "真实未来条件：if + 现在时",
        explanation:
          "描述可能发生的未来条件时，这组基础句型的 if 从句用现在时。",
        examples: [
          {
            en: "If it rains, we will stay inside.",
            zh: "如果下雨，我们就待在室内。",
          },
          {
            en: "If she arrives early, she will help us.",
            zh: "如果她早到，她就会帮助我们。",
          },
        ],
        contrast: {
          wrong: "If it will rain, we will stay inside.",
          correct: "If it rains, we will stay inside.",
          reason: "这里不是在 if 从句里再加 will，而是用 rains 表达未来条件。",
        },
      },
      {
        title: "结果：will + 动词原形",
        explanation:
          "结果句中的 will 后接动词原形；if 从句也可以放到结果后面。",
        examples: [
          {
            en: "We will use the room if the café is full.",
            zh: "如果咖啡馆满座，我们就使用活动室。",
          },
          {
            en: "I will call you if the plan changes.",
            zh: "如果计划改变，我就给你打电话。",
          },
        ],
        contrast: {
          wrong: "We will goes outside if it is sunny.",
          correct: "We will go outside if it is sunny.",
          reason: "Will 后需要原形 go，不加第三人称的 -s。",
        },
      },
    ],
    retellCues: [
      "Saturday's picnic and uncertain weather",
      "The café and the community room",
      "An outdoor option after lunch",
      "The final message and the value of a backup plan",
    ],
    transferPrompt:
      "设计一次周末出行：至少给出两种可能条件、相应行动和最后确认时间。",
  },
  speaking: {
    prompt:
      "为一次真实或虚构的出行准备备用计划。用至少两句 if 条件句说明变化与应对，再告诉同伴何时确认。",
    modelAnswer:
      "We are planning a bike ride on Sunday. If it rains, we will visit the science museum instead. If the museum is full, we will have lunch near the station and play a game. We will ride along the river if the weather improves. I will check the forecast and send a message before nine. Which option would you prefer?",
    translation:
      "我们计划周日骑车。如果下雨，我们就改去科学博物馆。如果博物馆满员，我们就在车站附近吃午饭、玩游戏。如果天气转好，我们就沿河骑车。我会查看预报，并在九点前发消息。你更喜欢哪种方案？",
    checklist: [
      "我给出了至少两个可能条件与结果。",
      "我在 if 从句中使用现在时、结果句中使用 will + 原形。",
      "我说明确认时间，并邀请对方回应。",
    ],
    seconds: 90,
  },
});
