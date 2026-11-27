import type { MicroCourse } from "./types";

export const microCourses: MicroCourse[] = [
  {
    id: "polite",
    title: "把“我想要”说得更自然",
    subtitle: "I'd like…：点餐、购物都能用",
    emoji: "☕",
    minutes: 3,
    phraseIds: ["expr-coffee", "expr-noodles", "expr-here-you-go"],
    slides: [
      {
        title: "先学一个可以直接用的句型",
        body: "想礼貌地表达需求，可以说 I'd like…，后面加你想要的东西。I'd 是 I would 的缩写。",
        en: "I'd like a coffee, please.",
        zh: "请给我一杯咖啡。",
        tip: "不用先记语法术语，先把这一整句说顺。",
      },
      {
        title: "替换一个词，就多会一句",
        body: "把 coffee 换成 tea、water 或 noodles，就能说出不同需求。Water 等通常不说 a water；在这里用 some water 更稳妥。",
        en: "I'd like some water, please.",
        zh: "请给我一些水。",
        tip: "Some 可以放在 water、noodles 前，表示需要一些。",
      },
      {
        title: "把礼貌表达放进完整对话",
        body: "听到 What would you like?，用 I'd like… 回答。收到饮品时，再说 Thank you。",
        en: "A: What would you like? B: I'd like a tea, please.",
        zh: "A：你想要什么？B：请给我一杯茶。",
        tip: "最后的 please 是请求中的礼貌词；Thank you 用来感谢。",
      },
    ],
    checks: [
      {
        id: "polite-1",
        type: "choice",
        prompt: "想礼貌地要一些水，选哪一句？",
        english: "What would you like?",
        translation: "你想要什么？",
        options: [
          "Where is the water?",
          "I swim in the water.",
          "I'd like some water, please.",
        ],
        answer: "I'd like some water, please.",
        explanation:
          "I'd like some water, please. 是表达需求；Where is…? 则是在询问位置。",
      },
      {
        id: "polite-2",
        type: "build",
        prompt: "自己拼出一句礼貌的点单",
        english: "I'd like a coffee, please.",
        translation: "请给我一杯咖啡。",
        options: ["I'd", "like", "a", "coffee,", "please."],
        answer: "I'd like a coffee, please.",
        explanation:
          "I'd like + 想要的东西 + please。这个结构也可以用在购物或请求物品时。",
      },
    ],
  },
  {
    id: "smalltalk",
    title: "让聊天，不停在一句 Hello",
    subtitle: "回应一点，再自然地问回去",
    emoji: "💬",
    minutes: 3,
    phraseIds: ["expr-weekend", "expr-how-about-you", "expr-nice-to-meet"],
    slides: [
      {
        title: "一个简单问题，就能打开话题",
        body: "聊近况、天气和周末安排，都是轻松的开场。不需要一开始就讲很复杂的内容。",
        en: "Do you have plans for the weekend?",
        zh: "你周末有安排吗？",
        tip: "Weekend 是周末，plans 是安排、计划。",
      },
      {
        title: "回答之后，加一句“你呢”",
        body: "先回答对方，再用 How about you? 把同样的问题问回去。不要只背答案，也给对方继续说的机会。",
        en: "Not yet. How about you?",
        zh: "还没有。你呢？",
        tip: "谈近况、爱好或计划后，都可以用 How about you?",
      },
      {
        title: "用一小句，表达对人的兴趣",
        body: "第一次认识一个人，Nice to meet you 是自然的回应。对方也这样说时，可以回答 Nice to meet you, too.。",
        en: "Nice to meet you, too.",
        zh: "我也很高兴认识你。",
        tip: "Too 放在句尾，在这里表示“也”。",
      },
    ],
    checks: [
      {
        id: "smalltalk-1",
        type: "choice",
        prompt: "对方问你周末安排，你还没有计划。怎样回答并继续聊天？",
        english: "Do you have plans for the weekend?",
        translation: "你周末有安排吗？",
        options: [
          "Some water, please.",
          "Not yet. How about you?",
          "It is next to the station.",
        ],
        answer: "Not yet. How about you?",
        explanation:
          "Not yet 先回答“还没有”，How about you? 再询问对方，让话题继续。",
      },
      {
        id: "smalltalk-2",
        type: "build",
        prompt: "把“我也很高兴认识你”拼出来",
        english: "Nice to meet you, too.",
        translation: "我也很高兴认识你。",
        options: ["Nice", "to", "meet", "you,", "too."],
        answer: "Nice to meet you, too.",
        explanation:
          "Nice to meet you 是初次见面的问候；在句尾加 too，回应对方同样的问候。",
      },
    ],
  },
  {
    id: "questions",
    title: "需要帮助时，敢于问一句",
    subtitle: "Can you…? 和 Where is…?",
    emoji: "🧭",
    minutes: 3,
    phraseIds: ["expr-help", "expr-station", "expr-seat"],
    slides: [
      {
        title: "先礼貌地引起注意",
        body: "向不认识的人提问前，用 Excuse me 表示“打扰一下”。它适用于问路、求助，也适合请别人让一下。",
        en: "Excuse me. Can you help me?",
        zh: "打扰一下，你能帮帮我吗？",
        tip: "Excuse me 不需要复杂的后半句，也能帮助你开始说话。",
      },
      {
        title: "问地方在哪里",
        body: "Where is…? 用来询问一个地方的位置。把 station 换成 café、supermarket，就能问不同地点。",
        en: "Where is the station?",
        zh: "车站在哪里？",
        tip: "问完之后留一点时间，听对方的回答。",
      },
      {
        title: "用具体需求，让别人更容易帮你",
        body: "对方愿意帮助后，接一句 I'm looking for…，说明你正在找什么。",
        en: "I'm looking for the train station.",
        zh: "我在找火车站。",
        tip: "不熟悉的词也能用地名或地图辅助，先完成交流。",
      },
    ],
    checks: [
      {
        id: "questions-1",
        type: "choice",
        prompt: "想知道车站在哪里，哪个问题最直接？",
        english: "I'm looking for the station.",
        translation: "我在找车站。",
        options: [
          "Where is the station?",
          "What is your name?",
          "How much is the ticket?",
        ],
        answer: "Where is the station?",
        explanation:
          "Where 询问地点。How much 询问价格，What is your name? 询问姓名。",
      },
      {
        id: "questions-2",
        type: "build",
        prompt: "拼出一句简单的求助",
        english: "Can you help me?",
        translation: "你能帮帮我吗？",
        options: ["Can", "you", "help", "me?"],
        answer: "Can you help me?",
        explanation:
          "Can you…? 可以用来询问对方是否能做某事。Help me 表示“帮助我”。",
      },
    ],
  },
  {
    id: "listening",
    title: "不用每个词都懂，也能听懂",
    subtitle: "抓住方向、动作和熟悉的词",
    emoji: "🎧",
    minutes: 3,
    phraseIds: [
      "expr-straight-left",
      "expr-ready-to-order",
      "expr-here-you-go",
    ],
    slides: [
      {
        title: "先知道，自己要听什么",
        body: "问完路线后，最有用的信息往往是动作和方向。先留意 go、turn、left、right，而不是纠结每个小词。",
        en: "Go straight and turn left.",
        zh: "直走，然后左转。",
        tip: "这句里先抓住 straight 和 left，就能知道基本路线。",
      },
      {
        title: "让关键词和场景连起来",
        body: "在餐馆听到 order，多半与点餐有关；听到 drink，多半在问饮品。场景会帮助你理解。",
        en: "Are you ready to order?",
        zh: "你准备好点餐了吗？",
        tip: "Ready 是“准备好”，order 在餐馆里表示“点餐”。",
      },
      {
        title: "听完后，用一句话确认",
        body: "没有完全听清时，可以把关键信息问回去。这既帮助确认，也让你主动使用刚听到的英语。",
        en: "So I go straight and turn left?",
        zh: "所以我先直走，再左转，对吗？",
        tip: "这次练习先能听懂并确认，之后再逐步练习更自然的语速。",
      },
    ],
    checks: [
      {
        id: "listening-1",
        type: "listen",
        prompt: "听一听指路，选择正确路线",
        english: "Go straight and turn left.",
        translation: "直走，然后左转。",
        options: ["先右转，再直走", "往回走", "先直走，再左转"],
        answer: "先直走，再左转",
        explanation:
          "Straight 是直走，left 是左边。两个关键词足以帮助你判断这段路线。",
      },
      {
        id: "listening-2",
        type: "build",
        prompt: "把刚听到的路线，自己拼出来",
        english: "Go straight and turn left.",
        translation: "直走，然后左转。",
        options: ["Go", "straight", "and", "turn", "left."],
        answer: "Go straight and turn left.",
        explanation:
          "Go straight 是直走，turn left 是左转。And 连接两个按顺序执行的动作。",
      },
    ],
  },
];
