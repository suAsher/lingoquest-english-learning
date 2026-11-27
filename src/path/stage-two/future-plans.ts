import { buildSentenceUnit } from "./build-unit";

export const futurePlansUnit = buildSentenceUnit({
  id: "future-plans",
  day: 18,
  title: "安排计划，也接住临时决定",
  theme: "未来安排",
  emoji: "📚",
  goal: "用 be going to 介绍已有计划，用 will 回应临时决定或主动帮忙。",
  words: [
    {
      key: "volunteer",
      english: "volunteer",
      meaning: "做志愿者；自愿帮忙",
      phonetic: "/ˌvɒlənˈtɪə/",
      example: "I will volunteer at the book swap.",
      translation: "我会在图书交换活动中做志愿者。",
    },
    {
      key: "label",
      english: "label",
      meaning: "标签",
      phonetic: "/ˈleɪbəl/",
      example: "Please write a label for each box.",
      translation: "请给每个箱子写一个标签。",
    },
    {
      key: "prepare",
      english: "prepare",
      meaning: "准备",
      phonetic: "/prɪˈpeə/",
      example: "We are going to prepare the tables tonight.",
      translation: "我们打算今晚布置桌子。",
    },
    {
      key: "invite",
      english: "invite",
      meaning: "邀请",
      phonetic: "/ɪnˈvaɪt/",
      example: "I am going to invite my neighbours.",
      translation: "我打算邀请我的邻居们。",
    },
    {
      key: "book-plan",
      english: "We are going to exchange books.",
      meaning: "我们打算交换图书。",
      phonetic: "/wi ə ˈɡəʊɪŋ tə ɪksˈtʃeɪndʒ bʊks/",
      example: "We are going to exchange books at the library.",
      translation: "我们打算在图书馆交换图书。",
    },
    {
      key: "bring-labels",
      english: "I'll bring some labels.",
      meaning: "我来带一些标签。",
      phonetic: "/aɪl brɪŋ səm ˈleɪbəlz/",
      example: "I'll bring some labels for the boxes.",
      translation: "我来给这些箱子带一些标签。",
    },
  ],
  slides: [
    {
      title: "先说已经想好的安排",
      body: "本课用 be going to + 动词原形表达已打算做的事。根据主语选择 am/is/are，再保留 going to：I am going to help；we are going to exchange books。",
      en: "We are going to hold a book swap on Saturday.",
      zh: "我们打算周六办一场图书交换活动。",
      tip: "把活动、时间和地点说清楚，比只说“我要去”更有助于沟通。",
    },
    {
      title: "听到缺什么，主动接一句",
      body: "在本课对话里，will 用于当场决定和主动帮忙，例如听说缺标签后说 I'll bring some labels。Will 也有预测等用法；这里先练计划与现场回应的对比。",
      en: "We need labels. I'll bring some from home.",
      zh: "我们需要标签。我从家里带一些来。",
      tip: "I'll 是 I will 的缩写；will 后直接用 bring，不加 to。",
    },
    {
      title: "短文：准备一场图书交换",
      body: "注意哪些安排在谈话前已确定，哪件事是看到需要后才主动承担。不要只找未来时间词，也要读说话前后的原因。",
      en: "The library is going to hold a book swap on Saturday. Tao has already offered to welcome visitors. When Mei says the boxes need labels, Tao replies, 'I'll bring some.'",
      zh: "图书馆打算周六办图书交换活动。Tao 已经答应迎接来访者。当 Mei 说箱子需要标签时，Tao 回答：“我来带一些。”",
      tip: "复述时可把原有计划和新决定分别各说一句。",
    },
  ],
  checks: [
    {
      type: "choice",
      prompt: "Lily 已经决定明天探望奶奶，补全她的计划。",
      english: "I ____ visit my grandmother tomorrow.",
      translation: "我打算明天去看奶奶。",
      options: ["am going to", "going to", "am go to"],
      answer: "am going to",
      explanation:
        "主语 I 需要 am，完整结构是 am going to + visit，不能只剩 going to。",
    },
    {
      type: "listen",
      prompt: "听一段准备对话：谁会带标签？",
      english:
        "Mei says, 'We need labels.' Tao replies, 'I'll bring some from home.'",
      translation: "Mei 说：“我们需要标签。”Tao 回答：“我从家里带一些来。”",
      options: ["Tao.", "Mei's teacher.", "A visitor."],
      answer: "Tao.",
      explanation: "Tao 用 I'll bring some 当场主动承担了带标签的任务。",
    },
    {
      type: "build",
      prompt: "介绍大家已有的周六计划",
      english: "We are going to exchange books on Saturday.",
      translation: "我们打算周六交换图书。",
      options: [
        "We",
        "are",
        "going",
        "to",
        "exchange",
        "books",
        "on",
        "Saturday.",
      ],
      answer: "We are going to exchange books on Saturday.",
      explanation:
        "We 对应 are；going to 后接原形 exchange，on Saturday 给出具体日期安排。",
    },
    {
      type: "choice",
      prompt: "根据短文，Tao 在活动中已经答应负责什么？",
      english: "He is going to welcome visitors at ten.",
      translation: "他打算十点迎接来访者。",
      options: [
        "Welcoming visitors.",
        "Closing the library all day.",
        "Selling new furniture.",
      ],
      answer: "Welcoming visitors.",
      explanation:
        "短文说明 Tao 已承担 welcome visitors 的工作，带标签则是后来新接下的任务。",
    },
    {
      type: "choice",
      prompt: "朋友说箱子太重，你此刻主动帮忙，哪句最自然？",
      english: "That box looks heavy. ____",
      translation: "那个箱子看起来很重。我来帮你。",
      options: ["I'll help you.", "I helped you yesterday.", "I am help you."],
      answer: "I'll help you.",
      explanation:
        "本场景是看到需要后当场提出帮助，用 I'll help you；另外两句时间或结构不合适。",
    },
    {
      type: "build",
      prompt: "询问朋友打算邀请谁",
      english: "Who are you going to invite?",
      translation: "你打算邀请谁？",
      options: ["Who", "are", "you", "going", "to", "invite?"],
      answer: "Who are you going to invite?",
      explanation:
        "问句把 are 放到 you 前；going to 后继续使用动词原形 invite。",
    },
  ],
  scenario: {
    title: "商量图书交换的分工",
    subtitle:
      "角色卡：你是 Tao。你们打算周六在图书馆交换图书；你负责十点迎接来访者。Mei 刚发现缺标签，你愿意从家里带一些。",
    location: "图书馆活动准备区",
    steps: [
      {
        character: "Mei · 活动伙伴",
        line: "What are we going to do on Saturday?",
        translation: "我们周六打算做什么？",
        prompt: "说明大家打算交换图书。",
        options: [
          {
            text: "We are going to exchange books.",
            correct: true,
            reply: "Great. The library has space for our tables.",
            explanation: "用 are going to 介绍已经商量好的活动。",
          },
          {
            text: "We exchanged books yesterday.",
            correct: false,
            reply: "That was another event. What is our plan for Saturday?",
            explanation: "过去的活动没有回答周六的计划。",
          },
          {
            text: "We are exchanging the library.",
            correct: false,
            reply: "We are using the library, not exchanging the building.",
            explanation: "交换的对象是 books，不是整座图书馆。",
          },
        ],
      },
      {
        character: "Mei · 活动伙伴",
        line: "Where are we going to meet the visitors?",
        translation: "我们打算在哪里迎接来访者？",
        prompt: "给出角色卡里的活动地点。",
        options: [
          {
            text: "At the library.",
            correct: true,
            reply: "I will put a sign near the entrance.",
            explanation: "At the library 回答活动地点，符合角色卡。",
          },
          {
            text: "Last Friday.",
            correct: false,
            reply: "I mean the place, not a date.",
            explanation: "Where 询问地点，Last Friday 是过去时间。",
          },
          {
            text: "At the swimming pool.",
            correct: false,
            reply: "But our booking is for the library.",
            explanation: "角色卡指定图书馆，不能换成游泳池。",
          },
        ],
      },
      {
        character: "Mei · 活动伙伴",
        line: "What are you going to do at ten?",
        translation: "你十点打算做什么？",
        prompt: "说明你负责迎接来访者。",
        options: [
          {
            text: "I am going to welcome visitors.",
            correct: true,
            reply: "Perfect. I can organise the books.",
            explanation: "用 am going to 描述提前分配给你的工作。",
          },
          {
            text: "I am going to leave before anyone arrives.",
            correct: false,
            reply: "Then who will welcome our visitors?",
            explanation: "这和角色卡中的迎宾分工矛盾。",
          },
          {
            text: "I welcomed visitors last year.",
            correct: false,
            reply: "That is useful experience. What will you do this Saturday?",
            explanation: "去年做过什么不是当前十点的活动安排。",
          },
        ],
        acceptedAnswers: [
          "I am going to welcome visitors.",
          "I'm going to welcome visitors.",
          "I am going to welcome the visitors.",
        ],
      },
      {
        character: "Mei · 活动伙伴",
        line: "We need labels for these boxes. I don't have any.",
        translation: "这些箱子需要标签。我一个也没有。",
        prompt: "你当场主动提出，从家里带一些标签。",
        options: [
          {
            text: "I'll bring some labels.",
            correct: true,
            reply: "Thank you. That solves our last problem.",
            explanation: "听到需要后马上提出帮助，用 I'll bring… 很自然。",
          },
          {
            text: "I brought the visitors yesterday.",
            correct: false,
            reply: "We need labels now, not visitors from yesterday.",
            explanation: "这里缺标签，过去带来访者的陈述无法回应需要。",
          },
          {
            text: "You can't have any boxes.",
            correct: false,
            reply: "We can use the boxes. We just need labels.",
            explanation: "没有必要禁止使用箱子，应该针对缺标签提供帮助。",
          },
        ],
        acceptedAnswers: [
          "I'll bring some labels.",
          "I will bring some labels.",
          "I'll bring some labels from home.",
        ],
      },
    ],
  },
  speaking: {
    prompt:
      "介绍一个你已经想好的周末安排，包括活动、时间和地点。再设想朋友遇到一个小困难，用 I'll… 主动提出帮助。",
    modelAnswer:
      "I am going to visit a museum on Sunday morning. I am going to meet my cousin at the station at nine. She says she has no map, so I tell her, 'I'll bring one.'",
    translation:
      "我打算周日上午参观博物馆。我打算九点在车站见表姐。她说没有地图，于是我告诉她：“我来带一张。”",
    checklist: [
      "用完整的 be going to 介绍了计划。",
      "说清了活动、时间或地点。",
      "用 will/ll 表达了一项针对需要的新决定。",
    ],
    seconds: 60,
  },
  study: {
    title: "Books for a new owner · 给书找个新主人",
    paragraphs: [
      {
        en: "On Friday evening, Tao and Mei check their plan for a library book swap. They are going to arrange the tables early on Saturday. Tao is going to welcome visitors at ten.",
        zh: "周五晚上，Tao 和 Mei 核对图书馆换书活动的计划。他们打算周六早些时候摆好桌子。Tao 打算十点迎接来访者。",
      },
      {
        en: "Mei looks at the empty boxes. 'We need labels, but I don't have any,' she says. Tao thinks for a moment. 'I'll bring some from home.'",
        zh: "Mei 看着空箱子，说：“我们需要标签，但我一个也没有。”Tao 想了想，说：“我从家里带一些来。”",
      },
      {
        en: "They invite their neighbours before dinner. Every visitor can bring a book and choose another one. Both friends hope the books will find new readers.",
        zh: "晚饭前，他们邀请了邻居们。每位来访者都可以带一本书，再选另一本。两位朋友都希望这些书能找到新的读者。",
      },
    ],
    grammar: [
      {
        title: "be going to：已有的计划",
        explanation:
          "这里的 going to 表达谈话前已有的打算。它前面的 be 需要随主语变化，后面接动词原形；疑问句把 be 提前。",
        examples: [
          {
            en: "Tao is going to welcome visitors.",
            zh: "Tao 打算迎接来访者。",
          },
          {
            en: "Are they going to arrange the tables?",
            zh: "他们打算布置桌子吗？",
          },
        ],
        contrast: {
          wrong: "Tao going to welcome visitors.",
          correct: "Tao is going to welcome visitors.",
          reason:
            "完整的计划结构需要 is going to；英语句子不能因为有 going 就省略 be 动词。",
        },
      },
      {
        title: "will：本场景中的现场决定",
        explanation:
          "Will 可以用于多种未来表达。本课着重练看到需要后作出决定或提供帮助，与先前已有的 going to 计划作对比。Will 后接动词原形，不带 to。",
        examples: [
          {
            en: "We need labels. I'll bring some.",
            zh: "我们需要标签。我来带一些。",
          },
          {
            en: "That bag is heavy. I will carry it.",
            zh: "那个包很重。我来拿。",
          },
        ],
        contrast: {
          wrong: "I'll to bring some labels.",
          correct: "I'll bring some labels.",
          reason:
            "I'll 是 I will 的缩写，will 后直接接原形 bring，不能再加 to。",
        },
      },
    ],
    retellCues: [
      "Friday evening: an existing plan",
      "Saturday: tables and visitors at ten",
      "A new problem: no labels",
      "Tao's offer and the neighbours",
    ],
    transferPrompt:
      "把换书活动改成自己的一个计划；说明准备做什么，再加入一个临时出现的小需要，并给出自然的帮助回应。",
  },
});
