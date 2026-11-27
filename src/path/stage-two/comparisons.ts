import { buildSentenceUnit } from "./build-unit";

export const comparisonsUnit = buildSentenceUnit({
  id: "comparisons",
  day: 19,
  title: "比较选项，说出你的理由",
  theme: "比较与选择",
  emoji: "🚲",
  goal: "用比较级、最高级和 than 比较出行选项，并根据需求说明选择理由。",
  words: [
    {
      key: "quiet",
      english: "quiet",
      meaning: "安静的",
      phonetic: "/ˈkwaɪət/",
      example: "This street is quiet in the morning.",
      translation: "这条街早晨很安静。",
    },
    {
      key: "route",
      english: "route",
      meaning: "路线",
      phonetic: "/ruːt/",
      example: "The river route takes thirty minutes.",
      translation: "沿河路线要走三十分钟。",
    },
    {
      key: "crowded",
      english: "crowded",
      meaning: "拥挤的",
      phonetic: "/ˈkraʊdɪd/",
      example: "The train is crowded after work.",
      translation: "下班后火车很拥挤。",
    },
    {
      key: "comfortable",
      english: "comfortable",
      meaning: "舒适的",
      phonetic: "/ˈkʌmftəbl/",
      example: "The bus seats are comfortable.",
      translation: "公交车座椅很舒适。",
    },
    {
      key: "quieter-route",
      english: "This route is quieter than the main road.",
      meaning: "这条路线比主路更安静。",
      phonetic: "/ðɪs ruːt ɪz ˈkwaɪətə ðən ðə meɪn rəʊd/",
      example: "This route is quieter than the main road in the morning.",
      translation: "这条路线早晨比主路更安静。",
    },
    {
      key: "fastest-train",
      english: "The train is the fastest option.",
      meaning: "火车是最快的选择。",
      phonetic: "/ðə treɪn ɪz ðə ˈfɑːstɪst ˈɒpʃən/",
      example: "The train is the fastest option, but it costs more.",
      translation: "火车是最快的选择，不过费用更高。",
    },
  ],
  slides: [
    {
      title: "比较两项：把比较对象说出来",
      body: "短形容词常加 -er 构成比较级，例如 shorter、quieter；较长的 comfortable 用 more comfortable。Than 后说明与谁比较。要按具体单词学习，不能给每个形容词都同时加 more 和 -er。",
      en: "The river path is quieter than the main road.",
      zh: "河边小路比主路更安静。",
      tip: "比较句可以谈不同维度：更快、更便宜、更舒适不一定是同一个选项。",
    },
    {
      title: "比较一组：找出某方面的最高程度",
      body: "在本课三个方案中说最快，用 the fastest option。长形容词的最高级可用 the most comfortable。最高级说明某一个维度的“最”，不自动说明整体最好。",
      en: "The train is the fastest, but the river path is quieter.",
      zh: "火车最快，但河边小路更安静。",
      tip: "先听清使用者最在意时间、价格还是安静，再给建议。",
    },
    {
      title: "短文：不着急时怎样选",
      body: "比较路线时同时关注时长与环境。Nia 不急着到达，而且想与朋友聊天，所以她没有选择最快的火车。",
      en: "The main road takes twenty minutes. The river path takes thirty minutes, but it is quieter. The train takes ten minutes and costs more. Nia chooses the river path because she has time to talk.",
      zh: "主路要二十分钟。河边小路要三十分钟，但更安静。火车要十分钟，费用更高。Nia 选择河边小路，因为她有时间聊天。",
      tip: "能用一句 because 说明选择原因，比只背比较级形式更重要。",
    },
  ],
  checks: [
    {
      type: "choice",
      prompt: "比较两只箱子的大小，选择正确形式。",
      english: "The blue box is ____ than the red one.",
      translation: "蓝箱子比红箱子大。",
      options: ["bigger", "biggest", "more bigger"],
      answer: "bigger",
      explanation:
        "比较两个对象用 bigger；不要叠加 more bigger，biggest 则用于一组中的最大程度。",
    },
    {
      type: "listen",
      prompt: "听路线比较：哪一种最快？",
      english:
        "The bus takes forty minutes. The train takes fifteen, and walking takes an hour.",
      translation: "公交车要四十分钟，火车要十五分钟，步行要一小时。",
      options: ["The bus.", "The train.", "Walking."],
      answer: "The train.",
      explanation: "十五分钟是三个时长中最短的，所以火车是最快的选择。",
    },
    {
      type: "build",
      prompt: "把安静程度的比较说完整",
      english: "This park is quieter than the square.",
      translation: "这个公园比广场更安静。",
      options: ["This", "park", "is", "quieter", "than", "the", "square."],
      answer: "This park is quieter than the square.",
      explanation:
        "Quieter 表达更安静，than the square 明确比较对象，而不是只说一个孤立的形容词。",
    },
    {
      type: "choice",
      prompt: "根据短文，Nia 为什么选河边小路？",
      english: "She has time and wants a quiet place to talk.",
      translation: "她时间充裕，想找个安静的地方聊天。",
      options: [
        "It is quieter, and she is not in a hurry.",
        "It is the fastest route.",
        "The train is free.",
      ],
      answer: "It is quieter, and she is not in a hurry.",
      explanation:
        "河边路线不是最快的；Nia 的需求是安静聊天，选择要结合需求而不是只看时间。",
    },
    {
      type: "choice",
      prompt: "在三张椅子中说“这张最舒适”，选择正确形式。",
      english: "This is ____ chair of the three.",
      translation: "这是三张椅子中最舒适的一张。",
      options: [
        "the most comfortable",
        "more comfortable than",
        "comfortabler",
      ],
      answer: "the most comfortable",
      explanation:
        "Comfortable 的最高级用 the most comfortable；of the three 表明比较的是一组。",
    },
    {
      type: "build",
      prompt: "用 but 把速度与费用放在一起比较",
      english: "The train is faster but more expensive.",
      translation: "火车更快，但更贵。",
      options: ["The", "train", "is", "faster", "but", "more", "expensive."],
      answer: "The train is faster but more expensive.",
      explanation:
        "Faster 是 fast 的比较级，expensive 用 more expensive；but 连接两个不同方向的比较信息。",
    },
  ],
  scenario: {
    title: "一起选一条去市场的路",
    subtitle:
      "角色卡：主路20分钟，河边路线30分钟，火车10分钟但更贵。你时间充裕，想和朋友安静聊天，所以选河边路线。",
    location: "社区出行路线图前",
    steps: [
      {
        character: "Owen · 朋友",
        line: "Which way would you like to take?",
        translation: "你想走哪条路？",
        prompt: "按角色卡选择河边路线。",
        options: [
          {
            text: "I'd like to take the river path.",
            correct: true,
            reply: "Good idea. We can walk side by side there.",
            explanation: "角色卡的目标是安静聊天，因此选择 river path。",
          },
          {
            text: "We must take the main road because it is quietest.",
            correct: false,
            reply: "The main road has the most traffic, doesn't it?",
            explanation: "主路并不是这里最安静的选择，理由与已知信息不符。",
          },
          {
            text: "I want to go yesterday.",
            correct: false,
            reply: "We are choosing a route for today.",
            explanation: "Yesterday 无法表达今天的路线选择。",
          },
        ],
      },
      {
        character: "Owen · 朋友",
        line: "Is the river path faster than the main road?",
        translation: "河边路线比主路更快吗？",
        prompt: "说明河边要30分钟，主路只要20分钟。",
        options: [
          {
            text: "No, it takes longer than the main road.",
            correct: true,
            reply: "We have time, so that is fine.",
            explanation:
              "30分钟长于20分钟，所以应否定 faster，用 takes longer 说明。",
          },
          {
            text: "Yes, it only takes five minutes.",
            correct: false,
            reply: "The sign says thirty minutes for the river path.",
            explanation: "角色卡给出的是30分钟，不能改成5分钟。",
          },
          {
            text: "The river is full of water.",
            correct: false,
            reply: "I was asking about the journey time.",
            explanation: "河水信息没有回答路线耗时的比较。",
          },
        ],
      },
      {
        character: "Owen · 朋友",
        line: "Then why do you prefer that route?",
        translation: "那你为什么更喜欢那条路线？",
        prompt: "用 quieter than 比较它与主路。",
        options: [
          {
            text: "This route is quieter than the main road.",
            correct: true,
            reply: "That will make our conversation easier.",
            explanation: "明确指出安静这个维度，并用 than 说明比较对象。",
          },
          {
            text: "This route is quicker than the train.",
            correct: false,
            reply: "The train only takes ten minutes.",
            explanation: "30分钟的河边路线不比10分钟的火车更快。",
          },
          {
            text: "I cannot hear any words at all.",
            correct: false,
            reply: "I mean why you want to choose the river path.",
            explanation: "这句没有提供路线选择的比较理由。",
          },
        ],
        acceptedAnswers: [
          "This route is quieter than the main road.",
          "The river path is quieter than the main road.",
          "It is quieter than the main road.",
        ],
      },
      {
        character: "Owen · 朋友",
        line: "Which option is fastest if we are in a hurry another day?",
        translation: "如果改天赶时间，哪种选择最快？",
        prompt: "按三个时长指出最快的是火车。",
        options: [
          {
            text: "The train is the fastest option.",
            correct: true,
            reply: "I will remember that for a busy day.",
            explanation: "三项中火车10分钟最短，所以是 the fastest option。",
          },
          {
            text: "The river path is the fastest option.",
            correct: false,
            reply: "It actually takes the longest of these three.",
            explanation: "河边路线30分钟，是三项中耗时最长的一项。",
          },
          {
            text: "Every option takes the same time.",
            correct: false,
            reply: "The map gives three different journey times.",
            explanation: "10、20、30分钟不同，不能说耗时相同。",
          },
        ],
        acceptedAnswers: [
          "The train is the fastest option.",
          "The train is the fastest.",
          "Taking the train is the fastest option.",
        ],
      },
    ],
  },
  speaking: {
    prompt:
      "比较你熟悉的两到三个选项，可以是通勤方式、餐馆或学习地点。说出两个比较维度，再说明自己的选择与理由。",
    modelAnswer:
      "The library is quieter than the café, but the café is closer to my home. My room is the cheapest option. Today I will study at the library because I need a quiet place to read.",
    translation:
      "图书馆比咖啡馆安静，但咖啡馆离家更近。我的房间是最省钱的选择。今天我会在图书馆学习，因为我需要一个安静的地方阅读。",
    checklist: [
      "用 than 明确比较了两个对象。",
      "用了至少两项具体比较信息。",
      "说明了自己的需求与选择理由。",
    ],
    seconds: 60,
  },
  study: {
    title: "The slower way · 慢一点的那条路",
    paragraphs: [
      {
        en: "Nia and Owen want to visit the weekend market. The main road takes twenty minutes, but it is noisy. A path beside the river takes thirty minutes and is much quieter.",
        zh: "Nia 和 Owen 想去周末市场。主路要走二十分钟，不过很吵。河边的小路要三十分钟，但安静得多。",
      },
      {
        en: "The train is the fastest option at ten minutes. It is also more expensive than walking. Owen asks whether they should save time or save money today.",
        zh: "火车是最快的选择，只要十分钟。它也比步行更贵。Owen 问今天应该节省时间还是节省钱。",
      },
      {
        en: "Nia is not in a hurry. She chooses the river path because she wants time to talk. The friends agree that the fastest choice is not always their favourite.",
        zh: "Nia 并不赶时间。她选择河边小路，因为她想留出聊天的时间。两位朋友都觉得，最快的选择并不总是他们最喜欢的。",
      },
    ],
    grammar: [
      {
        title: "比较级：-er 或 more",
        explanation:
          "Quiet 的比较级可用 quieter，expensive 用 more expensive。Than 后说明另一个比较对象；学习时把形式与具体单词搭配记住。",
        examples: [
          {
            en: "The river path is quieter than the main road.",
            zh: "河边小路比主路更安静。",
          },
          {
            en: "The train is more expensive than walking.",
            zh: "坐火车比步行更贵。",
          },
        ],
        contrast: {
          wrong: "The river path is more quieter.",
          correct: "The river path is quieter.",
          reason:
            "Quieter 已经是比较级，本课不再额外加 more；同样不要把更长的 expensive 机械变成 expensiver。",
        },
      },
      {
        title: "最高级：一组中的“最”",
        explanation:
          "比较三个或更多选项中的最高程度时，这里用 the fastest。长形容词可用 the most comfortable；最高级说的是一个维度，不等于整体最适合。",
        examples: [
          {
            en: "The train is the fastest option of the three.",
            zh: "火车是这三种选择中最快的。",
          },
          {
            en: "This bus has the most comfortable seats.",
            zh: "这辆公交车的座椅最舒适。",
          },
        ],
        contrast: {
          wrong: "The train is the most fastest option.",
          correct: "The train is the fastest option.",
          reason:
            "Fastest 已经表达最高程度，不能再与 most 重复叠加；通常还需要冠词 the。",
        },
      },
    ],
    retellCues: [
      "A market and three travel options",
      "Twenty minutes: the noisy main road",
      "Thirty minutes by the river; ten by train",
      "Nia's needs and her final choice",
    ],
    transferPrompt:
      "换成你正在考虑的两个或三个选项，用两项真实差异作比较；最后说明为什么某个选择最适合你今天的需求。",
  },
});
