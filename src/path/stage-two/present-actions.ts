import { buildSentenceUnit } from "./build-unit";

export const presentActionsUnit = buildSentenceUnit({
  id: "present-actions",
  day: 15,
  title: "平时这样，今天不一样",
  theme: "习惯与此刻",
  emoji: "🎨",
  goal: "区分平时的习惯与正在发生的事，并用问句确认对方在做什么。",
  words: [
    {
      key: "usually",
      english: "usually",
      meaning: "通常",
      phonetic: "/ˈjuːʒuəli/",
      example: "I usually cycle to work.",
      translation: "我通常骑车上班。",
    },
    {
      key: "paint",
      english: "paint",
      meaning: "刷漆；画画",
      phonetic: "/peɪnt/",
      example: "They are painting the wall today.",
      translation: "他们今天正在给墙刷漆。",
    },
    {
      key: "carry",
      english: "carry",
      meaning: "搬；携带",
      phonetic: "/ˈkæri/",
      example: "Leo is carrying a table outside.",
      translation: "Leo 正在把一张桌子搬到外面。",
    },
    {
      key: "customer",
      english: "customer",
      meaning: "顾客",
      phonetic: "/ˈkʌstəmə/",
      example: "The first customer arrives at eight.",
      translation: "第一位顾客八点到。",
    },
    {
      key: "working-now",
      english: "I am helping Mina right now.",
      meaning: "我现在正在帮 Mina。",
      phonetic: "/aɪ əm ˈhelpɪŋ ˈmiːnə raɪt naʊ/",
      example: "I am helping Mina right now, but I usually sell books.",
      translation: "我现在正在帮 Mina，不过我平时卖书。",
    },
    {
      key: "usual-work",
      english: "I usually work in the bookshop.",
      meaning: "我通常在书店工作。",
      phonetic: "/aɪ ˈjuːʒuəli wɜːk ɪn ðə ˈbʊkʃɒp/",
      example: "I usually work in the bookshop next door.",
      translation: "我通常在隔壁书店工作。",
    },
  ],
  slides: [
    {
      title: "先确定时间：平时还是此刻",
      body: "一般现在时描述习惯：I work。现在进行时用 am/is/are + 动词-ing 描述此刻正在进行的动作：I am working。本课用 usually 与 right now 帮你建立对比。",
      en: "I usually sell books. Today I am painting a wall.",
      zh: "我通常卖书。今天我正在给一面墙刷漆。",
      tip: "不要只认动词；也听 usually、today、right now 这些时间线索。",
    },
    {
      title: "问句和否定句也要成套练",
      body: "询问此刻用 Are you helping?，否定用 I am not helping。询问通常的行为用 Do you work?；主语为 he/she 时用 Does，后面的实义动词恢复原形。",
      en: "Are you serving coffee? No, we are not serving drinks today.",
      zh: "你们正在供应咖啡吗？不，我们今天不供应饮品。",
      tip: "Does she work…? 中不要再写 works；Are you…? 后才接 helping。",
    },
    {
      title: "短文里的一天例外",
      body: "Mina 平时经营咖啡馆，今天停业刷墙。读到 Today is different 时，留意时态如何改变；最后的 tomorrow 表示明天恢复营业。",
      en: "Mina usually opens the café at eight. Today she is painting the wall, and Leo is carrying a table. They are not serving drinks this morning.",
      zh: "Mina 通常八点开咖啡馆。今天她正在刷墙，Leo 正在搬桌子。他们今天上午不供应饮品。",
      tip: "复述时先说平时做什么，再说今天有什么不同。",
    },
  ],
  checks: [
    {
      type: "choice",
      prompt: "Nora 现在正在修自行车，选出完整表达。",
      english: "Nora ____ her bike right now.",
      translation: "Nora 现在正在修自行车。",
      options: ["repairs", "is repairing", "repair"],
      answer: "is repairing",
      explanation:
        "Right now 指此刻进行的动作，用 is repairing；repairs 通常描述习惯。",
    },
    {
      type: "listen",
      prompt: "听两句对比：说话者今天怎样上班？",
      english: "I usually cycle to work, but today I am taking the bus.",
      translation: "我通常骑车上班，但今天我正在坐公交车去上班。",
      options: ["By bike.", "By bus.", "On foot."],
      answer: "By bus.",
      explanation:
        "Usually 后面是平时习惯，but today 后面的 taking the bus 才是今天的情况。",
    },
    {
      type: "build",
      prompt: "把“此刻正在发生”说完整",
      english: "The cat is sleeping now.",
      translation: "猫现在正在睡觉。",
      options: ["The", "cat", "is", "sleeping", "now."],
      answer: "The cat is sleeping now.",
      explanation: "The cat 是单数主语，后面用 is sleeping，不能省略 is。",
    },
    {
      type: "choice",
      prompt: "根据短文，咖啡馆今天上午为什么不供应饮品？",
      english: "Today Mina is painting the café wall.",
      translation: "今天 Mina 正在给咖啡馆的墙刷漆。",
      options: [
        "Mina is painting the wall.",
        "Leo is selling all the cups.",
        "The café opens only at night.",
      ],
      answer: "Mina is painting the wall.",
      explanation:
        "短文把今天的例外说得很清楚：Mina 在刷墙，Leo 在帮忙搬桌子。",
    },
    {
      type: "choice",
      prompt: "向新朋友询问平时的工作地点，选择正确问句。",
      english: "____ she work in a library?",
      translation: "她在图书馆工作吗？",
      options: ["Does", "Is", "Are"],
      answer: "Does",
      explanation:
        "Work 是实义动词，询问通常的工作用 Does she work…?，这里不是正在工作的进行时。",
    },
    {
      type: "build",
      prompt: "说明此刻没有在工作",
      english: "We are not working today.",
      translation: "我们今天没有在工作。",
      options: ["We", "are", "not", "working", "today."],
      answer: "We are not working today.",
      explanation:
        "现在进行时否定在 are 后加 not，保留 working，组成 are not working。",
    },
  ],
  scenario: {
    title: "给邻居解释咖啡馆的变化",
    subtitle:
      "角色卡：你是 Leo，平时在书店工作；现在帮 Mina 刷墙。今天不供应咖啡，咖啡馆明天八点重新开门。",
    location: "正在翻新的社区咖啡馆",
    steps: [
      {
        character: "Sam · 邻居",
        line: "What are you doing right now?",
        translation: "你现在正在做什么？",
        prompt: "告诉 Sam，你现在正在帮 Mina。",
        options: [
          {
            text: "I am helping Mina right now.",
            correct: true,
            reply: "That is kind of you. The wall looks brighter.",
            explanation: "问题问此刻正在做什么，用 am helping 回应。",
          },
          {
            text: "I usually work in the bookshop.",
            correct: false,
            reply: "I know your usual job. What are you doing today?",
            explanation: "这句介绍平时工作，没有回答此刻的行动。",
          },
          {
            text: "The café opens tomorrow.",
            correct: false,
            reply: "Good to know. Are you helping with the painting?",
            explanation: "明天的营业时间没有回答正在做什么。",
          },
        ],
      },
      {
        character: "Sam · 邻居",
        line: "Do you normally work here?",
        translation: "你平时在这里工作吗？",
        prompt: "说明平时在书店工作。",
        options: [
          {
            text: "Yes, I serve coffee here every day.",
            correct: false,
            reply: "Oh, I thought you sold books next door.",
            explanation: "角色卡说平时在书店，不是每天在这里卖咖啡。",
          },
          {
            text: "No, I usually work in the bookshop.",
            correct: true,
            reply: "I see. Today is a change for you.",
            explanation: "用 No 回应不准确的地点，再用一般现在时说明习惯。",
          },
          {
            text: "I am carrying a table.",
            correct: false,
            reply: "Yes, but where do you normally work?",
            explanation: "搬桌子是眼前动作，Sam 现在问通常的工作。",
          },
        ],
      },
      {
        character: "Sam · 邻居",
        line: "Are you serving coffee this morning?",
        translation: "你们今天上午供应咖啡吗？",
        prompt: "按角色卡否定：今天不供应咖啡。",
        options: [
          {
            text: "No, we are not serving coffee today.",
            correct: true,
            reply: "Then I will come back another day.",
            explanation: "Are you…? 可以用 No 回应，再补充 are not serving。",
          },
          {
            text: "Yes, we are serving coffee today.",
            correct: false,
            reply: "But the cups are packed away for the painting.",
            explanation: "这与今天停业刷墙的角色卡事实不符。",
          },
          {
            text: "We usually open at eight.",
            correct: false,
            reply: "What about this morning? Can I order now?",
            explanation: "通常八点开门没有说明今天能否点咖啡。",
          },
        ],
        acceptedAnswers: [
          "No, we are not serving coffee today.",
          "No, we aren't serving coffee today.",
          "We are not serving coffee today.",
        ],
      },
      {
        character: "Sam · 邻居",
        line: "When does the café open again?",
        translation: "咖啡馆什么时候重新营业？",
        prompt: "说明明天八点重新开门。",
        options: [
          {
            text: "It opens again tomorrow at eight.",
            correct: true,
            reply: "Great. I will see you tomorrow morning.",
            explanation: "用 tomorrow at eight 给出角色卡里的具体恢复时间。",
          },
          {
            text: "It opens again tonight at six.",
            correct: false,
            reply: "Mina said the wall needs the rest of today to dry.",
            explanation: "角色卡写的是明天八点，不是今晚六点。",
          },
          {
            text: "It is painting the wall.",
            correct: false,
            reply: "Mina is painting. When can customers return?",
            explanation: "咖啡馆本身不会刷墙，这也没有回答营业时间。",
          },
        ],
        acceptedAnswers: [
          "It opens again tomorrow at eight.",
          "The café opens again tomorrow at eight.",
          "It opens tomorrow at eight.",
        ],
      },
    ],
  },
  speaking: {
    prompt:
      "用自己的情况说四到六句：平时怎样度过上午，今天正在做什么，有什么不同？再问朋友一个关于此刻的问题。",
    modelAnswer:
      "I usually study at home in the morning. Today I am helping a friend in her shop. We are moving some boxes. I am not studying right now. What are you doing today?",
    translation:
      "我上午通常在家学习。今天我正在朋友的店里帮忙。我们正在搬一些箱子。我现在没有在学习。你今天正在做什么？",
    checklist: [
      "用一般现在时说了一个真实习惯。",
      "用 am/is/are + -ing 描述了今天的动作。",
      "说出一项不同，并问了一个相关问题。",
    ],
    seconds: 60,
  },
  study: {
    title: "A different morning · 一个不一样的上午",
    paragraphs: [
      {
        en: "On weekdays, Mina usually opens the community café at eight. She makes coffee and talks to customers. Her brother Leo works in a bookshop next door.",
        zh: "工作日，Mina 通常八点打开社区咖啡馆。她做咖啡，和顾客交谈。她的哥哥 Leo 在隔壁书店工作。",
      },
      {
        en: "Today is different. Mina is painting the café wall, and Leo is carrying a small table outside. They are not serving drinks this morning.",
        zh: "今天不一样。Mina 正在给咖啡馆的墙刷漆，Leo 正在把一张小桌子搬到外面。他们今天上午不供应饮品。",
      },
      {
        en: "A neighbour stops to help. 'Do you open every day?' he asks. 'Yes, but we are changing things today,' Mina replies. The café opens again tomorrow.",
        zh: "一位邻居停下来帮忙。他问：“你们每天都营业吗？”Mina 回答：“是的，但我们今天正在做些改变。”咖啡馆明天重新营业。",
      },
    ],
    grammar: [
      {
        title: "一般现在时与现在进行时",
        explanation:
          "在本课情景中，一般现在时说明平时的工作；be + 动词-ing 说明眼前正在进行的行动。比较时要一起注意主语、时间和动词形式。",
        examples: [
          { en: "Leo works in a bookshop.", zh: "Leo 在一家书店工作。" },
          { en: "Leo is carrying a table today.", zh: "Leo 今天正在搬桌子。" },
        ],
        contrast: {
          wrong: "Leo carrying a table now.",
          correct: "Leo is carrying a table now.",
          reason:
            "英语完整句需要谓语；进行时中的 is 不能因为中文不说“是”就省略。",
        },
      },
      {
        title: "do/does 问习惯，be 问进行",
        explanation:
          "Do/Does + 主语 + 动词原形询问常见行为；Am/Is/Are + 主语 + -ing 询问正在进行的动作。它们问的是不同的时间视角。",
        examples: [
          { en: "Does Mina open at eight?", zh: "Mina 八点开门吗？" },
          { en: "Is Mina painting the wall?", zh: "Mina 正在刷墙吗？" },
        ],
        contrast: {
          wrong: "Does Mina opens at eight?",
          correct: "Does Mina open at eight?",
          reason:
            "Does 已经体现第三人称单数，后面的实义动词用原形 open，不再加 s。",
        },
      },
    ],
    retellCues: [
      "Mina's usual work and opening time",
      "Leo's usual workplace",
      "What they are doing today",
      "When customers can return",
    ],
    transferPrompt:
      "换成你熟悉的一家店或自己的生活：先讲通常的安排，再说今天正在发生的一件变化，最后补一句时间信息。",
  },
});
