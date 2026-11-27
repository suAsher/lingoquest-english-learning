import { buildSentenceUnit } from "./build-unit";

export const pastEventsUnit = buildSentenceUnit({
  id: "past-events",
  day: 17,
  title: "把昨天的事情讲清楚",
  theme: "过去的事件",
  emoji: "☂️",
  goal: "用一般过去时讲发生了什么，并用 did/didn't 追问或更正过去信息。",
  words: [
    {
      key: "return",
      english: "return",
      meaning: "返回；归还",
      phonetic: "/rɪˈtɜːn/",
      example: "I returned to the café after lunch.",
      translation: "午饭后我回到了咖啡馆。",
    },
    {
      key: "notice",
      english: "notice",
      meaning: "注意到",
      phonetic: "/ˈnəʊtɪs/",
      example: "She noticed an umbrella beside the door.",
      translation: "她注意到门边有一把伞。",
    },
    {
      key: "empty",
      english: "empty",
      meaning: "空的",
      phonetic: "/ˈempti/",
      example: "The umbrella stand was empty.",
      translation: "伞架是空的。",
    },
    {
      key: "later",
      english: "later",
      meaning: "后来；稍后",
      phonetic: "/ˈleɪtə/",
      example: "I called the café ten minutes later.",
      translation: "十分钟后，我给咖啡馆打了电话。",
    },
    {
      key: "found-it",
      english: "I found it beside the door.",
      meaning: "我在门边找到了它。",
      phonetic: "/aɪ faʊnd ɪt bɪˈsaɪd ðə dɔː/",
      example: "I found it beside the door when I went back.",
      translation: "我回去时在门边找到了它。",
    },
    {
      key: "did-call",
      english: "Did you call the café?",
      meaning: "你给咖啡馆打电话了吗？",
      phonetic: "/dɪd ju kɔːl ðə ˈkæfeɪ/",
      example: "Did you call the café before you went back?",
      translation: "你回去之前给咖啡馆打电话了吗？",
    },
  ],
  slides: [
    {
      title: "把动作放在过去的时间线上",
      body: "说已结束的过去事件，用一般过去时。规则动词常加 -ed，例如 returned；常用不规则形式需放进句子记：leave→left、find→found、go→went。",
      en: "I left my umbrella at the café. I found it later.",
      zh: "我把伞落在咖啡馆了。后来我找到了它。",
      tip: "Yesterday、last night、ten minutes later 能帮助听者跟上事情顺序。",
    },
    {
      title: "did 后面恢复原形",
      body: "实义动词的一般过去时问句常用 Did + 主语 + 原形；否定用 didn't + 原形。问句中的 did 已表达过去，不要再把后面的 call 变成 called。",
      en: "Did you call the café? Yes, I did. I didn't lose my bag.",
      zh: "你给咖啡馆打电话了吗？是的。我没有丢包。",
      tip: "be 的过去式是 was/were：The stand was empty.，不把它套进 did empty。",
    },
    {
      title: "短文里的三个步骤",
      body: "先找到丢伞的起点，再找电话带来的信息，最后找回物品。动词与时间词共同组成一段可复述的经历。",
      en: "Yesterday, Sara left her umbrella at a café. She called the café later. A worker found it beside the door, and Sara collected it after lunch.",
      zh: "昨天，Sara 把伞落在一家咖啡馆了。后来她打了电话。一名员工在门边找到了伞，Sara 午饭后去取回了它。",
      tip: "复述时可用 First、Then、Finally，但要同时讲清各步发生的事。",
    },
  ],
  checks: [
    {
      type: "choice",
      prompt: "叙述昨晚已经结束的动作，选择正确形式。",
      english: "Last night, I ____ my keys under the sofa.",
      translation: "昨晚，我在沙发下面找到了钥匙。",
      options: ["find", "found", "finding"],
      answer: "found",
      explanation: "Last night 明确是已结束的过去时间，find 的过去式是 found。",
    },
    {
      type: "listen",
      prompt: "听经历说明：说话者怎样得到失物消息？",
      english: "I didn't go back immediately. I called the shop first.",
      translation: "我没有立刻回去，而是先给商店打了电话。",
      options: [
        "By calling the shop.",
        "By reading a letter.",
        "By asking a bus driver.",
      ],
      answer: "By calling the shop.",
      explanation:
        "Called the shop first 表明先打电话；didn't go back 排除了立刻返回。",
    },
    {
      type: "build",
      prompt: "询问朋友昨天有没有看到钥匙",
      english: "Did you see my keys yesterday?",
      translation: "你昨天看到我的钥匙了吗？",
      options: ["Did", "you", "see", "my", "keys", "yesterday?"],
      answer: "Did you see my keys yesterday?",
      explanation: "Did 后用原形 see，不再用 saw；yesterday 说明所问的时间。",
    },
    {
      type: "choice",
      prompt: "根据短文，员工在哪里找到 Sara 的伞？",
      english: "A worker found it beside the door.",
      translation: "一名员工在门边找到了它。",
      options: ["Beside the door.", "On the bus.", "Under Sara's desk."],
      answer: "Beside the door.",
      explanation:
        "Beside the door 是短文给出的明确位置；不要用自己丢东西的经验替代文本信息。",
    },
    {
      type: "choice",
      prompt: "朋友把你的经历记错了。哪句正确表达“我没坐公交车”？",
      english: "I ____ take the bus yesterday.",
      translation: "我昨天没有坐公交车。",
      options: ["didn't", "wasn't", "don't"],
      answer: "didn't",
      explanation:
        "Take 是实义动词，过去时否定用 didn't take；wasn't 后不能直接接 take。",
    },
    {
      type: "build",
      prompt: "讲清一件过去没有发生的事",
      english: "She did not leave her bag there.",
      translation: "她没有把包留在那里。",
      options: ["She", "did", "not", "leave", "her", "bag", "there."],
      answer: "She did not leave her bag there.",
      explanation: "Did not 已表示过去否定，leave 保持原形，而不是 left。",
    },
  ],
  scenario: {
    title: "向朋友讲找回雨伞的经过",
    subtitle:
      "角色卡：你是 Sara。昨天把伞落在咖啡馆，后来打电话询问。员工在门边找到伞；你午饭后回去取了。你没有丢包。",
    location: "午后的公交站旁",
    steps: [
      {
        character: "Eli · 朋友",
        line: "Why did you go back to the café yesterday?",
        translation: "你昨天为什么又回咖啡馆了？",
        prompt: "说明你把伞落在那里了。",
        options: [
          {
            text: "I left my umbrella there.",
            correct: true,
            reply: "Oh no. Did someone find it?",
            explanation: "Left 是 leave 的过去式，说明返回的原因。",
          },
          {
            text: "I leave my umbrella there every day.",
            correct: false,
            reply: "Every day? I was asking about yesterday.",
            explanation: "这句说每天的习惯，而角色卡是一件昨天发生的事情。",
          },
          {
            text: "I am buying a new bag.",
            correct: false,
            reply: "What happened at the café yesterday?",
            explanation: "正在买包没有解释昨天返回咖啡馆的原因。",
          },
        ],
      },
      {
        character: "Eli · 朋友",
        line: "How did you check whether it was still there?",
        translation: "你怎样确认伞还在那里？",
        prompt: "说明你先打了电话。",
        options: [
          {
            text: "I called the café.",
            correct: true,
            reply: "That was a sensible first step.",
            explanation: "Called 表达过去打电话，与角色卡的查找顺序一致。",
          },
          {
            text: "I bought another umbrella.",
            correct: false,
            reply: "That would replace it, but how did you check the café?",
            explanation: "买新伞不能说明你怎样确认旧伞还在店里。",
          },
          {
            text: "I didn't speak to anyone.",
            correct: false,
            reply: "I thought you spoke to a worker on the phone.",
            explanation: "角色卡明确有打电话询问，不是完全没联系任何人。",
          },
        ],
      },
      {
        character: "Eli · 朋友",
        line: "Where did the worker find your umbrella?",
        translation: "员工在哪里找到你的伞？",
        prompt: "按角色卡说在门边找到它。",
        options: [
          {
            text: "The worker found it beside the door.",
            correct: true,
            reply: "I am glad it was easy to find.",
            explanation: "Found 是过去式，beside the door 给出准确位置。",
          },
          {
            text: "The worker found it on the bus.",
            correct: false,
            reply: "Wasn't it left inside the café?",
            explanation: "门边才是角色卡位置，公交车不是失物地点。",
          },
          {
            text: "The worker finds it tomorrow.",
            correct: false,
            reply: "But you already have the umbrella back.",
            explanation: "事情昨天已发生，不能改成明天才找到。",
          },
        ],
        acceptedAnswers: [
          "The worker found it beside the door.",
          "It was beside the door.",
          "The worker found my umbrella beside the door.",
        ],
      },
      {
        character: "Eli · 朋友",
        line: "Did you lose your bag as well?",
        translation: "你的包也丢了吗？",
        prompt: "先否定，再说明没有丢包。",
        options: [
          {
            text: "No, I didn't lose my bag.",
            correct: true,
            reply: "Good. One missing item was enough trouble.",
            explanation:
              "Did 的问句用 No 回应，再用 didn't lose 说明否定事实。",
          },
          {
            text: "Yes, I lost my bag too.",
            correct: false,
            reply: "I thought your bag was with you the whole time.",
            explanation: "角色卡明确没有丢包，不能为了顺着对方而肯定。",
          },
          {
            text: "My bag is blue.",
            correct: false,
            reply: "I remember its colour. Did you lose it?",
            explanation: "颜色信息没有回答包是否也丢了。",
          },
        ],
        acceptedAnswers: [
          "No, I didn't lose my bag.",
          "No, I did not lose my bag.",
          "I didn't lose my bag.",
        ],
      },
    ],
  },
  speaking: {
    prompt:
      "讲一次已经结束的小经历，如找东西、买东西或一次出门。说清时间、两三个动作和结果，再用 did 问朋友一个问题。",
    modelAnswer:
      "Yesterday, I went to the park with my sister. We played badminton, and I left my water bottle on a bench. I went back and found it ten minutes later. Did you do anything outside yesterday?",
    translation:
      "昨天我和妹妹去了公园。我们打了羽毛球，我把水瓶落在长椅上了。十分钟后我返回并找到了它。你昨天有在户外做些什么吗？",
    checklist: [
      "给出了明确的过去时间。",
      "用了至少两个正确的过去式动作。",
      "用 did + 原形提出了一个相关问题。",
    ],
    seconds: 60,
  },
  study: {
    title: "The umbrella by the door · 门边的雨伞",
    paragraphs: [
      {
        en: "Yesterday, Sara met a friend at a small café. The rain stopped while they talked, so she left without her umbrella. She noticed the empty umbrella stand when she got home.",
        zh: "昨天，Sara 在一家小咖啡馆见了一位朋友。他们聊天时雨停了，她离开时没有带伞。到家后，她注意到伞架空着。",
      },
      {
        en: "Ten minutes later, she called the café. A worker checked beside the door and found a green umbrella. Sara described its wooden handle to make sure it was hers.",
        zh: "十分钟后，她给咖啡馆打了电话。一名员工查看门边，找到一把绿色雨伞。Sara 描述了木质伞柄，以确认那是自己的伞。",
      },
      {
        en: "After lunch, Sara returned and collected it. She thanked the worker. This time, she checked the chair before leaving.",
        zh: "午饭后，Sara 返回咖啡馆取回了伞。她感谢了员工。这一次，离开前她检查了椅子。",
      },
    ],
    grammar: [
      {
        title: "规则与不规则过去式",
        explanation:
          "讲述已结束的过去事件时，动作动词使用过去式。规则变化与不规则变化都要配合语境学习，不能把所有动词都机械加 -ed。",
        examples: [
          { en: "Sara called the café.", zh: "Sara 给咖啡馆打了电话。" },
          { en: "A worker found the umbrella.", zh: "一名员工找到了雨伞。" },
        ],
        contrast: {
          wrong: "A worker finded the umbrella.",
          correct: "A worker found the umbrella.",
          reason:
            "Find 的过去式是不规则形式 found，不是 finded。把 found 放进完整的找回失物情景里记忆。",
        },
      },
      {
        title: "did/didn't 后接动词原形",
        explanation:
          "一般过去时的实义动词问句与否定句用 did/didn't 帮忙表达过去；后面的动作回到原形。回答时仍要核对情景事实。",
        examples: [
          { en: "Did Sara call the café?", zh: "Sara 给咖啡馆打电话了吗？" },
          { en: "She didn't lose her bag.", zh: "她没有丢包。" },
        ],
        contrast: {
          wrong: "Did she called the café?",
          correct: "Did she call the café?",
          reason:
            "Did 已经承担过去时标记，后面应使用 call；不要在同一个问句里重复使用过去式 called。",
        },
      },
    ],
    retellCues: [
      "Yesterday: a café and the rain",
      "At home: the empty stand",
      "A phone call and a wooden handle",
      "After lunch: collected and thanked",
    ],
    transferPrompt:
      "换一个物品和地点讲一段小经历：什么时候发现少了东西，做了什么，结果怎样？最后向听者提一个过去时问题。",
  },
});
