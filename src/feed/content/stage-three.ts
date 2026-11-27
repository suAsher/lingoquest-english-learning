import type { ClipGroup } from "./types";

/** Original short dialogues: experience → background → conditions → precise, connected speech. */
export const stageThreeClipGroups: ClipGroup[] = [
  {
    unitId: "life-experiences",
    topic: "social",
    clips: [
      {
        title: "先问有没有过这种体验",
        first: [
          "I am looking for a new weekend activity.",
          "我在找一种新的周末活动。",
        ],
        last: ["No, but I would love to try it.", "没有，但我很想试一试。"],
        wrong: [
          "Will you try pottery tomorrow?",
          "Do you teach pottery every day?",
        ],
        explanation:
          "Have you ever tried pottery? 询问截至现在是否有过体验，不指定某个已结束的时间。",
      },
      {
        title: "接着聊具体的一次",
        first: [
          "When did you try pottery for the first time?",
          "你第一次尝试陶艺是什么时候？",
        ],
        last: ["What did you make in that class?", "你在那节课上做了什么？"],
        wrong: ["I will try it next month.", "I try it every morning."],
        explanation:
          "Last month 是明确的过去时间，使用 tried。回答时间后，还可以追问做了什么。",
      },
      {
        title: "经历会带来什么改变",
        first: [
          "Do you spend more time making things now?",
          "你现在花更多时间动手制作了吗？",
        ],
        last: [
          "It sounds like you found a hobby you enjoy.",
          "听起来你找到了一项喜欢的爱好。",
        ],
        wrong: ["address", "weather"],
        explanation:
          "Experience 在这里表示一次经历；整句把过去体验与现在的周末安排联系起来。",
      },
    ],
  },
  {
    unitId: "past-interruptions",
    topic: "life",
    clips: [
      {
        title: "灯灭之前，你正在做什么",
        first: [
          "What were you doing during the power cut?",
          "停电时，你在做什么？",
        ],
        last: [
          "Did you have enough light near the window?",
          "窗边的光线够用吗？",
        ],
        wrong: ["I am reading now.", "I will read after lunch."],
        explanation:
          "Was reading 交代过去正在进行的背景，when the lights went out 说明打断它的事件。",
      },
      {
        title: "把等待的背景说清楚",
        first: [
          "What were you doing while the librarian checked the room?",
          "图书管理员检查房间时，你们在做什么？",
        ],
        last: [
          "Staying together was the sensible thing to do.",
          "待在一起是明智的做法。",
        ],
        wrong: [
          "We will wait outside tomorrow.",
          "We wait here every morning.",
        ],
        explanation:
          "Were waiting 表达过去那段时间正在进行的活动；while 把它与检查房间联系起来。",
      },
      {
        title: "突然发生的一件事",
        first: [
          "Was your study session quiet the whole time?",
          "你们整个学习过程一直很平静吗？",
        ],
        last: ["That must have been quite a surprise.", "那一定让人很意外。"],
        wrong: ["usually", "quietly"],
        explanation:
          "Suddenly 表示突然，用于引出意外变化，不表示经常或安静地。",
      },
    ],
  },
  {
    unitId: "future-conditions",
    topic: "travel",
    clips: [
      {
        title: "下雨也有下一步",
        first: [
          "What is our backup plan for Saturday?",
          "周六我们的备用计划是什么？",
        ],
        last: [
          "Great, I will bring a small board game.",
          "好，我会带一个小桌游。",
        ],
        wrong: ["We met at the café yesterday.", "It rains every winter."],
        explanation:
          "If it rains 是可能的未来条件，we will meet 是相应行动。说明备用方案比只说天气更有帮助。",
      },
      {
        title: "好转后再出发",
        first: [
          "Do we have to stay inside all day?",
          "我们必须整天待在室内吗？",
        ],
        last: [
          "Then let's check the sky after lunch.",
          "那我们午饭后看看天气吧。",
        ],
        wrong: ["We went outside last night.", "The weather never changes."],
        explanation:
          "先说未来行动，再用 if the weather improves 说明条件；if 从句在这里用现在时。",
      },
      {
        title: "先看预报，再定方案",
        first: ["Why are you packing an umbrella?", "你为什么装了一把伞？"],
        last: [
          "I will take one too, just in case.",
          "那我也带一把，以防万一。",
        ],
        wrong: ["receipt", "appointment"],
        explanation:
          "Forecast 在这里是天气预报。May rain 表示可能下雨，尚未确定。",
      },
    ],
  },
  {
    unitId: "relative-details",
    topic: "travel",
    clips: [
      {
        title: "是哪一个包",
        first: [
          "There are several dark bags on this shelf.",
          "这个架子上有几个深色包。",
        ],
        last: [
          "This one matches. Can you describe something inside?",
          "这个符合描述。你能说出里面的一样东西吗？",
        ],
        wrong: [
          "I need any bag at all.",
          "The red strap belongs to the station.",
        ],
        explanation:
          "That has a red strap 为 bag 补充识别信息；接着核对内部物品能帮助确认主人。",
      },
      {
        title: "是哪位帮助者",
        first: [
          "Who showed you where to find your bag?",
          "谁告诉你去哪里找包的？",
        ],
        last: [
          "I will thank her before we leave.",
          "我们离开前，我会向她道谢。",
        ],
        wrong: [
          "She will help me next year.",
          "She is looking for a different bag.",
        ],
        explanation:
          "Who helped me 说明具体是哪一个人。Who 在从句里已作主语，不再加 she。",
      },
      {
        title: "细节帮你认出目标",
        first: [
          "The red strap and green notebook match your description.",
          "红色背带和绿色笔记本符合你的描述。",
        ],
        last: [
          "Let's confirm the owner before handing it over.",
          "交还之前，我们先确认一下主人吧。",
        ],
        wrong: ["forget", "borrow"],
        explanation:
          "Identify 表示识别、确认。认领物品时应给出可区分的细节，而不是随便拿一个。",
      },
    ],
  },
  {
    unitId: "reported-messages",
    topic: "social",
    clips: [
      {
        title: "转达新的会议日",
        first: [
          "What did Nora say about our next meeting?",
          "Nora 对我们下次会议说了什么？",
        ],
        last: ["Thanks. I will update my calendar.", "谢谢。我会更新日历。"],
        wrong: [
          "She asked me to cancel every meeting.",
          "She said she had no calendar.",
        ],
        explanation:
          "用 said that 转述过去收到的信息，保留 Friday 这一关键日期。",
      },
      {
        title: "别把谁做什么转错",
        first: [
          "Did Ben offer to help with the meeting?",
          "Ben 提出帮忙安排会议了吗？",
        ],
        last: [
          "Good, then everyone will know where to go.",
          "好，那每个人就知道该去哪里了。",
        ],
        wrong: [
          "He said I should delete the address.",
          "He said he had lost every message.",
        ],
        explanation:
          "He said he would send… 从过去视角转述 Ben 的承诺，would 后接原形 send。",
      },
      {
        title: "口信里最重要的信息",
        first: [
          "Did Nora confirm which day we should meet?",
          "Nora 确认我们应该哪天见面了吗？",
        ],
        last: [
          "I will check that message before making plans.",
          "安排计划之前，我会查看那条消息。",
        ],
        wrong: ["shelter", "strap"],
        explanation:
          "Message 表示消息、口信。这里说消息确认了周五，不要把日期转错。",
      },
    ],
  },
  {
    unitId: "connected-opinions",
    topic: "life",
    clips: [
      {
        title: "承认优点，再说明选择",
        first: [
          "Why not cycle to the garden? It costs less.",
          "为什么不骑车去花园呢？那更省钱。",
        ],
        last: [
          "I agree, especially when we carry heavy tools.",
          "我同意，尤其是我们要带较重的工具时。",
        ],
        wrong: [
          "Although the bus is cheaper, cycling is more convenient.",
          "Both options cost the same and take the same time.",
        ],
        explanation:
          "Although 承认骑车便宜，再说明公交更方便，是有权衡的观点表达。",
      },
      {
        title: "偏好后面，加一个原因",
        first: [
          "Which way would you choose for today's trip?",
          "今天这次出行，你会选择哪种方式？",
        ],
        last: [
          "That makes sense. We need to arrive early.",
          "有道理。我们需要早到。",
        ],
        wrong: [
          "I prefer cycling because it costs less.",
          "I will walk because the garden is nearby.",
        ],
        explanation:
          "Because it saves time 给出与出行有关的理由，让对方理解选择。",
      },
      {
        title: "让选择符合这次的情况",
        first: [
          "Should we always use the same way to travel?",
          "我们出行应该总用同一种方式吗？",
        ],
        last: [
          "Let's compare the time, cost, and things we carry.",
          "我们比较一下时间、费用和需要携带的物品吧。",
        ],
        wrong: ["receipt", "forecast"],
        explanation:
          "Choice 表示选择。这里强调根据情境比较方案，不把一次偏好当成永远唯一的答案。",
      },
    ],
  },
];
