import { buildUnit, question, turn, word } from "./build-unit";

export const relativeDetailsUnit = buildUnit({
  id: "relative-details",
  day: 24,
  title: "把人和物说得更清楚",
  theme: "who / that 补充关键信息",
  emoji: "🎒",
  location: "车站寻找失物",
  goal: "用简短定语从句识别具体的人或物，让对方知道你说的是哪一个。",
  words: [
    word(
      "identify",
      "识别；确认身份",
      "/aɪˈdentɪfaɪ/",
      "These details help us identify the right bag.",
      "这些细节帮助我们认出正确的包。",
    ),
    word(
      "strap",
      "带子；背带",
      "/stræp/",
      "My bag has a red strap.",
      "我的包有一条红色背带。",
    ),
    word(
      "owner",
      "主人；所有者",
      "/ˈəʊnə/",
      "The owner came back for her bag.",
      "包的主人回来取包。",
    ),
    word(
      "detail",
      "细节",
      "/ˈdiːteɪl/",
      "One small detail made the difference.",
      "一个小细节起了关键作用。",
    ),
    word(
      "I need the bag that has a red strap.",
      "我要找带红色背带的那个包。",
      "",
      "I need the bag that has a red strap.",
      "我要找带红色背带的那个包。",
      true,
    ),
    word(
      "She is the person who helped me.",
      "她就是帮助我的那个人。",
      "",
      "She is the person who helped me.",
      "她就是帮助我的那个人。",
      true,
    ),
  ],
  slides: [
    {
      title: "告诉对方“哪一个”",
      body: "The bag 可能不够明确。加上 that has a red strap，能说明你指的是带红色背带的包。本单元先练识别人或物的必要信息。",
      en: "I need the bag that has a red strap.",
      zh: "我要找带红色背带的那个包。",
      tip: "That 后的一小段说明是哪一个 bag，不是另一整句无关的话。",
    },
    {
      title: "谈人时用 who",
      body: "Who 可以接在 person 等指人的名词后，说明这个人做了什么。这里 who 在从句中充当主语，不再重复 she / he。",
      en: "She is the person who helped me.",
      zh: "她就是帮助我的那个人。",
      tip: "不要说 who she helped me；这里 who 已表示做动作的人。",
    },
    {
      title: "从细节找到目标",
      body: "精读里找背带、贴纸和口袋等区别。描述遗失物时，先说类别，再补能区分它的特征。",
      en: "The bag that has a blue sticker belongs to someone else.",
      zh: "带蓝色贴纸的那个包属于别人。",
      tip: "不要只说颜色相同就认定是自己的物品。",
    },
  ],
  checks: [
    question(
      "choice",
      "要找“戴眼镜的那位老师”，哪句清楚？",
      "Identify a teacher using a useful detail.",
      "用一个有用细节识别老师。",
      [
        "I need the teacher who wears glasses.",
        "I need teacher who she glasses.",
        "I need glasses teacher tomorrow was.",
      ],
      "I need the teacher who wears glasses.",
      "Who wears glasses 补充是哪位老师；who 已是从句主语。",
    ),
    question(
      "listen",
      "听描述：要找的包有什么特征？",
      "I need the bag that has a red strap.",
      "我要找带红色背带的那个包。",
      ["红色背带", "金色拉链", "黄色雨伞"],
      "红色背带",
      "That has a red strap 是识别包的关键信息。",
    ),
    question(
      "build",
      "拼出识别物品的描述",
      "I need the bag that has a red strap.",
      "我要找带红色背带的那个包。",
      ["I", "need", "the", "bag", "that", "has", "a", "red", "strap."],
      "I need the bag that has a red strap.",
      "That 从句紧接被描述的 bag。",
    ),
    question(
      "choice",
      "精读中，Ravi 为什么没有拿走第一个包？",
      "Why did Ravi reject the first bag?",
      "Ravi 为什么没有认领第一个包？",
      ["它有蓝色贴纸，而他的包没有", "它里面没有电脑", "它是红色的"],
      "它有蓝色贴纸，而他的包没有",
      "两个包都深色，但蓝色贴纸表明第一个不是他的。",
    ),
    question(
      "choice",
      "换场景：指出修好自行车的那个人。",
      "Choose a complete description of a person.",
      "选择对一个人的完整描述。",
      [
        "He is the person who he fixed my bike.",
        "He is the person who fixed my bike.",
        "He is the person that my bike fixed him.",
      ],
      "He is the person who fixed my bike.",
      "Who 已经充当 fixed 的主语，不需要再加 he。",
    ),
    question(
      "build",
      "拼出描述帮助者的话",
      "She is the person who helped me.",
      "她就是帮助我的那个人。",
      ["She", "is", "the", "person", "who", "helped", "me."],
      "She is the person who helped me.",
      "Who helped me 说明具体是哪一个人。",
    ),
  ],
  steps: [
    turn(
      "Which bag are you looking for?",
      "你在找哪个包？",
      "角色卡：你的包有红色背带。",
      "I need the bag that has a red strap.",
      "Let me check the shelf.",
      "描述能识别物品的特征。",
      [
        ["Any bag is fine.", "找失物时需要识别自己的包，不能随便拿。"],
        [
          "The bag who has a red strap.",
          "这里描述物品，使用 that 的基础形式。",
        ],
      ],
    ),
    turn(
      "Does your bag have a blue sticker?",
      "你的包上有蓝色贴纸吗？",
      "角色卡：没有蓝色贴纸。",
      "No, it doesn't.",
      "Then this one belongs to someone else.",
      "It 指 bag，用 doesn't 回应。",
      [
        ["Yes, it does.", "与角色卡不符，会认错包。"],
        ["No, she isn't.", "没有正确回应 bag 和 have。"],
      ],
    ),
    turn(
      "Can you describe it again?",
      "你能再描述一次吗？",
      "角色卡：找有红色背带的包。输入 I need the bag that has a red strap.。",
      "I need the bag that has a red strap.",
      "This one matches that description.",
      "定语从句帮助确认目标，不是只说一个模糊的 bag。",
      [
        ["I need a bag yesterday.", "没有提供识别特征，且时间搭配不合适。"],
        ["I need the person who helped me.", "这句在找人，不是在描述包。"],
      ],
      [
        "I need the bag that has a red strap.",
        "I'm looking for the bag that has a red strap.",
      ],
    ),
    turn(
      "Who helped you find it?",
      "谁帮你找到的？",
      "角色卡：指着身旁的一位女士，说她就是帮助你的人。输入 She is the person who helped me.。",
      "She is the person who helped me.",
      "I will thank her too.",
      "Who 从句识别那位女士。",
      [
        [
          "She is the person who she helped me.",
          "Who 已作主语，不应再重复 she。",
        ],
        ["It is a bag that has a strap.", "问题在问帮助者，而不是包。"],
      ],
      ["She is the person who helped me.", "She's the person who helped me."],
    ),
  ],
  study: {
    title: "The Bag with the Red Strap",
    paragraphs: [
      {
        en: "Ravi left his bag at a busy station. When he returned, a member of staff showed him two dark bags. At first, both looked very similar to his own.",
        zh: "Ravi 把包遗落在繁忙的车站。回来时，一名工作人员给他看了两个深色的包。起初，两个看起来都很像他的包。",
      },
      {
        en: "The first bag had a blue sticker on its front pocket. Ravi knew it was not his. He explained that he needed the bag that had a red strap.",
        zh: "第一个包的前袋上有蓝色贴纸。Ravi 知道那不是他的。他解释说，他要找的是有红色背带的那个包。",
      },
      {
        en: "A woman who was waiting nearby remembered seeing it beside a ticket machine. She walked with the staff member to check. They found the bag under a bench.",
        zh: "一位正在附近等候的女士记得在售票机旁见过它。她和工作人员一起去查看。他们在长椅下找到了这个包。",
      },
      {
        en: "Before handing it over, the staff member asked Ravi to describe something inside. He named his green notebook. The extra detail helped confirm that he was the owner.",
        zh: "交还之前，工作人员请 Ravi 描述包内的一样东西。他说出了自己的绿色笔记本。这个额外细节帮助确认他是包的主人。",
      },
    ],
    grammar: [
      {
        title: "物品：名词 + that 从句",
        explanation:
          "本单元用 that 从句提供识别事物所需的信息，放在被描述的名词后。",
        examples: [
          {
            en: "Take the bus that stops outside the library.",
            zh: "坐停在图书馆外的那班公交。",
          },
          {
            en: "I need a phone that has a good camera.",
            zh: "我需要一部摄像头好用的手机。",
          },
        ],
        contrast: {
          wrong: "I need the bag has a red strap.",
          correct: "I need the bag that has a red strap.",
          reason: "在这里把“有红色背带”接作识别 bag 的从句，需要连接词 that。",
        },
      },
      {
        title: "人物：名词 + who 从句",
        explanation: "Who 说明哪个人，充当从句主语时不用再加 he / she / they。",
        examples: [
          {
            en: "She is the woman who found my bag.",
            zh: "她就是找到我的包的那位女士。",
          },
          {
            en: "Ask the person who works at this desk.",
            zh: "问在这个服务台工作的人。",
          },
        ],
        contrast: {
          wrong: "She is the person who she helped me.",
          correct: "She is the person who helped me.",
          reason: "Who 已经表示实施 helped 动作的人，不能再重复 she。",
        },
      },
    ],
    retellCues: [
      "Two similar bags at the station",
      "The sticker and the red strap",
      "A woman who remembered the bag",
      "A notebook that confirmed the owner",
    ],
    transferPrompt:
      "在一个陌生场景描述你需要找的人和物：各用一句 who 或 that 从句给出区分特征。",
  },
  speaking: {
    prompt:
      "描述一次寻找物品或人的情景。先说要找什么，用 who / that 加上关键特征，再说明谁提供帮助，以及如何确认没有认错。",
    modelAnswer:
      "I was looking for a jacket that had a small green badge. Two jackets near the door looked similar, so I asked the person who was checking tickets. She remembered a visitor who had moved one jacket to a chair. Before taking it, I checked the book inside the pocket. It had my name on the first page. Those details helped me identify the right jacket.",
    translation:
      "我在找一件有小绿色徽章的外套。门边的两件外套很像，所以我询问了检票的人。她记得一位访客把一件外套移到了椅子上。拿走之前，我检查了口袋里的书。第一页上有我的名字。这些细节帮助我认出正确的外套。",
    checklist: [
      "我用 who 描述了一个人，用 that 描述了一件物品。",
      "我没有在 who 作主语后重复 he 或 she。",
      "我提供了能真正区分目标的细节。",
    ],
    seconds: 90,
  },
});
