import { buildUnit, question, turn, word } from "./build-unit";

export const lifeExperiencesUnit = buildUnit({
  id: "life-experiences",
  day: 21,
  title: "从经历聊到具体的一次",
  theme: "完成时与过去时",
  emoji: "🎨",
  location: "陶艺体验分享",
  goal: "先用现在完成时询问经历，再用过去时追问具体时间和细节。",
  words: [
    word(
      "experience",
      "经历；体验",
      "/ɪkˈspɪəriəns/",
      "That experience has changed how I spend my weekends.",
      "那次经历改变了我度过周末的方式。",
    ),
    word(
      "pottery",
      "陶艺；陶器",
      "/ˈpɒtəri/",
      "I tried pottery last month.",
      "我上个月尝试了陶艺。",
    ),
    word(
      "already",
      "已经",
      "/ɔːlˈredi/",
      "I have already booked another class.",
      "我已经预约了另一节课。",
    ),
    word(
      "yet",
      "还；尚（常见于疑问或否定句）",
      "/jet/",
      "Have you finished your cup yet?",
      "你的杯子已经做完了吗？",
    ),
    word(
      "Have you ever tried pottery?",
      "你曾经尝试过陶艺吗？",
      "",
      "Have you ever tried pottery with a friend?",
      "你曾经和朋友一起尝试过陶艺吗？",
      true,
    ),
    word(
      "I tried it last month.",
      "我上个月尝试过。",
      "",
      "I tried it last month, and I enjoyed it.",
      "我上个月尝试过，而且很喜欢。",
      true,
    ),
  ],
  slides: [
    {
      title: "先打开经历话题",
      body: "Have you ever + 过去分词询问截至现在的人生经历，不指定某个已结束的时间。回答后可以加具体例子。",
      en: "Have you ever tried pottery? Yes, I have.",
      zh: "你曾经尝试过陶艺吗？是的，尝试过。",
      tip: "Ever 常见于经历疑问句；没有经历可以说 No, I haven't.",
    },
    {
      title: "转到具体时间时换过去时",
      body: "last month、yesterday 指已结束的时间，用一般过去时。先问 Have you ever…，再问 When did you…，让聊天继续。",
      en: "When did you try it? I tried it last month.",
      zh: "你什么时候尝试的？我上个月尝试的。",
      tip: "不要把明确的 last month 直接放进这里的 have tried 句型。",
    },
    {
      title: "抓住经历、时间与影响",
      body: "在下方精读里找：以前的想法、上次做的事，以及这次经历带来的改变。Already 表示已经，yet 在这里表示到现在是否完成。",
      en: "I have already booked another class. I haven't collected my cup yet.",
      zh: "我已经预约了另一节课。我还没取回我的杯子。",
      tip: "现在完成时也能连接过去的事与现在的结果。",
    },
  ],
  checks: [
    question(
      "choice",
      "想询问对方有没有露营经历，选哪一句？",
      "Ask about an experience, without a finished time.",
      "询问经历，不指定已结束的时间。",
      [
        "Have you ever been camping?",
        "Did you camping every day?",
        "Have you camped yesterday?",
      ],
      "Have you ever been camping?",
      "Have you ever been camping? 询问截至现在的经历；yesterday 应搭配过去时。",
    ),
    question(
      "listen",
      "听一句话：说话者什么时候尝试陶艺？",
      "I tried it last month.",
      "我上个月尝试过。",
      ["上个月", "明年", "每天"],
      "上个月",
      "Last month 是具体的过去时间，所以这里使用 tried。",
    ),
    question(
      "build",
      "拼出一句询问经历的话",
      "Have you ever tried pottery?",
      "你曾经尝试过陶艺吗？",
      ["Have", "you", "ever", "tried", "pottery?"],
      "Have you ever tried pottery?",
      "Have + 主语 + ever + 过去分词构成这里的经历问句。",
    ),
    question(
      "choice",
      "精读课文中，Lin 为什么再次报名？",
      "Why has Lin booked another pottery class?",
      "Lin 为什么又预约了一节陶艺课？",
      [
        "她喜欢动手制作，也愿意继续学",
        "她已经成了陶艺老师",
        "第一节课被取消了",
      ],
      "她喜欢动手制作，也愿意继续学",
      "她发现动手制作很放松，虽然杯子不完美，仍想继续学习。",
    ),
    question(
      "choice",
      "换个场景：有明确 yesterday，哪句正确？",
      "Tell a friend about yesterday's cooking class.",
      "告诉朋友昨天的烹饪课。",
      [
        "I have taken a class yesterday.",
        "I took a class yesterday.",
        "I take a class yesterday.",
      ],
      "I took a class yesterday.",
      "Yesterday 是已结束的时间，这里用 took，而不是 have taken 或 take。",
    ),
    question(
      "build",
      "拼出一句还没完成的事情",
      "I haven't collected my cup yet.",
      "我还没取回我的杯子。",
      ["I", "haven't", "collected", "my", "cup", "yet."],
      "I haven't collected my cup yet.",
      "Haven't + 过去分词说明到现在还未完成，yet 常放句末。",
    ),
  ],
  steps: [
    turn(
      "Have you ever tried pottery?",
      "你曾经尝试过陶艺吗？",
      "角色卡：你尝试过，先简短回应。",
      "Yes, I have.",
      "What was it like?",
      "用 have 回应经历问题。",
      [
        ["Yes, I will.", "Will 回应未来，不是有没有经历。"],
        ["No, I haven't.", "角色卡说你尝试过。"],
      ],
    ),
    turn(
      "When did you try it?",
      "你什么时候尝试的？",
      "角色卡：上个月参加。选出具体时间。",
      "I tried it last month.",
      "That sounds recent.",
      "具体过去时间搭配 tried。",
      [
        [
          "I have tried it last month.",
          "明确 last month 时，这里用一般过去时。",
        ],
        ["I try it next year.", "这句没有回答过去参加的时间。"],
      ],
    ),
    turn(
      "Have you booked another class?",
      "你又预约了一节课吗？",
      "角色卡：已经预约另一节课。输入 I have already booked another class.。",
      "I have already booked another class.",
      "You must have enjoyed it.",
      "Already 表示已经，booked 是这里的过去分词。",
      [
        ["I haven't booked one yet.", "与已经预约的角色信息不一致。"],
        ["I booked every tomorrow.", "时间表达不成立。"],
      ],
      [
        "I have already booked another class.",
        "I've already booked another class.",
      ],
    ),
    turn(
      "Have you collected your cup yet?",
      "你已经取回杯子了吗？",
      "角色卡：还没取回。输入 I haven't collected my cup yet.。",
      "I haven't collected my cup yet.",
      "I hope it is ready soon.",
      "否定完成时说明到现在尚未取回。",
      [
        ["I collected it yesterday.", "与还未取回的角色信息不一致。"],
        ["I won't make a cup.", "没有回答是否已经取回。"],
      ],
      ["I haven't collected my cup yet.", "I have not collected my cup yet."],
    ),
  ],
  study: {
    title: "A Cup Worth Waiting For",
    paragraphs: [
      {
        en: "Lin has always enjoyed drawing, but she has never thought of herself as an artist. Last month, a friend invited her to a pottery class near the river.",
        zh: "Lin 一直喜欢画画，但她从未把自己看作艺术家。上个月，一位朋友邀请她去河边的一节陶艺课。",
      },
      {
        en: "At first, she worried about making mistakes. The teacher showed her how to shape a small cup. She tried three times before the sides looked even.",
        zh: "起初，她担心犯错。老师教她怎样塑造一个小杯子。她尝试了三次，杯壁才看起来均匀。",
      },
      {
        en: "Lin has already booked another class because working with her hands helps her relax. Her first cup is not perfect, but it reminds her that learning takes patience.",
        zh: "Lin 已经预约了另一节课，因为动手制作让她放松。她的第一个杯子并不完美，但它提醒她学习需要耐心。",
      },
      {
        en: "She has not collected it yet. When her friend asks about the experience, Lin describes what happened and then asks, 'Have you ever tried pottery?'",
        zh: "她还没取回杯子。当朋友问起这次体验时，Lin 描述了经过，然后问：‘你曾经尝试过陶艺吗？’",
      },
    ],
    grammar: [
      {
        title: "经历问句：have / has + 过去分词",
        explanation: "关注截至现在是否有过这种经历，问句可用 ever。",
        examples: [
          { en: "Have you ever made a cup?", zh: "你曾经做过杯子吗？" },
          { en: "She has never tried skating.", zh: "她从未尝试过滑冰。" },
        ],
        contrast: {
          wrong: "Have you ever try pottery?",
          correct: "Have you ever tried pottery?",
          reason: "Have 后需要过去分词 tried，不是动词原形 try。",
        },
      },
      {
        title: "具体过去：did / 动词过去式",
        explanation:
          "谈到明确且已结束的 yesterday、last month，转用过去时交代细节。",
        examples: [
          { en: "I tried it last month.", zh: "我上个月尝试过。" },
          { en: "When did you book the class?", zh: "你什么时候预约的课程？" },
        ],
        contrast: {
          wrong: "I have tried it yesterday.",
          correct: "I tried it yesterday.",
          reason: "这里 yesterday 指定结束的时间，使用一般过去时。",
        },
      },
    ],
    retellCues: [
      "Lin's hobby and her friend's invitation",
      "Her worry before making the cup",
      "Three attempts and a useful lesson",
      "Another class and the cup still waiting",
    ],
    transferPrompt:
      "换成你学过的一项技能：先问有没有类似经历，再说具体时间、困难和现在的影响。",
  },
  speaking: {
    prompt:
      "用自己的真实或虚构经历聊一项新技能：先用完成时谈经历，再用过去时交代时间和过程，最后说现在的影响，并向对方追问。",
    modelAnswer:
      "Have you ever tried baking? I tried it last summer with my sister. At first, I put too much flour in the bowl, so the bread was dry. We tried again and it tasted better. I have already made bread twice this month. The experience has made me more patient. What new skill have you tried?",
    translation:
      "你曾经尝试过烘焙吗？我去年夏天和姐姐尝试过。开始我在碗里放了太多面粉，所以面包很干。我们又试了一次，味道更好了。这个月我已经做过两次面包。这次经历让我更有耐心。你尝试过什么新技能？",
    checklist: [
      "我区分了不指定时间的经历与具体过去事件。",
      "我交代了一个困难和应对办法。",
      "我说明现在的影响并提出追问。",
    ],
    seconds: 90,
  },
});
