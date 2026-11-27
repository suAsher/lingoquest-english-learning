import { buildUnit, question, turn, word } from "./build-unit";

export const connectedOpinionsUnit = buildUnit({
  id: "connected-opinions",
  day: 26,
  title: "有理由、有转折地表达观点",
  theme: "because / although / so 组织观点",
  emoji: "🚲",
  location: "讨论社区出行方案",
  goal: "提出选择、说明原因、承认限制，再给出能继续沟通的结论。",
  words: [
    word(
      "choice",
      "选择",
      "/tʃɔɪs/",
      "Our choice should match the situation.",
      "我们的选择应该符合实际情况。",
    ),
    word(
      "benefit",
      "好处；益处",
      "/ˈbenɪfɪt/",
      "One benefit of cycling is getting more exercise.",
      "骑车的一个好处是能多运动。",
    ),
    word(
      "drawback",
      "缺点；不利条件",
      "/ˈdrɔːbæk/",
      "The main drawback is the distance.",
      "主要的缺点是距离太远。",
    ),
    word(
      "balance",
      "平衡；权衡",
      "/ˈbæləns/",
      "We need to balance time and cost.",
      "我们需要权衡时间和费用。",
    ),
    word(
      "Although cycling is cheaper, the bus is more convenient.",
      "虽然骑车更便宜，但公交更方便。",
      "",
      "Although cycling is cheaper, the bus is more convenient.",
      "虽然骑车更便宜，但公交更方便。",
      true,
    ),
    word(
      "I prefer the bus because it saves time.",
      "我更喜欢公交，因为它节省时间。",
      "",
      "I prefer the bus because it saves time.",
      "我更喜欢公交，因为它节省时间。",
      true,
    ),
  ],
  slides: [
    {
      title: "选择之后说理由",
      body: "I prefer… because… 把偏好和原因连接起来。理由要能解释这个选择，而不是另一个无关事实。",
      en: "I prefer the bus because it saves time.",
      zh: "我更喜欢公交，因为它节省时间。",
      tip: "同一个选择可以有不同理由，用自己的实际情况替换。",
    },
    {
      title: "承认另一面的价值",
      body: "Although 引出让步：承认一件事是真的，但后面仍有不同的选择或结果。这组基础句式里不要再重复 but。",
      en: "Although cycling is cheaper, the bus is more convenient.",
      zh: "虽然骑车更便宜，但公交更方便。",
      tip: "不是说骑车不好，而是说明这次选择公交的权衡。",
    },
    {
      title: "用结果或提问收尾",
      body: "So 引出结果或由此作出的行动。表达观点时可以按选择→原因→限制→结论组织，并邀请对方回应。",
      en: "The meeting starts early, so I will take the bus.",
      zh: "会议开始得早，所以我会坐公交。",
      tip: "本单元练 because 表原因、although 表让步、so 表结果。",
    },
  ],
  checks: [
    question(
      "choice",
      "你喜欢步行，原因是能放松，哪句连贯？",
      "Give a reason for a preference.",
      "为一个偏好给出理由。",
      [
        "I prefer walking because it helps me relax.",
        "I prefer walking although it helps me relax.",
        "I prefer walking, so it helps me relaxed.",
      ],
      "I prefer walking because it helps me relax.",
      "Because 后面的原因解释为什么喜欢步行。",
    ),
    question(
      "listen",
      "听观点：说话者为什么选公交？",
      "I prefer the bus because it saves time.",
      "我更喜欢公交，因为它节省时间。",
      ["节省时间", "永远免费", "能在车内骑自行车"],
      "节省时间",
      "Because 后的 it saves time 是说话者给出的理由。",
    ),
    question(
      "build",
      "拼出承认优点但作不同选择的句子",
      "Although cycling is cheaper, the bus is more convenient.",
      "虽然骑车更便宜，但公交更方便。",
      [
        "Although",
        "cycling",
        "is",
        "cheaper,",
        "the",
        "bus",
        "is",
        "more",
        "convenient.",
      ],
      "Although cycling is cheaper, the bus is more convenient.",
      "Although 承认骑车更便宜，主句说明公交的便利。",
    ),
    question(
      "choice",
      "精读课文中，为什么这次选择公交？",
      "Why does the group choose the bus this time?",
      "小组这次为什么选公交？",
      [
        "集合很早，而且有人要携带较重的工具",
        "他们认为骑车没有任何优点",
        "公交完全不需要时间",
      ],
      "集合很早，而且有人要携带较重的工具",
      "小组承认骑车的益处，但根据这次的时间和携带物品选择公交。",
    ),
    question(
      "choice",
      "哪句用 so 正确表达结果？",
      "Link a reason to its practical result.",
      "把原因和实际结果连接起来。",
      [
        "The tools are heavy, so we will take the bus.",
        "The tools are heavy, because so we bus.",
        "Although the tools are heavy, but so bus.",
      ],
      "The tools are heavy, so we will take the bus.",
      "工具重是原因，坐公交是由此决定的行动。",
    ),
    question(
      "build",
      "拼出自己的偏好与原因",
      "I prefer the bus because it saves time.",
      "我更喜欢公交，因为它节省时间。",
      ["I", "prefer", "the", "bus", "because", "it", "saves", "time."],
      "I prefer the bus because it saves time.",
      "先说偏好，because 从句提供原因。",
    ),
  ],
  steps: [
    turn(
      "Should our group cycle or take the bus?",
      "我们小组应该骑车还是坐公交？",
      "角色卡：这次更喜欢公交，因为省时。",
      "I prefer the bus because it saves time.",
      "Time matters because we start early.",
      "明确选择，并给出理由。",
      [
        [
          "I prefer cycling because it costs less.",
          "这句是另一种可能观点，但不符合角色卡给定的公交偏好。",
        ],
        ["I don't have any information.", "角色卡已给出了偏好和理由。"],
      ],
    ),
    turn(
      "But isn't cycling cheaper?",
      "可是骑车不是更便宜吗？",
      "角色卡：承认骑车便宜，但公交更方便。",
      "Although cycling is cheaper, the bus is more convenient.",
      "That is a useful comparison.",
      "承认另一面的优点，再解释权衡。",
      [
        [
          "Although cycling is cheaper, but the bus is convenient.",
          "本单元的让步句中 although 与 but 不这样重复连接。",
        ],
        [
          "Cycling has no benefits at all.",
          "没有回应便宜这一优点，也过于绝对。",
        ],
      ],
    ),
    turn(
      "Could you explain the main reason again?",
      "你能再说一次主要理由吗？",
      "角色卡：公交省时。输入 I prefer the bus because it saves time.。",
      "I prefer the bus because it saves time.",
      "I understand your choice now.",
      "用 because 把选择与原因说完整。",
      [
        ["I prefer because bus it time.", "句子缺少完整结构。"],
        ["I prefer the bus because yesterday.", "Because 后没有完整的原因句。"],
      ],
      [
        "I prefer the bus because it saves time.",
        "I prefer taking the bus because it saves time.",
      ],
    ),
    turn(
      "How can you acknowledge the other option?",
      "你怎样承认另一个方案的优点？",
      "角色卡：承认骑车更便宜，再说公交更方便。输入 Although cycling is cheaper, the bus is more convenient.。",
      "Although cycling is cheaper, the bus is more convenient.",
      "Let's keep cycling as an option for another day.",
      "用让步组织观点，给后续讨论留出空间。",
      [
        ["Cycling is always wrong.", "没有承认另一方案的优点。"],
        [
          "Although cycling cheaper the bus convenient.",
          "两个分句都缺少需要的 be 动词。",
        ],
      ],
      [
        "Although cycling is cheaper, the bus is more convenient.",
        "The bus is more convenient although cycling is cheaper.",
      ],
    ),
  ],
  study: {
    title: "The Best Choice for This Morning",
    paragraphs: [
      {
        en: "A neighbourhood group is planning to clean a small garden across town. Some members want to cycle there. They say cycling costs less and gives everyone a chance to exercise.",
        zh: "一个邻里小组计划去城另一边清理一座小花园。有些成员想骑车去。他们说骑车费用低，也让每个人有机会运动。",
      },
      {
        en: "Sara agrees that cycling has benefits. However, the group must arrive before eight, and two members need to carry heavy tools. The bus stops directly outside the garden gate.",
        zh: "Sara 同意骑车有好处。不过，小组必须八点前到达，而且两位成员需要携带较重的工具。公交正好停在花园门外。",
      },
      {
        en: "She explains her choice: although cycling is cheaper, the bus is more convenient for this visit. She prefers it because it saves time and makes carrying the tools easier.",
        zh: "她解释了自己的选择：虽然骑车更便宜，但这次坐公交更方便。她更喜欢公交，因为省时，也更便于携带工具。",
      },
      {
        en: "The group chooses the bus, so everyone can travel together. They may cycle on a later visit. A good discussion can recognise another opinion without losing its own clear conclusion.",
        zh: "小组选了公交，因此大家可以一起出发。他们也许会在以后的活动中骑车。好的讨论可以承认另一种意见，同时保留清楚的结论。",
      },
    ],
    grammar: [
      {
        title: "because 给理由，so 给结果",
        explanation:
          "Because 连接理由，so 连接由此产生的结果。本单元先练每句清晰选择一个逻辑连接。",
        examples: [
          {
            en: "I take the bus because the tools are heavy.",
            zh: "我坐公交，因为工具很重。",
          },
          {
            en: "The tools are heavy, so I take the bus.",
            zh: "工具很重，所以我坐公交。",
          },
        ],
        contrast: {
          wrong: "Because the tools are heavy, so I take the bus.",
          correct: "The tools are heavy, so I take the bus.",
          reason:
            "在这组基础完整句里，用一个连接方式把原因和结果说清楚，避免 because 与 so 重复。",
        },
      },
      {
        title: "although 承认限制或另一面",
        explanation: "Although 从句承认一个事实，主句仍给出不同结果或选择。",
        examples: [
          {
            en: "Although it costs more, the bus saves time.",
            zh: "虽然费用更高，但公交省时。",
          },
          {
            en: "Although I like cycling, I will take the bus today.",
            zh: "虽然我喜欢骑车，但今天会坐公交。",
          },
        ],
        contrast: {
          wrong: "Although cycling is cheaper, but the bus is convenient.",
          correct: "Although cycling is cheaper, the bus is convenient.",
          reason: "本单元的 although 让步结构不再重复加 but 连接同一主句。",
        },
      },
    ],
    retellCues: [
      "The garden task and two travel options",
      "The benefits of cycling",
      "The early start and heavy tools",
      "Sara's balanced reason and the group's decision",
    ],
    transferPrompt:
      "比较两个你关心的选择，例如住处、出行或学习方法。给出理由、承认限制，最后邀请对方补充。",
  },
  speaking: {
    prompt:
      "围绕一个实际选择说一段观点：说出两个方案、你的偏好及原因，用 although 承认另一面的优点，再说明结论并邀请对方回应。",
    modelAnswer:
      "I prefer studying at the library because it helps me concentrate. Although studying at home is more convenient, I often stop to do other things. The library is farther away, so I plan two longer visits each week instead of going every day. This choice balances travel time and focus. It may not work for everyone. Where do you prefer to study, and what makes that place useful for you?",
    translation:
      "我更喜欢在图书馆学习，因为它帮助我集中注意力。虽然在家更方便，但我常会停下来做别的事情。图书馆较远，所以我计划每周去两次、每次时间长一点，而不是每天去。这个选择权衡了路程时间和专注程度。它不一定适合所有人。你更喜欢在哪里学习，那个地方对你有什么帮助？",
    checklist: [
      "我明确提出选择，并给出相关理由。",
      "我用 although 承认了另一个方案的优点或自己的限制。",
      "我的原因、结果和结论连贯，并给对方留出回应空间。",
    ],
    seconds: 90,
  },
});
