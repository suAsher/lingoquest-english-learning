import type { ReaderPassage } from "../types";
import { g, q, s } from "./shared";

type Authored = Omit<ReaderPassage, "checkSegments">;

export const sentencePassages: Authored[] = [
  {
    id: "business-trip",
    titleZh: "第一次出差",
    titleEn: "My First Business Trip",
    stage: "sentences",
    sentences: [
      s(
        "Last month, | I went on my first business trip | to Shanghai.",
        "上个月，我第一次去上海出差。",
      ),
      s(
        "My manager asked me | to meet a customer | and explain our new product.",
        "经理让我去见一位客户，介绍我们的新产品。",
      ),
      s(
        "I was nervous, | so I practiced my presentation | on the plane.",
        "我很紧张，所以在飞机上练习了演示。",
      ),
      s(
        "The hotel was close to the office, | which saved me a lot of time.",
        "酒店离办公室很近，帮我省了很多时间。",
      ),
      s(
        "On the first day, | the meeting started late | because of a power cut.",
        "第一天因为停电，会议推迟开始了。",
      ),
      s(
        "While we were waiting, | the customer and I talked | about food and travel.",
        "等待的时候，我和客户聊了聊美食和旅行。",
      ),
      s(
        "That small talk | made the meeting much easier.",
        "那段闲聊让会议轻松了很多。",
      ),
      s(
        "When I finally gave my presentation, | I spoke slowly | and checked that they understood.",
        "终于做演示时，我说得很慢，并确认他们听懂了。",
      ),
      s(
        "They asked good questions, | and I answered most of them.",
        "他们提了很好的问题，大部分我都回答了。",
      ),
      s(
        "For the rest, | I promised to send details | by email.",
        "剩下的问题，我答应通过邮件发送细节。",
      ),
    ],
    glossary: [
      g("business trip", "出差"),
      g("manager", "经理"),
      g("explain", "解释，介绍"),
      g("product", "产品"),
      g("nervous", "紧张的"),
      g("presentation", "演示，演讲"),
      g("saved me a lot of time", "帮我省了很多时间"),
      g("power cut", "停电"),
      g("small talk", "闲聊，寒暄"),
      g("promised", "答应，承诺"),
      g("details", "细节"),
    ],
    preview: ["business trip", "nervous", "presentation", "small talk"],
    questions: [
      q(
        "会议为什么推迟开始？",
        ["客户迟到了", "停电了", "飞机晚点了"],
        1,
        "原文是 the meeting started late because of a power cut。",
      ),
      q(
        "没回答的问题，作者打算怎么处理？",
        ["下次见面再说", "通过邮件发送细节", "请经理回答"],
        1,
        "原文是 I promised to send details by email。",
      ),
    ],
  },
  {
    id: "new-phone",
    titleZh: "换手机",
    titleEn: "Buying a New Phone",
    stage: "sentences",
    sentences: [
      s(
        "My old phone was five years old, | and the battery died | very quickly.",
        "我的旧手机用了五年，电池掉电很快。",
      ),
      s(
        "So last weekend, | I decided to buy a new one.",
        "所以上周末，我决定买一部新的。",
      ),
      s(
        "I compared three models | online | before I went to the store.",
        "去店里之前，我先在网上比较了三款机型。",
      ),
      s(
        "The most expensive one | had the best camera, | but it was too big.",
        "最贵的那款相机最好，但太大了。",
      ),
      s(
        "The cheapest one | was light, | but its screen was not very clear.",
        "最便宜的那款很轻，但屏幕不太清晰。",
      ),
      s(
        "In the end, | I chose the one in the middle.",
        "最后，我选了价格居中的那款。",
      ),
      s(
        "The salesperson helped me | move my photos and contacts | to the new phone.",
        "店员帮我把照片和联系人转到了新手机上。",
      ),
      s(
        "It took about half an hour, | so I had a coffee | while I waited.",
        "大约花了半小时，所以我边等边喝了杯咖啡。",
      ),
      s(
        "Now my phone lasts | the whole day, | and my photos look much better.",
        "现在手机能撑一整天，照片也好看多了。",
      ),
      s("I am glad | I did some research first.", "我很庆幸自己先做了功课。"),
    ],
    glossary: [
      g("battery", "电池"),
      g("decided", "决定了"),
      g("compared", "比较了"),
      g("models", "型号，机型"),
      g("expensive", "贵的"),
      g("screen", "屏幕"),
      g("In the end", "最后"),
      g("salesperson", "店员，销售员"),
      g("contacts", "联系人"),
      g("lasts", "持续，撑（多久）"),
      g("research", "调查，做功课"),
    ],
    preview: ["compared", "screen", "In the end", "research"],
    questions: [
      q(
        "作者最后选了哪一款？",
        ["最贵的", "最便宜的", "价格居中的"],
        2,
        "原文是 I chose the one in the middle。",
      ),
      q(
        "店员帮了什么忙？",
        ["给了折扣", "转移照片和联系人", "修好了旧手机"],
        1,
        "原文是 move my photos and contacts to the new phone。",
      ),
    ],
  },
  {
    id: "dinner-with-leo",
    titleZh: "和朋友吃晚饭",
    titleEn: "Dinner with Leo",
    stage: "sentences",
    sentences: [
      s(
        "On Friday, | my friend Leo and I | had dinner at a new restaurant.",
        "周五，我和朋友 Leo 在一家新餐厅吃晚饭。",
      ),
      s(
        "I booked a table for seven o'clock, | but Leo was twenty minutes late.",
        "我订了七点的位子，但 Leo 迟到了二十分钟。",
      ),
      s(
        'He sent me a message: | "Sorry, the bus is stuck in traffic."',
        "他给我发消息：“抱歉，公交车堵在路上了。”",
      ),
      s(
        "While I was waiting, | I read the menu | and chose a few dishes.",
        "等他的时候，我看了菜单，选了几道菜。",
      ),
      s(
        "When he arrived, | we ordered noodles, fish, | and a salad to share.",
        "他到了以后，我们点了面条、鱼和一份一起吃的沙拉。",
      ),
      s(
        "The food was delicious, | but the music was a little too loud.",
        "菜很好吃，但音乐有点太吵了。",
      ),
      s(
        "We asked the waiter | if we could move | to a quieter table.",
        "我们问服务员能不能换到安静点的桌子。",
      ),
      s("He found us a seat | by the window.", "他给我们找了一个靠窗的座位。"),
      s(
        "We talked for two hours | about work, movies, | and our plans for the summer.",
        "我们聊了两个小时，聊工作、电影和夏天的计划。",
      ),
      s(
        "Before we left, | we agreed to meet again | next month.",
        "离开前，我们约好下个月再聚。",
      ),
    ],
    glossary: [
      g("booked", "预订了"),
      g("stuck in traffic", "堵车"),
      g("menu", "菜单"),
      g("dishes", "菜"),
      g("to share", "一起分着吃"),
      g("delicious", "好吃的"),
      g("loud", "吵的，大声的"),
      g("waiter", "服务员"),
      g("quieter", "更安静的"),
      g("by the window", "靠窗"),
      g("agreed", "约定，同意"),
    ],
    preview: ["booked", "stuck in traffic", "delicious", "agreed"],
    questions: [
      q(
        "Leo 为什么迟到？",
        ["忘了时间", "公交车堵车", "走错了餐厅"],
        1,
        "原文是 the bus is stuck in traffic。",
      ),
      q(
        "他们为什么换桌子？",
        ["桌子太小", "音乐太吵", "太冷了"],
        1,
        "原文是 the music was a little too loud。",
      ),
    ],
  },
  {
    id: "moving-a-meeting",
    titleZh: "调整会议时间",
    titleEn: "Moving a Meeting",
    stage: "sentences",
    sentences: [
      s(
        "On Monday morning, | I got an email from a customer | named Ms. Chen.",
        "周一早上，我收到一位客户陈女士的邮件。",
      ),
      s(
        "She asked to move our Wednesday meeting | because she had to fly to Beijing.",
        "她因为要飞北京，请求调整周三的会议。",
      ),
      s(
        "I checked my calendar | and found two free times | later in the week.",
        "我查了日历，发现这周晚些时候有两个空档。",
      ),
      s(
        'I wrote back: | "Would Thursday at ten | or Friday at three | work for you?"',
        "我回复：“周四十点或周五三点，您方便吗？”",
      ),
      s(
        "She replied an hour later | and chose Friday afternoon.",
        "一小时后她回复了，选了周五下午。",
      ),
      s(
        "I sent her a new meeting invitation | and updated the agenda.",
        "我给她发了新的会议邀请，并更新了议程。",
      ),
      s(
        "I also told my team | about the change, | so nobody would go to the wrong meeting.",
        "我也把变动告诉了团队，以免有人去错会议。",
      ),
      s(
        "On Friday, | everyone joined on time, | and we finished early.",
        "周五大家都准时参加，会议提前结束了。",
      ),
      s(
        "Ms. Chen thanked me | for being flexible.",
        "陈女士感谢我的灵活安排。",
      ),
    ],
    glossary: [
      g("calendar", "日历"),
      g("free times", "空闲时间"),
      g("wrote back", "回复了"),
      g("work for you", "对你方便，你可以吗"),
      g("replied", "回复了"),
      g("invitation", "邀请"),
      g("agenda", "议程"),
      g("on time", "准时"),
      g("flexible", "灵活的"),
    ],
    preview: ["calendar", "work for you", "agenda", "flexible"],
    questions: [
      q(
        "陈女士为什么要改时间？",
        ["她生病了", "她要飞北京", "她忘了会议"],
        1,
        "原文是 because she had to fly to Beijing。",
      ),
      q(
        "会议最后改到了什么时候？",
        ["周四十点", "周五下午", "下周一"],
        1,
        "原文是 chose Friday afternoon。",
      ),
    ],
  },
];
