import type { MicroCourse } from "../experience/types";
import type { Exercise } from "../learning/types";

type Check = Omit<Exercise, "id">;

function checkpoint(id: string, title: string, checks: Check[]): MicroCourse {
  return {
    id,
    title: `${title} · 换场景自测`,
    subtitle:
      "把学过的词句用到没练过的小情景里。允许重试，完成记录不代表英语等级。",
    emoji: "🧭",
    minutes: 8,
    phraseIds: [],
    slides: [
      {
        title: "换一个场景，看看能否自己理解和回应",
        body: "这里不重复单元原题。先读清人物、时间和交流目标，再使用学过的句型。答错可以看解释再试；完成只记录本次六项检查，不是考试成绩或口语评分。",
        en: "Read the situation. Listen for the key information. Choose or build a useful response.",
        zh: "读懂情景，听出关键信息，选择或组织一个有用的回应。",
        tip: "完成后，再试着不看选项，用自己的话说一个相似情景。",
      },
    ],
    checks: checks.map((check, index) => ({
      ...check,
      id: `${id}-check-${index + 1}`,
    })),
  };
}

const foundationChecks: Check[] = [
  {
    type: "choice",
    prompt: "读一张新的介绍卡：Nora 现在住在哪里？",
    english: "Nora is a nurse. She is from Suzhou, and she lives in Nanjing.",
    translation: "诺拉是一名护士。她来自苏州，现在住在南京。",
    options: ["Suzhou", "Nanjing", "Nora"],
    answer: "Nanjing",
    explanation:
      "Lives in 后面说明现在住在哪里；from 介绍来源，二者不能混为一谈。",
  },
  {
    type: "listen",
    prompt: "听一位新客人的请求：他想要什么？",
    english: "Could I have a glass of water, please?",
    translation: "请给我一杯水，好吗？",
    options: ["tea", "coffee", "water"],
    answer: "water",
    explanation: "关键信息是 water。Could I have… 是礼貌提出需要的说法。",
  },
  {
    type: "build",
    prompt: "没有听清车站工作人员的话，拼出一个礼貌请求",
    english: "Could you say that again, please?",
    translation: "你能再说一遍吗？",
    options: ["Could", "you", "say", "that", "again,", "please?"],
    answer: "Could you say that again, please?",
    explanation:
      "用 Could you… 请求对方做一件事，say that again 表示再说一遍。",
  },
  {
    type: "choice",
    prompt: "读新路线：经过银行后，公园在哪一边？",
    english: "Walk past the bank. The park is on your left.",
    translation: "走过银行。公园在你的左边。",
    options: ["on your right", "behind the station", "on your left"],
    answer: "on your left",
    explanation: "On your left 表示在你的左边。先找目标地点 park，再判断方位。",
  },
  {
    type: "choice",
    prompt: "读 Bao 的近况：他什么时候去看望了奶奶？",
    english:
      "Yesterday, Bao visited his grandmother. They cooked lunch together.",
    translation: "昨天，鲍去看望了奶奶。他们一起做了午饭。",
    options: ["tomorrow", "yesterday", "every Friday"],
    answer: "yesterday",
    explanation:
      "Yesterday 是明确的过去时间，visited 与 cooked 描述已经发生的事情。",
  },
  {
    type: "choice",
    prompt: "对方说周四下班后有空，选一个时间合适的邀请",
    english: "I am free on Thursday after work.",
    translation: "我周四下班后有空。",
    options: [
      "Let's meet on Monday morning.",
      "Let's meet on Thursday evening.",
      "Let's meet next Tuesday at noon.",
    ],
    answer: "Let's meet on Thursday evening.",
    explanation:
      "回应邀请时要接住对方给出的时间；周四晚间符合周四下班后有空的信息。",
  },
];

