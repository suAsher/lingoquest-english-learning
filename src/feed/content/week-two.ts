import type { ClipGroup } from "./types";

export const weekTwoClipGroups: ClipGroup[] = [
  {
    unitId: "plans",
    topic: "social",
    clips: [
      {
        title: "约朋友见面，先问有没有空",
        first: [
          "I would love to show you the new park.",
          "我很想带你看看新公园。",
        ],
        last: ["Yes, after lunch would be great.", "有空，午饭后就很好。"],
        wrong: ["Are you at the park now?", "Do you like this calendar?"],
        explanation:
          "Are you available tomorrow? 问对方明天是否有空，适合开始约时间；at the park now 问的是现在的位置。",
      },
      {
        title: "确认一个双方都合适的时间",
        first: [
          "How about meeting outside the cafe at three?",
          "三点在咖啡馆外见面怎么样？",
        ],
        last: ["Perfect. I will see you there.", "太好了。到时在那里见。"],
        wrong: ["I work at that cafe.", "I do not know your name."],
        explanation:
          "That works for me. 表示这个安排对我合适；works 在这里不是“工作”，而是安排可行，别只按单个词翻译。",
      },
      {
        title: "用 available 自然地问时间",
        first: [
          "We need a time to talk about the trip.",
          "我们需要找个时间聊聊旅行。",
        ],
        last: [
          "I am busy then. What about Friday?",
          "我那时没空。周五怎么样？",
        ],
        wrong: ["late", "expensive"],
        explanation:
          "Available 在约时间时表示有空。对方即使没空，也可以再提出 Friday 这样的新时间，交流不必停在一个 no。",
      },
    ],
  },
  {
    unitId: "experiences",
    topic: "travel",
    clips: [
      {
        title: "讲讲昨天去了哪里",
        first: [
          "Did you do anything interesting this week?",
          "这周你做了什么有趣的事吗？",
        ],
        last: ["Which part did you like best?", "你最喜欢哪一部分？"],
        wrong: ["I visit it every week.", "I am going there tomorrow."],
        explanation:
          "Visited 和 yesterday 一起指向已经发生的参观；every week 表示习惯，going tomorrow 表示将来的计划。",
      },
      {
        title: "旅行结束，说说你的感受",
        first: ["How was your day by the sea?", "你在海边过得怎么样？"],
        last: [
          "I am glad you enjoyed the little trip.",
          "很高兴你喜欢这次小旅行。",
        ],
        wrong: ["I have no time today.", "I need a new watch."],
        explanation:
          "I had a good time. 表示玩得开心。这里的 time 是一段经历，并不是现在几点或需要一块手表。",
      },
      {
        title: "yesterday，让时间更清楚",
        first: [
          "Was that museum visit today or yesterday?",
          "那次参观博物馆是今天还是昨天？",
        ],
        last: [
          "Thanks. Now I know which day you mean.",
          "谢谢。现在我知道你指哪一天了。",
        ],
        wrong: ["tomorrow", "usually"],
        explanation:
          "Yesterday 表示昨天，帮助听者定位过去发生的事情；tomorrow 是明天，usually 是频率，都不能替代这里的日期信息。",
      },
    ],
  },
  {
    unitId: "health",
    topic: "life",
    clips: [
      {
        title: "不舒服时，说清一个症状",
        first: [
          "You look tired. Are you all right?",
          "你看起来很疲惫。还好吗？",
        ],
        last: ["Would you like help finding a doctor?", "需要帮你找医生吗？"],
        wrong: ["I have a meeting.", "I have a new notebook."],
        explanation:
          "I have a headache. 表达头痛这个症状；meeting 是会议，notebook 是笔记本。这里要先把哪里不舒服告诉对方。",
      },
      {
        title: "在陌生地方找到药店",
        first: ["Do you need help finding somewhere?", "你需要帮忙找地方吗？"],
        last: [
          "Yes, there is one next to the station.",
          "有，车站旁边就有一家。",
        ],
        wrong: ["Where did I leave my medicine?", "What time is your meeting?"],
        explanation:
          "Is there a pharmacy nearby? 询问附近是否有药店；nearby 是“在附近”，pharmacy 指药店，不是问某件药放在哪里。",
      },
      {
        title: "headache，是身体感受的词",
        first: [
          "Why are you resting in a quiet room?",
          "你为什么在安静的房间里休息？",
        ],
        last: [
          "Let me know if you want help contacting someone.",
          "如果你想联系别人求助，就告诉我。",
        ],
        wrong: ["breakfast", "appointment"],
        explanation:
          "Headache 是头痛；breakfast 是早餐，appointment 是预约。把 headache 放进 I have a headache. 这个完整句子中一起记。",
      },
    ],
  },
  {
    unitId: "study",
    topic: "life",
    clips: [
      {
        title: "把学习目标告诉同伴",
        first: [
          "What would you like to work on this year?",
          "今年你想在哪方面下功夫？",
        ],
        last: [
          "We can practise short conversations together.",
          "我们可以一起练习简短对话。",
        ],
        wrong: ["I forgot my English book.", "I am looking for the classroom."],
        explanation:
          "I want to improve my English. 表达提高英语的目标；忘带书、找教室是具体问题，不能直接回答今年想提升什么。",
      },
      {
        title: "遇到生词，主动请人解释",
        first: [
          "This sentence uses the word appointment.",
          "这个句子用了 appointment 这个词。",
        ],
        last: [
          "It means an arranged time to meet someone.",
          "它指和别人约好见面的时间。",
        ],
        wrong: ["Could you close the book?", "Could I borrow your pen?"],
        explanation:
          "Could you explain this word? 请求解释词义；close the book 是合上书，borrow your pen 是借笔，注意说清真正的困难。",
      },
      {
        title: "improve，表达想变得更好",
        first: [
          "Why did you join our speaking group?",
          "你为什么加入我们的口语小组？",
        ],
        last: [
          "We practise every Thursday after work.",
          "我们每周四下班后练习。",
        ],
        wrong: ["forget", "translate"],
        explanation:
          "Improve 表示提高、改善。Improve my English 是提高英语；forget 是忘记，translate 是翻译，不能表达相同学习目标。",
      },
    ],
  },
  {
    unitId: "work",
    topic: "life",
    clips: [
      {
        title: "接到任务，先确认截止时间",
        first: [
          "The poster needs one final check.",
          "海报还需要最后检查一次。",
        ],
        last: [
          "Please finish it by Thursday afternoon.",
          "请在周四下午前完成。",
        ],
        wrong: ["Where is the meeting room?", "Whose poster is this?"],
        explanation:
          "When is the deadline? 询问任务截止时间；Thursday afternoon 回答“什么时候”，不是会议室在哪或海报属于谁。",
      },
      {
        title: "告诉同事，你今天会发送",
        first: [
          "The email is ready for the team.",
          "发给团队的邮件已经准备好了。",
        ],
        last: [
          "Thanks. Please include the new schedule.",
          "谢谢。请附上新的日程安排。",
        ],
        wrong: ["I sent it last week.", "I cannot find the team."],
        explanation:
          "I’ll send it today. 等于 I will send it today，明确今天会采取的行动；sent last week 则表示上周已经发过。",
      },
      {
        title: "project，让工作话题有起点",
        first: [
          "What are you and your team working on?",
          "你和团队正在做什么？",
        ],
        last: [
          "Are you making a map or a short film?",
          "你们是在做地图，还是拍短片？",
        ],
        wrong: ["receipt", "pharmacy"],
        explanation:
          "Project 是项目，可以说明团队在做的事情。Receipt 是收据，pharmacy 是药店，都不能替代视频里的小组工作。",
      },
    ],
  },
  {
    unitId: "opinions",
    topic: "social",
    clips: [
      {
        title: "提出观点，给讨论一个方向",
        first: [
          "What do you think of practising in pairs?",
          "你觉得两人一组练习怎么样？",
        ],
        last: [
          "Yes, we both get more time to speak.",
          "是的，我们两个人都有更多开口的时间。",
        ],
        wrong: ["I cannot find this room.", "I used this book yesterday."],
        explanation:
          "I think this is useful. 表达对当前办法的看法；找不到房间、昨天用过书是别的信息，不是在评价两人练习。",
      },
      {
        title: "不同意见，也可以先理解",
        first: [
          "A longer lesson gives us more time to practise.",
          "更长的课能给我们更多练习时间。",
        ],
        last: [
          "Perhaps we can try that next week.",
          "也许我们可以下周试试那个办法。",
        ],
        wrong: ["I cannot see the classroom.", "I lost my notebook."],
        explanation:
          "I see your point. 表示理解对方的观点，不要求完全同意；see 在这里不是用眼睛看见一个房间。",
      },
      {
        title: "agree，把同意说完整",
        first: [
          "Short, daily practice is easier to keep up.",
          "每天短时间练习更容易坚持。",
        ],
        last: [
          "Let us choose a time we can both manage.",
          "我们选一个彼此都能安排的时间吧。",
        ],
        wrong: ["forget", "arrive"],
        explanation:
          "Agree 表示同意。I agree with you. 是回应对方看法的完整表达；forget 是忘记，arrive 是到达。",
      },
    ],
  },
  {
    unitId: "storytelling",
    topic: "travel",
    clips: [
      {
        title: "把故事接到下一步",
        first: [
          "You checked the map. What happened next?",
          "你查过地图了。接下来发生了什么？",
        ],
        last: [
          "Who helped you find the right street?",
          "是谁帮你找到正确街道的？",
        ],
        wrong: ["I will ask tomorrow.", "I always help my neighbour."],
        explanation:
          "Then, I asked for help. 用 then 连接下一件已经发生的事；will ask tomorrow 是未来计划，always help 是平时习惯。",
      },
      {
        title: "讲完小插曲，交代最后结果",
        first: [
          "You were late for the meeting. Was it all right?",
          "你开会迟到了。后来还好吗？",
        ],
        last: [
          "Good. I am happy it worked out.",
          "那就好。很高兴事情顺利解决了。",
        ],
        wrong: ["I have not left home yet.", "I do not know the ending."],
        explanation:
          "In the end, everything was fine. 用来交代故事最后的结果；不是还未出发，也不是不知道结局。",
      },
      {
        title: "first，先讲事情的第一步",
        first: [
          "How did you find the new cafe?",
          "你是怎样找到那家新咖啡馆的？",
        ],
        last: ["That was a good place to start.", "从这一步开始很合适。"],
        wrong: ["finally", "tomorrow"],
        explanation:
          "First 表示首先，帮助听者跟上事件顺序；finally 表示最后，tomorrow 表示明天，三者不能随意互换。",
      },
    ],
  },
];
