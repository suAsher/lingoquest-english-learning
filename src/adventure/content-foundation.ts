import { line, type RawEncounter } from "./content-shared";

export const foundationEncounters: RawEncounter[] = [
  {
    id: "camp-cafe",
    stage: 1,
    title: "灯塔咖啡车",
    npc: "Mia · 咖啡车店员",
    scene:
      "巡逻间隙，你来到咖啡车。选好需要的补给，用英语提出请求，再回应店员。",
    unitId: "ordering",
    intents: [
      {
        id: "snack",
        title: "买一份路上吃的点心 · 60金币",
        reward: "coins",
        steps: [
          line(
            "Hello! What would you like?",
            "你想要一个三明治。礼貌地向店员提出需求。",
            "I'd like a sandwich, please.",
            "我想要一个三明治，谢谢。",
            ["Can I have a sandwich, please?", "A sandwich, please."],
          ),
          line(
            "Would you like it here or to go?",
            "你要带走，在路上吃。告诉店员。",
            "To go, please.",
            "请帮我打包带走。",
            ["I'd like it to go, please.", "To take away, please."],
          ),
        ],
      },
      {
        id: "water",
        title: "带一瓶水给队伍 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "Hi! Can I help you?",
            "为队伍要一瓶水，记得礼貌。",
            "Can I have some water, please?",
            "可以给我一些水吗？",
            ["I'd like some water, please.", "Some water, please."],
          ),
          line(
            "Sure. One bottle or two?",
            "你只需要一瓶。回答数量。",
            "One bottle, please.",
            "请给我一瓶。",
            ["Just one bottle, please.", "One, please."],
          ),
        ],
      },
      {
        id: "coffee",
        title: "点一杯咖啡 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "Welcome! What can I get you?",
            "点一杯咖啡。可以用I'd like来表达。",
            "I'd like a coffee, please.",
            "我想要一杯咖啡，谢谢。",
            ["Can I have a coffee, please?", "A coffee, please."],
          ),
          line(
            "Small or large?",
            "你要小杯。告诉店员。",
            "A small one, please.",
            "请给我小杯的。",
            ["Small, please.", "A small coffee, please."],
          ),
        ],
      },
    ],
  },
  {
    id: "camp-directions",
    stage: 2,
    title: "风铃路口",
    npc: "Leo · 路口向导",
    scene: "通往下一座灯塔的路分成三条。问清方向，再确认你听到的信息。",
    unitId: "directions",
    intents: [
      {
        id: "market",
        title: "去集市找补给 · 60金币",
        reward: "coins",
        steps: [
          line(
            "Hello! Are you looking for something?",
            "礼貌地问集市在哪里。",
            "Excuse me, where is the market?",
            "打扰一下，集市在哪里？",
            [
              "Where is the market, please?",
              "Could you tell me where the market is?",
            ],
          ),
          line(
            "Go straight. The market is on your left.",
            "确认一下：集市在左边，对吗？",
            "Is it on the left?",
            "它在左边吗？",
            ["On the left, right?", "The market is on the left, right?"],
          ),
        ],
      },
      {
        id: "clinic",
        title: "寻找诊所 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "Hi! Where are you going?",
            "询问怎样去诊所。",
            "How do I get to the clinic?",
            "我怎么去诊所？",
            [
              "Could you tell me how to get to the clinic?",
              "Where is the clinic?",
            ],
          ),
          line(
            "Turn right at the bridge. It's next to the bakery.",
            "确认要在桥那里右转。",
            "Do I turn right at the bridge?",
            "我要在桥那里右转吗？",
            [
              "Turn right at the bridge, right?",
              "I turn right at the bridge, right?",
            ],
          ),
        ],
      },
      {
        id: "rest",
        title: "找到休息点 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "Can I help you find a place?",
            "问最近的休息区在哪里。",
            "Where is the rest area?",
            "休息区在哪里？",
            ["Excuse me, where is the rest area?", "Where can I take a break?"],
          ),
          line(
            "It's near the station, about five minutes away.",
            "确认走路只需要五分钟。",
            "Is it five minutes on foot?",
            "步行要五分钟吗？",
            [
              "Can I walk there in five minutes?",
              "It's five minutes on foot, right?",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "camp-shopping",
    stage: 3,
    title: "珊瑚补给铺",
    npc: "Nora · 补给铺老板",
    scene: "你需要比较价格和数量，买到适合当前旅程的物品。",
    unitId: "shopping",
    intents: [
      {
        id: "pack",
        title: "选一个轻便背包 · 60金币",
        reward: "coins",
        steps: [
          line(
            "This backpack is very light. Would you like to see it?",
            "先问这个背包多少钱。",
            "How much is this backpack?",
            "这个背包多少钱？",
            [
              "How much does this backpack cost?",
              "What's the price of this backpack?",
            ],
          ),
          line(
            "It's twenty coins. Would you like one?",
            "你决定买这个背包。告诉老板。",
            "I'll take it, please.",
            "我要买这个，谢谢。",
            ["I'll take this one, please.", "I'd like this one, please."],
          ),
        ],
      },
      {
        id: "bandage",
        title: "购买绷带 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "What do you need for your trip?",
            "问店里有没有绷带。",
            "Do you have any bandages?",
            "你们有绷带吗？",
            ["Have you got any bandages?", "Can I buy some bandages here?"],
          ),
          line(
            "Yes, we do. How many would you like?",
            "你需要两份。说清数量。",
            "I'd like two, please.",
            "请给我两份。",
            ["Two, please.", "Can I have two, please?"],
          ),
        ],
      },
      {
        id: "fruit",
        title: "选一份水果 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "We have apples and oranges today.",
            "你想要橙子。礼貌地提出选择。",
            "I'd like some oranges, please.",
            "我想要一些橙子，谢谢。",
            ["Can I have some oranges, please?", "Some oranges, please."],
          ),
          line(
            "Three oranges are ten coins. Is that OK?",
            "接受这个价格并感谢对方。",
            "That's fine, thank you.",
            "可以的，谢谢。",
            ["That's OK, thank you.", "Yes, that's fine. Thank you."],
          ),
        ],
      },
    ],
  },
  {
    id: "camp-clarifying",
    stage: 4,
    title: "雾中通讯站",
    npc: "Sam · 通讯员",
    scene:
      "信号不清楚。你可以请求重复、解释和确认，用英语修复一次没听懂的交流。",
    unitId: "clarifying",
    intents: [
      {
        id: "repeat",
        title: "听清补给地点 · 60金币",
        reward: "coins",
        steps: [
          line(
            "Your supplies are waiting at the... [signal lost]",
            "刚才没有听清，礼貌地请求再说一遍。",
            "Could you say that again, please?",
            "能请你再说一遍吗？",
            [
              "Could you repeat that, please?",
              "Can you say that again, please?",
            ],
          ),
          line(
            "The supplies are at the north gate.",
            "确认补给在北门。",
            "Do you mean the north gate?",
            "你是说北门吗？",
            ["The north gate, right?", "Are the supplies at the north gate?"],
          ),
        ],
      },
      {
        id: "slow",
        title: "听懂医疗安排 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "The doctor will meet you at two. Can you hear me?",
            "对方说得太快，请求说慢一点。",
            "Could you speak more slowly, please?",
            "能请你说慢一点吗？",
            [
              "Could you speak slowly, please?",
              "Can you speak more slowly, please?",
            ],
          ),
          line(
            "The doctor will meet you at two.",
            "确认时间是两点。",
            "Did you say two o'clock?",
            "你刚才说的是两点吗？",
            ["At two o'clock, right?", "Do you mean two o'clock?"],
          ),
        ],
      },
      {
        id: "explain",
        title: "理解集合消息 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "Meet us at the checkpoint.",
            "你不懂checkpoint这个词，请求解释。",
            "What does checkpoint mean?",
            "checkpoint是什么意思？",
            [
              "What does the word checkpoint mean?",
              "Could you explain checkpoint, please?",
            ],
          ),
          line(
            "It's the place where we check everyone before leaving.",
            "表示你现在明白了，并感谢对方。",
            "I understand now. Thank you.",
            "我现在明白了，谢谢。",
            ["I see. Thank you.", "Now I understand. Thank you."],
          ),
        ],
      },
    ],
  },
];