const sentenceChecks: Check[] = [
  {
    type: "choice",
    prompt: "Mina 平时走路上班，今天正在乘公交。空格里选什么？",
    english: "Mina usually walks to work, but today she ____ the bus.",
    translation: "米娜平时走路上班，但今天她正在乘公交。",
    options: ["take", "is taking", "took"],
    answer: "is taking",
    explanation:
      "这里把平时习惯与今天正在进行的动作对照。She is taking 使用 be + 动词-ing。",
  },
  {
    type: "choice",
    prompt: "米饭不多了，但还有几个鸡蛋。哪一组数量表达适合可数的 eggs？",
    english: "There isn't much rice, but we have ____.",
    translation: "米饭不多了，但我们还有几个鸡蛋。",
    options: ["much eggs", "a little eggs", "a few eggs"],
    answer: "a few eggs",
    explanation:
      "Eggs 是复数可数名词，用 a few。Rice 是不可数名词，可用 much 或 a little。",
  },
  {
    type: "build",
    prompt: "向同事确认昨天是否寄出了包裹",
    english: "Did you send the parcel yesterday?",
    translation: "你昨天寄出包裹了吗？",
    options: ["Did", "you", "send", "the", "parcel", "yesterday?"],
    answer: "Did you send the parcel yesterday?",
    explanation:
      "过去时疑问句用 Did + 主语 + 动词原形；did 后面用 send，不用 sent。",
  },
  {
    type: "listen",
    prompt: "听一个新计划：他们准备哪一天修自行车？",
    english: "We are going to repair the bike on Sunday.",
    translation: "我们准备在周日修自行车。",
    options: ["Friday", "Sunday", "Wednesday"],
    answer: "Sunday",
    explanation: "Be going to 表示已有打算；on Sunday 给出计划的具体日期。",
  },
  {
    type: "choice",
    prompt: "长途汽车40元，火车90元。哪一句比较符合信息？",
    english: "The coach costs forty yuan. The train costs ninety yuan.",
    translation: "长途汽车票40元，火车票90元。",
    options: [
      "The coach is cheaper than the train.",
      "The train is cheaper than the coach.",
      "They cost the same.",
    ],
    answer: "The coach is cheaper than the train.",
    explanation:
      "40 比 90 少，用 cheaper than 比较价格；不要把比较对象的顺序颠倒。",
  },
  {
    type: "choice",
    prompt: "朋友加班后很疲惫，选一句语法正确的建议",
    english: "I am very tired after working late.",
    translation: "加班以后我很疲惫。",
    options: [
      "You should getting some rest.",
      "You should get some rest.",
      "You must to get some rest.",
    ],
    answer: "You should get some rest.",
    explanation:
      "Should 后接动词原形 get。建议休息时可以说 You should get some rest。",
  },
];

const connectedChecks: Check[] = [
  {
    type: "choice",
    prompt: "描述 Ari 去年夏天的一次旅行，哪一句时态合适？",
    english: "Ari has visited the island twice. One trip was last summer.",
    translation: "阿里去过那座岛两次，其中一次在去年夏天。",
    options: [
      "She has visited it last summer.",
      "She visits it last summer.",
      "She visited it last summer.",
    ],
    answer: "She visited it last summer.",
    explanation:
      "Has visited 可谈到现在为止的经历；明确说 last summer 的一次事件时，用一般过去时 visited。",
  },
  {
    type: "listen",
    prompt: "听一个意外事件：停电时，说话者正在做什么？",
    english: "I was making dinner when the lights went out.",
    translation: "停电时，我正在做晚饭。",
    options: ["making dinner", "turning on a light", "leaving the house"],
    answer: "making dinner",
    explanation:
      "Was making 表示当时正在进行的背景动作，went out 是打断它的事件。",
  },
  {
    type: "build",
    prompt: "组织一个真实可能发生的条件和结果：现在出发就能赶上公交",
    english: "If we leave now, we will catch the bus.",
    translation: "如果我们现在出发，就能赶上公交。",
    options: [
      "If",
      "we",
      "leave",
      "now,",
      "we",
      "will",
      "catch",
      "the",
      "bus.",
    ],
    answer: "If we leave now, we will catch the bus.",
    explanation:
      "这里的未来可能条件用 if + 一般现在时，结果用 will + 动词原形。",
  },
  {
    type: "choice",
    prompt: "用补充信息分清人物：谁找到了钥匙？",
    english:
      "The neighbour who lives upstairs found my keys. The neighbour downstairs lent me a phone.",
    translation: "住楼上的邻居找到了我的钥匙，住楼下的邻居借给我一部手机。",
    options: [
      "the neighbour downstairs",
      "the neighbour upstairs",
      "the phone owner at work",
    ],
    answer: "the neighbour upstairs",
    explanation:
      "Who lives upstairs 补充限定是哪位邻居；主句 found my keys 才是找钥匙的动作。",
  },
  {
    type: "choice",
    prompt: "同事 Maya（she）当时说“I am busy.”，现在转述她当时的话",
    english: "Maya said, 'I am busy.'",
    translation: "玛雅当时说：“我很忙。”",
    options: [
      "Maya said that I was busy.",
      "Maya said that she was busy.",
      "Maya said that she were busy.",
    ],
    answer: "Maya said that she was busy.",
    explanation:
      "转述 Maya 当时的状态时，I 改为 she，am 可随过去时 said 回移为 was。若强调现在仍有效，其他语境也可能保留现在时。",
  },
  {
    type: "choice",
    prompt: "把“尽管在下雨，露天市场仍然营业”连成一句",
    english: "It was raining. The outdoor market stayed open.",
    translation: "当时在下雨，露天市场仍然营业。",
    options: [
      "Because it was raining, the outdoor market closed.",
      "Although it was raining, the outdoor market stayed open.",
      "Although it was raining, the outdoor market stayed closed.",
    ],
    answer: "Although it was raining, the outdoor market stayed open.",
    explanation:
      "Although 表示让步：虽然下雨，市场仍开门。这里不是把下雨当成关门的原因。",
  },
];

export const stageCheckpoints = [
  checkpoint("checkpoint-foundation", "入门开口", foundationChecks),
  checkpoint("checkpoint-sentences", "句子进阶", sentenceChecks),
  checkpoint("checkpoint-connected", "连贯沟通", connectedChecks),
];
