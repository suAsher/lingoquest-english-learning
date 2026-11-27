import type { ClipGroup } from "./types";

export const stageTwoClipGroups: ClipGroup[] = [
  {
    unitId: "present-actions",
    topic: "life",
    clips: [
      {
        title: "今天帮忙，平时做什么",
        first: [
          "What are you doing at the café today?",
          "你今天正在咖啡馆做什么？",
        ],
        last: ["The new wall colour looks lovely.", "墙的新颜色看起来很漂亮。"],
        wrong: ["I helped Mina last week.", "I will help Mina tomorrow."],
        explanation:
          "Right now 强调此刻的行动，用 I am helping Mina right now.；另外两句分别说过去和未来的帮助，不回答眼前正在做什么。",
      },
      {
        title: "把通常的工作说明白",
        first: [
          "Do you normally work in this café?",
          "你平时在这家咖啡馆工作吗？",
        ],
        last: [
          "Ah, you are only helping here today.",
          "明白了，你只是今天在这里帮忙。",
        ],
        wrong: ["I am buying a book now.", "I worked here last year."],
        explanation:
          "Usually work 用一般现在时介绍平时的工作地点。Buying a book now 是正在买书，worked here last year 是去年的情况，都没有说通常在哪里工作。",
      },
      {
        title: "通勤习惯里的 usually",
        first: [
          "How do you get to work most days?",
          "大多数日子你怎么去上班？",
        ],
        last: ["That is a good daily habit.", "那是一个不错的日常习惯。"],
        wrong: ["customer", "paint"],
        explanation:
          "Usually 表示通常，帮助听者把骑车理解为日常习惯；customer 是顾客，paint 是刷漆或画画。",
      },
    ],
  },
  {
    unitId: "quantity",
    topic: "life",
    clips: [
      {
        title: "做面包，问清面粉的量",
        first: [
          "Let's make bread for our neighbours.",
          "我们给邻居们做面包吧。",
        ],
        last: ["Half a bag will be enough.", "半袋就够了。"],
        wrong: ["How many bowls do we need?", "Where do we keep the bread?"],
        explanation:
          "问面粉本身的量，用 How much flour do we need?；many bowls 问的是碗数，where 则问存放地点。",
      },
      {
        title: "数量够用，就不用再买",
        first: ["Do we need to buy more bowls?", "我们需要再买一些碗吗？"],
        last: ["Then let us check the spoons.", "那我们检查一下勺子吧。"],
        wrong: ["We have no bowls.", "We need six more bowls."],
        explanation:
          "We have enough bowls. 明确说碗已经够用；另外两句分别表示没有碗和还要六个碗，与“够用”相反。",
      },
      {
        title: "还缺一种食材",
        first: ["Is the soup nearly ready?", "汤快做好了吗？"],
        last: ["What is missing? I can go shopping.", "缺什么？我可以去买。"],
        wrong: ["entrance", "customer"],
        explanation:
          "Ingredient 是食材。One more ingredient 表示还缺一种食材，不是缺入口 entrance 或顾客 customer。",
      },
    ],
  },
  {
    unitId: "past-events",
    topic: "life",
    clips: [
      {
        title: "找回之后，说出位置",
        first: ["Where did you find your umbrella?", "你在哪里找到了伞？"],
        last: ["I'm glad the worker kept it safe.", "很高兴员工妥善保管了它。"],
        wrong: ["I find it every morning.", "I will look for it tomorrow."],
        explanation:
          "Where did you find 询问过去在哪里找到，回答用 found 和 beside the door；其他选项说日常习惯或未来寻找，时间与问题不符。",
      },
      {
        title: "丢东西后，追问有没有打电话",
        first: [
          "I left my umbrella there yesterday.",
          "我昨天把伞落在那里了。",
        ],
        last: ["Yes, they checked beside the door.", "打了，他们查看了门边。"],
        wrong: ["Do you call every day?", "Are you calling tomorrow?"],
        explanation:
          "Did you call the café? 询问过去是否打过电话，did 后 call 用原形。另两句询问习惯或明天的安排。",
      },
      {
        title: "午饭后，我又返回了店里",
        first: [
          "What did you do after lunch yesterday?",
          "你昨天午饭后做了什么？",
        ],
        last: ["Did they still have your umbrella?", "他们还保管着你的伞吗？"],
        wrong: ["notice", "empty"],
        explanation:
          "Return 表示返回，句子用 returned 表达午饭后回到咖啡馆的过去动作；notice 是注意到，empty 是空的。",
      },
    ],
  },
  {
    unitId: "future-plans",
    topic: "social",
    clips: [
      {
        title: "向邻居介绍周六的计划",
        first: [
          "What is your plan for the library event?",
          "你们对图书馆活动有什么计划？",
        ],
        last: [
          "Lovely. I have several books to bring.",
          "太好了。我有好几本书可以带来。",
        ],
        wrong: [
          "We exchanged books last month.",
          "We are buying a new library.",
        ],
        explanation:
          "We are going to exchange books. 表达已经安排的换书计划；过去换过书和购买图书馆都不是这里的活动内容。",
      },
      {
        title: "发现少了标签，马上接下任务",
        first: [
          "These boxes need labels. I have none.",
          "这些箱子需要标签。我一个也没有。",
        ],
        last: [
          "Thanks. That is exactly what we need.",
          "谢谢。那正是我们需要的。",
        ],
        wrong: [
          "I brought visitors yesterday.",
          "I am going to sell the boxes.",
        ],
        explanation:
          "听到缺标签后说 I'll bring some labels.，是当场提供帮助。另两句没有回应当前缺标签的需要。",
      },
      {
        title: "在活动里做志愿者",
        first: [
          "What will you do at the book swap?",
          "你会在换书活动中做什么？",
        ],
        last: [
          "Visitors will appreciate a friendly welcome.",
          "来访者会喜欢友好的迎接。",
        ],
        wrong: ["invite", "label"],
        explanation:
          "Volunteer 在句子中表示做志愿者；invite 是邀请，label 作名词是标签。把 volunteer 与实际帮助来访者的任务联系起来。",
      },
    ],
  },
  {
    unitId: "comparisons",
    topic: "travel",
    clips: [
      {
        title: "两条路线，比较安静程度",
        first: [
          "Why do you prefer the river path?",
          "你为什么更喜欢河边小路？",
        ],
        last: ["Good. We can talk while we walk.", "很好。我们可以边走边聊。"],
        wrong: [
          "This route is the same as every road.",
          "The main road is noisier than every city.",
        ],
        explanation:
          "Quieter than the main road 清楚比较这条路线与主路的安静程度，为想聊天的选择提供具体理由。",
      },
      {
        title: "三个选项里，哪一个最快",
        first: [
          "We are late. Which option saves the most time?",
          "我们要迟到了。哪种选择最省时间？",
        ],
        last: [
          "Then let's check the next departure.",
          "那我们查一下下一班什么时候发车。",
        ],
        wrong: ["Every option takes an hour.", "The train was late yesterday."],
        explanation:
          "The fastest option 表示这些方案中最快的一项；另两句说所有方案耗时相同或昨天的晚点，无法回答今天哪个最省时。",
      },
      {
        title: "安静的街，适合早些出发",
        first: [
          "What is this street like before work?",
          "上班前这条街是什么样的？",
        ],
        last: [
          "Let's leave early and enjoy it.",
          "我们早些出发，享受这份安静吧。",
        ],
        wrong: ["crowded", "comfortable"],
        explanation:
          "Quiet 描述街道安静；crowded 表示拥挤，comfortable 表示舒适。Quiet 本身是原级，比较两条路时可以用 quieter。",
      },
    ],
  },
  {
    unitId: "requests-advice",
    topic: "social",
    clips: [
      {
        title: "需要借伞，先礼貌问自己能否借",
        first: ["The rain is getting heavier outside.", "外面的雨越来越大了。"],
        last: [
          "Of course. Bring it back this afternoon.",
          "当然可以。今天下午还给我就好。",
        ],
        wrong: ["Could you borrow my umbrella?", "You must buy an umbrella."],
        explanation:
          "Could I borrow your umbrella? 询问自己是否可以借对方的伞。Could you borrow my umbrella? 把借伞的人和物主换了方向。",
      },
      {
        title: "朋友不知道怎么办，给出建议",
        first: [
          "I want to use a room. What should I do?",
          "我想用一间房间。应该怎么办？",
        ],
        last: [
          "Good idea. They can check which rooms are free.",
          "好主意。他们能查看哪些房间空着。",
        ],
        wrong: ["You must never ask anyone.", "You should close every room."],
        explanation:
          "You should ask at reception. 给出可执行的建议；should 后 ask 用原形。不要把建议变成不合理的禁止或关闭所有房间的指令。",
      },
      {
        title: "先得到许可，再使用房间",
        first: [
          "Can your group meet in any room?",
          "你们的小组可以随便用任何房间吗？",
        ],
        last: [
          "The receptionist can check the room list.",
          "前台人员可以查看房间清单。",
        ],
        wrong: ["advice", "entrance"],
        explanation:
          "Permission 表示许可，need permission 说明要先获准；advice 是建议，entrance 是入口，不能替代许可这个意思。",
      },
    ],
  },
];
