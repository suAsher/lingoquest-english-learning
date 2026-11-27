import type { Scenario } from "./types";

export const scenarios: Scenario[] = [
  {
    id: "cafe",
    title: "咖啡馆的一次小冒险",
    subtitle: "从点单到结账，把想要的说出来",
    location: "微风咖啡馆",
    emoji: "☕",
    minutes: 4,
    phraseIds: ["expr-coffee", "expr-here-you-go", "expr-ready-to-order"],
    steps: [
      {
        id: "cafe-order",
        character: "Mia · 咖啡师",
        line: "Hi! What would you like?",
        translation: "你好！你想要点什么？",
        prompt: "你想点一杯咖啡。试着礼貌地告诉 Mia。",
        options: [
          {
            text: "Where is the coffee shop?",
            correct: false,
            reply: "You're in the coffee shop! What would you like?",
            explanation:
              "这句在问咖啡店的位置。你已经到了店里，现在需要点一杯饮品。",
          },
          {
            text: "I drink coffee every morning.",
            correct: false,
            reply: "Me too! Would you like one now?",
            explanation:
              "这句介绍平时喝咖啡的习惯。点单时直接说你现在想要什么。",
          },
          {
            text: "I'd like a coffee, please.",
            correct: true,
            reply: "Sure! One coffee.",
            explanation: "点单用 I'd like… 很自然；please 表示礼貌。",
          },
        ],
      },
      {
        id: "cafe-takeaway",
        character: "Mia · 咖啡师",
        line: "For here or to go?",
        translation: "在这里喝，还是打包带走？",
        prompt: "你要赶去公园，想把咖啡带走。",
        options: [
          {
            text: "It's a nice place.",
            correct: false,
            reply: "Thank you! Are you staying or taking it away?",
            explanation: "你在夸这家店，但 Mia 还不知道你要堂食还是外带。",
          },
          {
            text: "To go, please.",
            correct: true,
            reply: "No problem. I'll put it in a takeaway cup.",
            explanation: "To go 表示带走；for here 表示在店内享用。",
          },
          {
            text: "For here, please.",
            correct: false,
            reply: "You can take a seat if you're staying.",
            explanation: "For here 是在店内喝。如果准备离开，应选择 to go。",
          },
        ],
      },
      {
        id: "cafe-extra",
        character: "Mia · 咖啡师",
        line: "Anything else?",
        translation: "还需要别的吗？",
        prompt: "今天只需要咖啡，礼貌地结束点单。",
        options: [
          {
            text: "No, that's all. Thank you.",
            correct: true,
            reply: "Great. That'll be four dollars.",
            explanation: "That's all 表示“就这些了”，适合在点单完成时使用。",
          },
          {
            text: "Another coffee, please.",
            correct: false,
            reply: "Two coffees? Let me check your order.",
            explanation:
              "Another coffee 是再来一杯。你只需要一杯，可以说 that's all。",
          },
          {
            text: "I don't know the way.",
            correct: false,
            reply: "Do you need directions, or anything else to order?",
            explanation: "这句是“我不认识路”。这里需要回答是否继续点单。",
          },
        ],
      },
      {
        id: "cafe-pay",
        character: "Mia · 咖啡师",
        line: "That'll be four dollars.",
        translation: "一共四美元。",
        prompt: "把钱递给 Mia，再说声谢谢。用英语输入你的回应。",
        acceptedAnswers: [
          "Here you go. Thank you!",
          "Here you go.",
          "Here you are. Thank you!",
        ],
        options: [
          {
            text: "Where is the station?",
            correct: false,
            reply: "I can help you with directions after you pay.",
            explanation:
              "你在询问车站位置。先完成付款，可以用 Here you go 表示“给你”。",
          },
          {
            text: "What would you like?",
            correct: false,
            reply: "Your coffee is ready. That's four dollars, please.",
            explanation: "这是店员常问顾客的话。现在你是顾客，需要递钱并回应。",
          },
          {
            text: "Here you go. Thank you!",
            correct: true,
            reply: "Thank you! Enjoy your coffee.",
            explanation:
              "递东西时说 Here you go. 很自然，再加一句 Thank you 表达感谢。",
          },
        ],
      },
    ],
  },
  {
    id: "meet",
    title: "公园里，认识一个新朋友",
    subtitle: "一个空座位，让聊天自然发生",
    location: "阳光公园",
    emoji: "🌳",
    minutes: 4,
    phraseIds: [
      "expr-seat",
      "expr-weekend",
      "expr-how-about-you",
      "expr-nice-to-meet",
    ],
    steps: [
      {
        id: "meet-seat",
        character: "Alex · 公园里的旅人",
        line: "Hi there!",
        translation: "嗨，你好！",
        prompt: "长椅上有个空位，先问问这个位置是否有人。",
        options: [
          {
            text: "I'm looking for a coffee.",
            correct: false,
            reply: "There's a café nearby. Did you want to sit down?",
            explanation: "这句在找咖啡。你可以先用 seat 询问座位，再聊别的。",
          },
          {
            text: "Hi! Is this seat taken?",
            correct: true,
            reply: "No, please sit down.",
            explanation: "Is this seat taken? 是询问座位是否被占用的自然表达。",
          },
          {
            text: "How much is this seat?",
            correct: false,
            reply: "The park benches are free! Would you like to sit?",
            explanation:
              "How much…? 在询问价格。公园长椅不需要购买，重点是座位是否有人。",
          },
        ],
      },
      {
        id: "meet-weather",
        character: "Alex · 公园里的旅人",
        line: "It's a lovely day, isn't it?",
        translation: "今天天气真好，是不是？",
        prompt: "对方在聊天气。回应一句，让聊天继续。",
        options: [
          {
            text: "Yes, it is! It's nice to be outside.",
            correct: true,
            reply: "Absolutely. I love this park.",
            explanation:
              "先用 Yes, it is 回应，再说一个自己的感受，聊天就接起来了。",
          },
          {
            text: "No, thank you. That's all.",
            correct: false,
            reply: "Oh, I was just talking about the weather.",
            explanation:
              "That's all 常用来结束点单。这里对方聊的是天气，可以回应自己的感受。",
          },
          {
            text: "Turn left at the station.",
            correct: false,
            reply: "Are you giving me directions?",
            explanation: "这句用于指路。回应时要先抓住对方正在聊的话题：天气。",
          },
        ],
      },
      {
        id: "meet-weekend",
        character: "Alex · 公园里的旅人",
        line: "Do you have plans for the weekend?",
        translation: "你周末有安排吗？",
        prompt: "还没安排。先回答，再问问对方。",
        options: [
          {
            text: "A coffee, please.",
            correct: false,
            reply: "The café is over there. What are your weekend plans?",
            explanation:
              "这是点咖啡的表达。对方在问周末安排，可以先说 Not yet。",
          },
          {
            text: "It's four dollars.",
            correct: false,
            reply: "I was asking what you might do this weekend.",
            explanation: "这句在报价格。Weekend 是周末，要回应你的计划。",
          },
          {
            text: "Not yet. How about you?",
            correct: true,
            reply: "I'm going for a walk with some friends.",
            explanation:
              "Not yet 表示“还没有”。How about you? 把相同问题自然地问回去。",
          },
        ],
      },
      {
        id: "meet-name",
        character: "Alex · 公园里的旅人",
        line: "I'm Alex, by the way.",
        translation: "对了，我叫 Alex。",
        prompt: "认识了 Alex。用英语表达“很高兴认识你”。",
        acceptedAnswers: [
          "Nice to meet you.",
          "Nice to meet you, Alex.",
          "It's nice to meet you.",
        ],
        options: [
          {
            text: "Is this the train station?",
            correct: false,
            reply: "No, we're in the park. I'm Alex.",
            explanation:
              "这句用于确认地点。认识新朋友时，先回应对方的自我介绍。",
          },
          {
            text: "Nice to meet you, Alex.",
            correct: true,
            reply: "Nice to meet you, too. See you around!",
            explanation:
              "Nice to meet you 表示很高兴认识你。加上对方名字会更亲切。",
          },
          {
            text: "I'm ready to order.",
            correct: false,
            reply: "There's no menu here! I'm just introducing myself.",
            explanation:
              "这句用于餐馆点单。对方刚介绍了名字，现在适合说 Nice to meet you。",
          },
        ],
      },
    ],
  },
  {
    id: "station",
    title: "找到车站，赶上小旅行",
    subtitle: "请求帮助、听懂方向、确认路线",
    location: "微风街区",
    emoji: "🚉",
    minutes: 4,
    phraseIds: [
      "expr-help",
      "expr-looking-for",
      "expr-station",
      "expr-straight-left",
    ],
    steps: [
      {
        id: "station-help",
        character: "Sam · 当地居民",
        line: "Hello!",
        translation: "你好！",
        prompt: "你找不到火车站，先礼貌地请 Sam 帮忙。",
        options: [
          {
            text: "Excuse me. Can you help me?",
            correct: true,
            reply: "Of course. What do you need?",
            explanation: "Excuse me 引起注意，再用 Can you help me? 请求帮助。",
          },
          {
            text: "I'd like some noodles.",
            correct: false,
            reply: "Are you looking for a restaurant?",
            explanation:
              "这句在点面条。你现在需要问路，可以先说 Can you help me?",
          },
          {
            text: "Have a nice day.",
            correct: false,
            reply: "You too! Was there something you needed?",
            explanation: "这句是道别祝福。请求帮助时先用问句说明需求。",
          },
        ],
      },
      {
        id: "station-where",
        character: "Sam · 当地居民",
        line: "What are you looking for?",
        translation: "你在找什么？",
        prompt: "告诉 Sam 你正在找火车站。",
        options: [
          {
            text: "I work at the train station.",
            correct: false,
            reply: "Oh, you work there? Do you need directions?",
            explanation:
              "这句是“我在火车站工作”。Looking for 才是在寻找某个地方。",
          },
          {
            text: "The train is very fast.",
            correct: false,
            reply: "It is! Do you need to get to the station?",
            explanation:
              "这句是在描述火车速度，还没有告诉 Sam 你想找哪个地方。",
          },
          {
            text: "I'm looking for the train station.",
            correct: true,
            reply: "It's nearby. Go straight and turn left.",
            explanation:
              "I'm looking for… 表示“我在找……”。Train station 是火车站。",
          },
        ],
      },
      {
        id: "station-confirm",
        character: "Sam · 当地居民",
        line: "Go straight and turn left.",
        translation: "直走，然后左转。",
        prompt: "确认自己听懂了：先直走，再左转。",
        options: [
          {
            text: "So I go back to the café?",
            correct: false,
            reply: "No need to go back. Just go straight, then left.",
            explanation: "Go back 是往回走。对方的路线里没有往回走这个动作。",
          },
          {
            text: "So I go straight and turn left?",
            correct: true,
            reply: "That's right. You'll see the station on your right.",
            explanation:
              "So…? 可以用来确认刚听到的信息。保留 straight 和 left 两个方向词。",
          },
          {
            text: "So I turn right first?",
            correct: false,
            reply: "Not right—go straight first, then turn left.",
            explanation:
              "Right 是右边，left 是左边。这次的路线先直走、再左转。",
          },
        ],
      },
      {
        id: "station-thanks",
        character: "Sam · 当地居民",
        line: "The station is just around the corner.",
        translation: "车站就在转角处。",
        prompt: "知道怎么走了。用英语感谢 Sam，并送上一句祝福。",
        acceptedAnswers: [
          "Thank you. Have a nice day.",
          "Thank you!",
          "Thanks. Have a nice day.",
        ],
        options: [
          {
            text: "Thank you. Have a nice day.",
            correct: true,
            reply: "You're welcome. Enjoy your trip!",
            explanation:
              "Thank you 表达感谢，Have a nice day 是友好的日常祝福。",
          },
          {
            text: "I'd like another ticket.",
            correct: false,
            reply: "You can buy tickets at the station.",
            explanation: "这句是想再买一张票。你现在是在感谢帮你指路的人。",
          },
          {
            text: "Are you ready to order?",
            correct: false,
            reply: "I think you're ready to find your train!",
            explanation:
              "这句是服务员询问是否准备点餐。结束问路时，感谢对方即可。",
          },
        ],
      },
    ],
  },
];
