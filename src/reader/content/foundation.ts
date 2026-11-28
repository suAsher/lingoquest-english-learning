import type { ReaderPassage } from "../types";
import { g, q, s } from "./shared";

type Authored = Omit<ReaderPassage, "checkSegments">;

export const foundationPassages: Authored[] = [
  {
    id: "my-morning",
    titleZh: "我的早晨",
    titleEn: "My Morning",
    stage: "foundation",
    sentences: [
      s(
        "I get up | at half past six | every morning.",
        "我每天早上六点半起床。",
      ),
      s(
        "First, | I open the window | and drink a glass of water.",
        "首先，我打开窗户，喝一杯水。",
      ),
      s(
        "Then I take a quick shower | and get dressed.",
        "然后我快速洗个澡，穿好衣服。",
      ),
      s(
        "For breakfast, | I usually have eggs and toast.",
        "早餐我通常吃鸡蛋和吐司。",
      ),
      s(
        "I check the weather | on my phone | while I eat.",
        "我边吃边用手机看天气。",
      ),
      s(
        "If it is going to rain, | I take an umbrella.",
        "如果要下雨，我就带把伞。",
      ),
      s("I leave home | at a quarter to eight.", "我七点四十五分出门。"),
      s(
        "The walk to the station | takes about ten minutes.",
        "走到车站大约十分钟。",
      ),
      s(
        "My routine is simple, | but it helps me | start the day calmly.",
        "我的日常很简单，但能让我平静地开始一天。",
      ),
    ],
    glossary: [
      g("half past six", "六点半"),
      g("get dressed", "穿好衣服"),
      g("usually", "通常"),
      g("toast", "吐司"),
      g("weather", "天气"),
      g("umbrella", "雨伞"),
      g("a quarter to eight", "差一刻八点（7:45）"),
      g("routine", "日常习惯"),
      g("calmly", "平静地"),
    ],
    preview: ["half past six", "get dressed", "umbrella", "routine"],
    questions: [
      q(
        "作者通常几点出门？",
        ["六点半", "七点四十五分", "八点一刻"],
        1,
        "原文是 I leave home at a quarter to eight，a quarter to eight 指差一刻八点。",
      ),
      q(
        "要下雨时作者会怎么做？",
        ["在家工作", "带一把伞", "打车去车站"],
        1,
        "原文是 If it is going to rain, I take an umbrella。",
      ),
    ],
  },
  {
    id: "new-coworker",
    titleZh: "新同事",
    titleEn: "A New Coworker",
    stage: "foundation",
    sentences: [
      s(
        "Today | a new coworker joined our team.",
        "今天一位新同事加入了我们团队。",
      ),
      s(
        "Her name is Mia, | and she sits next to me.",
        "她叫 Mia，坐在我旁边。",
      ),
      s(
        "She comes from a small town | near the sea.",
        "她来自海边的一个小镇。",
      ),
      s(
        "At lunch, | I showed her | the cafe on the first floor.",
        "午饭时我带她去了一楼的咖啡馆。",
      ),
      s(
        "She ordered soup | and asked me | about our work.",
        "她点了汤，问了我们的工作。",
      ),
      s(
        "I told her | that we help customers | with their computers.",
        "我告诉她，我们帮客户解决电脑问题。",
      ),
      s(
        "She listened carefully | and wrote down | a few notes.",
        "她认真地听，还记了几条笔记。",
      ),
      s(
        'After lunch, | she said, | "Thanks for showing me around."',
        "午饭后她说：“谢谢你带我四处看看。”",
      ),
      s("I think | we will work well together.", "我觉得我们会合作得很好。"),
    ],
    glossary: [
      g("coworker", "同事"),
      g("joined", "加入了"),
      g("next to", "在……旁边"),
      g("ordered", "点了（餐）"),
      g("customers", "客户"),
      g("carefully", "认真地"),
      g("wrote down", "写下，记下"),
      g("showing me around", "带我四处看看"),
      g("work well together", "合作得好"),
    ],
    preview: ["coworker", "next to", "customers", "showing me around"],
    questions: [
      q(
        "Mia 坐在哪里？",
        ["作者旁边", "一楼咖啡馆", "会议室里"],
        0,
        "原文是 she sits next to me。",
      ),
      q(
        "作者的团队做什么工作？",
        ["卖咖啡", "帮客户解决电脑问题", "教英语"],
        1,
        "原文是 we help customers with their computers。",
      ),
    ],
  },
  {
    id: "saturday-market",
    titleZh: "周六逛市场",
    titleEn: "Saturday at the Market",
    stage: "foundation",
    sentences: [
      s(
        "On Saturday morning, | I go to the market | near my home.",
        "周六早上，我去家附近的市场。",
      ),
      s("I always bring | my own bag.", "我总是自带购物袋。"),
      s(
        "First, | I buy fruit: | apples, bananas, | and some grapes.",
        "我先买水果：苹果、香蕉和一些葡萄。",
      ),
      s(
        "The grapes look fresh, | but they are a bit expensive.",
        "葡萄看起来很新鲜，但有点贵。",
      ),
      s('I ask the seller, | "How much are they?"', "我问摊主：“多少钱？”"),
      s("He says | they are eight dollars a box.", "他说八美元一盒。"),
      s(
        "I buy one box | and some vegetables | for the week.",
        "我买了一盒，还买了这周要吃的蔬菜。",
      ),
      s(
        "My bag gets heavy, | so I take a taxi home.",
        "袋子变重了，所以我打车回家。",
      ),
      s(
        "Shopping at the market | takes time, | but I enjoy it.",
        "在市场买东西花时间，但我很喜欢。",
      ),
    ],
    glossary: [
      g("market", "市场"),
      g("my own bag", "自己的袋子"),
      g("grapes", "葡萄"),
      g("fresh", "新鲜的"),
      g("a bit expensive", "有点贵"),
      g("seller", "卖家，摊主"),
      g("How much", "多少钱"),
      g("vegetables", "蔬菜"),
      g("heavy", "重的"),
      g("enjoy", "喜欢，享受"),
    ],
    preview: ["market", "fresh", "a bit expensive", "vegetables"],
    questions: [
      q(
        "一盒葡萄多少钱？",
        ["八美元", "十八美元", "八十美元"],
        0,
        "原文是 they are eight dollars a box。",
      ),
      q(
        "作者为什么打车回家？",
        ["下雨了", "袋子太重", "市场太远"],
        1,
        "原文是 My bag gets heavy, so I take a taxi home。",
      ),
    ],
  },
  {
    id: "asking-the-way",
    titleZh: "问路",
    titleEn: "Asking the Way",
    stage: "foundation",
    sentences: [
      s(
        "Last week, | I got lost | in a new part of the city.",
        "上周，我在城市里一个陌生的地方迷路了。",
      ),
      s(
        "My phone battery was dead, | so I could not use the map.",
        "我的手机没电了，所以用不了地图。",
      ),
      s(
        "I saw a woman | with a dog | and walked up to her.",
        "我看到一位牵着狗的女士，就走了过去。",
      ),
      s(
        '"Excuse me, | how do I get to | the train station?"',
        "“打扰一下，请问火车站怎么走？”",
      ),
      s(
        "She smiled | and pointed down the street.",
        "她笑了笑，指向街道那头。",
      ),
      s(
        '"Go straight | for two blocks | and turn left | at the bank."',
        "“直走两个街区，在银行那里左转。”",
      ),
      s(
        '"The station is | across from a big park."',
        "“车站在一个大公园对面。”",
      ),
      s(
        "I thanked her | and followed her directions.",
        "我谢过她，按她指的路走。",
      ),
      s(
        "Ten minutes later, | I was on the train.",
        "十分钟后，我已经坐上了火车。",
      ),
    ],
    glossary: [
      g("got lost", "迷路了"),
      g("battery", "电池"),
      g("dead", "（电池）没电的"),
      g("Excuse me", "打扰一下"),
      g("how do I get to", "怎么去……"),
      g("pointed", "指向"),
      g("Go straight", "直走"),
      g("blocks", "街区"),
      g("turn left", "左转"),
      g("across from", "在……对面"),
      g("directions", "指路，方向"),
    ],
    preview: ["got lost", "Excuse me", "turn left", "across from"],
    questions: [
      q(
        "作者为什么不能用地图？",
        ["手机没电了", "看不懂地图", "地图太旧"],
        0,
        "原文是 My phone battery was dead。",
      ),
      q(
        "火车站在哪里？",
        ["银行旁边", "大公园对面", "街道尽头的商店里"],
        1,
        "原文是 The station is across from a big park。",
      ),
    ],
  },
];
