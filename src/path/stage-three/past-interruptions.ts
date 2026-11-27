import { buildUnit, question, turn, word } from "./build-unit";

export const pastInterruptionsUnit = buildUnit({
  id: "past-interruptions",
  day: 22,
  title: "说清当时正在发生什么",
  theme: "过去进行与突发事件",
  emoji: "🔦",
  location: "图书馆停电复盘",
  goal: "用过去进行时交代背景，用过去时说明打断它的事件。",
  words: [
    word(
      "suddenly",
      "突然",
      "/ˈsʌdənli/",
      "Suddenly, the lights went out while we were studying.",
      "突然，我们学习时灯灭了。",
    ),
    word(
      "torch",
      "手电筒",
      "/tɔːtʃ/",
      "The librarian brought a torch.",
      "图书管理员拿来了一支手电筒。",
    ),
    word(
      "interrupt",
      "打断",
      "/ˌɪntəˈrʌpt/",
      "The noise did not interrupt our meeting.",
      "噪声没有打断我们的会议。",
    ),
    word(
      "calm",
      "平静的；镇定的",
      "/kɑːm/",
      "Everyone stayed calm.",
      "每个人都保持镇定。",
    ),
    word(
      "I was reading when the lights went out.",
      "灯灭时，我正在阅读。",
      "",
      "I was reading when the lights went out.",
      "灯灭时，我正在阅读。",
      true,
    ),
    word(
      "We were waiting while the librarian checked the room.",
      "图书管理员检查房间时，我们在等待。",
      "",
      "We were waiting while the librarian checked the room.",
      "图书管理员检查房间时，我们在等待。",
      true,
    ),
  ],
  slides: [
    {
      title: "把镜头放到过去的一刻",
      body: "Was / were + 动词-ing 说明过去某时正在进行的动作。I / he / she 常配 was，you / we / they 配 were。",
      en: "I was reading. My friends were taking notes.",
      zh: "我正在阅读。我的朋友们正在记笔记。",
      tip: "这不是现在正在做，而是叙述过去的背景。",
    },
    {
      title: "背景与突发事件一起说",
      body: "用过去进行时交代背景，用一般过去时说明发生的事件。When 和 while 的选择与句子意思有关，不是只背固定时态搭配。",
      en: "I was reading when the lights went out.",
      zh: "灯灭时，我正在阅读。",
      tip: "Went out 在这里指灯熄灭，不是人出门。",
    },
    {
      title: "区分当时与后来",
      body: "精读课文先找停电时每个人正在做什么，再找后来采取的行动。故事结尾可以说明是否受到影响。",
      en: "While we were waiting, the librarian brought a torch.",
      zh: "我们等待时，图书管理员拿来了一支手电筒。",
      tip: "后续行动 brought 是 bring 的过去式。",
    },
  ],
  checks: [
    question(
      "choice",
      "昨天八点正在做饭，哪句合适？",
      "Describe an action in progress at eight yesterday.",
      "描述昨天八点正在进行的动作。",
      [
        "I am cooking at eight yesterday.",
        "I was cooking at eight yesterday.",
        "I were cook at eight yesterday.",
      ],
      "I was cooking at eight yesterday.",
      "I 配 was，后接 cooking，描述过去某时正在做饭。",
    ),
    question(
      "listen",
      "听一句：灯灭时说话者在做什么？",
      "I was reading when the lights went out.",
      "灯灭时，我正在阅读。",
      ["正在阅读", "已经回家", "准备游泳"],
      "正在阅读",
      "Was reading 是背景动作，went out 是突然发生的事件。",
    ),
    question(
      "build",
      "拼出背景加事件",
      "I was reading when the lights went out.",
      "灯灭时，我正在阅读。",
      ["I", "was", "reading", "when", "the", "lights", "went", "out."],
      "I was reading when the lights went out.",
      "先说正在进行的背景，再用 when 引出灯灭。",
    ),
    question(
      "choice",
      "精读里管理员为什么把大家带到窗边？",
      "Why did the group move near the windows?",
      "大家为什么移动到窗边？",
      ["那里有自然光，可以继续讨论", "那里能看电影", "他们要跳出窗户"],
      "那里有自然光，可以继续讨论",
      "窗边仍有日光，大家可以继续讨论，而不是在黑暗中找书。",
    ),
    question(
      "choice",
      "换场景：你们在聊天，门铃突然响了。",
      "Choose a background action and an event.",
      "选择背景动作与发生的事件。",
      [
        "We were talking when the doorbell rang.",
        "We was talking when the doorbell ring.",
        "We are talk when the doorbell rang.",
      ],
      "We were talking when the doorbell rang.",
      "We 配 were talking，门铃响起用过去式 rang。",
    ),
    question(
      "build",
      "拼出复数主语的背景动作",
      "We were waiting near the window.",
      "我们当时正在窗边等待。",
      ["We", "were", "waiting", "near", "the", "window."],
      "We were waiting near the window.",
      "We 配 were，waiting 表示当时正在等待。",
    ),
  ],
  steps: [
    turn(
      "What were you doing when the lights went out?",
      "灯灭时，你在做什么？",
      "角色卡：你正在阅读。",
      "I was reading.",
      "Were your friends studying too?",
      "I was reading 交代当时正在进行的动作。",
      [
        ["I am reading now.", "Now 是现在，没有回答过去那一刻。"],
        ["I will read tomorrow.", "这是未来安排。"],
      ],
    ),
    turn(
      "What were your friends doing?",
      "你的朋友们当时在做什么？",
      "角色卡：朋友们正在记笔记。",
      "They were taking notes.",
      "Then the room became dark.",
      "复数 They 配 were taking。",
      [
        ["They was taking notes.", "They 应与 were 搭配。"],
        ["They are leaving tomorrow.", "没有描述当时在做的事。"],
      ],
    ),
    turn(
      "What happened while you were reading?",
      "你阅读时发生了什么？",
      "角色卡：灯灭了。输入 The lights went out.。",
      "The lights went out.",
      "That must have been a surprise.",
      "Went out 是熄灭的过去时表达。",
      [
        ["The lights are very bright.", "与灯灭的事实不符。"],
        ["I like reading.", "这句表达喜好，没有说明事件。"],
      ],
      ["The lights went out.", "Suddenly, the lights went out."],
    ),
    turn(
      "What were you doing while the librarian checked the room?",
      "管理员检查房间时，你们在做什么？",
      "角色卡：你们正在等待。输入 We were waiting.。",
      "We were waiting.",
      "Staying calm was a good idea.",
      "We were waiting 表示那个时段的背景。",
      [
        ["We was wait.", "We 后需要 were，动作要用 waiting。"],
        ["We will wait next week.", "这句指未来，不是当时。"],
      ],
      ["We were waiting.", "We were waiting near the window."],
    ),
  ],
  study: {
    title: "The Unexpected Study Break",
    paragraphs: [
      {
        en: "Yesterday evening, Omar and his friends were preparing a presentation at the library. Omar was reading an article, and the others were writing notes about a local history project.",
        zh: "昨天晚上，Omar 和朋友们在图书馆准备展示。Omar 正在读一篇文章，其他人正在为一个本地历史项目记笔记。",
      },
      {
        en: "Suddenly, the lights went out. Someone dropped a pen, but nobody shouted. A librarian asked everyone to stay seated while she checked the room with a small torch.",
        zh: "突然，灯灭了。有人掉了一支笔，但没人喊叫。管理员请大家坐在原位，她拿着一支小手电筒检查房间。",
      },
      {
        en: "While they were waiting, Omar noticed daylight near the windows. The group moved there carefully and continued discussing their ideas instead of trying to find books in the dark.",
        zh: "等待时，Omar 注意到窗边还有日光。大家小心地移到那里，继续讨论想法，而不是在黑暗中找书。",
      },
      {
        en: "The power returned twenty minutes later. Their work was not finished, but the unexpected break helped them explain their ideas without reading from their notes.",
        zh: "二十分钟后，供电恢复了。他们还没完成任务，但这次意外的暂停帮助他们脱离笔记解释自己的想法。",
      },
    ],
    grammar: [
      {
        title: "过去进行时：was / were + -ing",
        explanation: "说明过去某个时刻或时段正在进行的动作，常用来铺陈背景。",
        examples: [
          {
            en: "Omar was reading an article.",
            zh: "Omar 当时正在读一篇文章。",
          },
          {
            en: "His friends were taking notes.",
            zh: "他的朋友们当时正在记笔记。",
          },
        ],
        contrast: {
          wrong: "They was writing notes.",
          correct: "They were writing notes.",
          reason: "They 是复数主语，搭配 were。",
        },
      },
      {
        title: "背景与事件：when / while",
        explanation:
          "根据意思把正在进行的动作和发生的事件连接起来；不要把 when、while 当成绝对的时态开关。",
        examples: [
          {
            en: "I was studying when the phone rang.",
            zh: "电话响时，我正在学习。",
          },
          {
            en: "While we were waiting, she checked the room.",
            zh: "我们等待时，她检查了房间。",
          },
        ],
        contrast: {
          wrong: "I was reading when the lights go out.",
          correct: "I was reading when the lights went out.",
          reason: "故事发生在过去，灯熄灭这一事件也要用过去式。",
        },
      },
    ],
    retellCues: [
      "The group's task and what each person was doing",
      "The sudden change in the room",
      "The librarian's response and the move to the windows",
      "The result after twenty minutes",
    ],
    transferPrompt:
      "换成一次做饭、通勤或工作的中断，说清背景动作、突然发生的事件、应对和结果。",
  },
  speaking: {
    prompt:
      "讲一次被打断的活动。用过去进行时说当时你和别人各自在做什么，再用过去时说发生的事、如何应对和最后结果。",
    modelAnswer:
      "I was cooking dinner when my friend called. My brother was setting the table. The phone rang just as I was adding salt, so I turned off the heat before answering. While we were talking, my brother finished the vegetables. We ate a little later than usual, but nothing was burned. The call reminded me to finish one task safely before starting another.",
    translation:
      "朋友来电话时，我正在做晚饭。弟弟正在摆餐桌。我正加盐时电话响了，所以我接电话前关了火。我们聊天时，弟弟做好了蔬菜。我们比平时晚吃了一会儿，但没有烧焦东西。这通电话提醒我，开始另一项任务前，要先安全地处理好手头的事。",
    checklist: [
      "我交代了至少两个当时正在进行的动作。",
      "我用过去时说明打断活动的事件。",
      "我解释了应对方法和最后结果。",
    ],
    seconds: 90,
  },
});
