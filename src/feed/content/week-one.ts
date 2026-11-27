import type { ClipGroup } from "./types";

export const weekOneClipGroups: ClipGroup[] = [
  {
    unitId: "introductions",
    topic: "social",
    clips: [
      {
        title: "新同事见面，先说名字",
        first: ["Welcome! What should I call you?", "欢迎！我该怎么称呼你？"],
        last: [
          "Hi, Lin. I am happy you are here.",
          "你好，林。很高兴你来到这里。",
        ],
        wrong: ["Where is Lin?", "Lin is my neighbour."],
        explanation:
          "My name is Lin. 是介绍自己的名字；另外两句分别在问林在哪里、介绍邻居，不能回答怎样称呼你。",
      },
      {
        title: "聊天时介绍住在哪座城市",
        first: ["Which city do you live in now?", "你现在住在哪座城市？"],
        last: [
          "That is a lovely city. My aunt lives there.",
          "那是座很可爱的城市。我阿姨也住在那里。",
        ],
        wrong: ["I am visiting Chengdu.", "I work in a shop."],
        explanation:
          "I live in Chengdu. 说明现在居住的城市；visiting 表示正在游览，不能直接说明长期住在哪里。",
      },
      {
        title: "名字之后，聊聊身份",
        first: ["What do you do at the moment?", "你目前是做什么的？"],
        last: ["What subject do you like most?", "你最喜欢哪门科目？"],
        wrong: ["neighbour", "country"],
        explanation:
          "Student 是学生，描述这里说话者的身份；neighbour 是邻居，country 是国家，注意不要只记住开头的 I am。",
      },
    ],
  },
  {
    unitId: "preferences",
    topic: "social",
    clips: [
      {
        title: "从喜欢做饭开始一个话题",
        first: [
          "How do you like spending a quiet evening?",
          "安静的晚上你喜欢做什么？",
        ],
        last: ["What is your favourite thing to make?", "你最喜欢做哪道菜？"],
        wrong: ["I am cooking right now.", "I need a new cooker."],
        explanation:
          "I enjoy cooking. 表达平时喜欢的活动；am cooking 是此刻正在做饭，need a new cooker 是需要新厨具。",
      },
      {
        title: "回答之后，把问题问回去",
        first: [
          "I have a few hobbies outside work.",
          "工作之余，我有几个爱好。",
        ],
        last: ["I enjoy taking photos of birds.", "我喜欢给鸟拍照。"],
        wrong: ["What do you need?", "Where is my drawing?"],
        explanation:
          "What do you enjoy? 可以把兴趣话题继续下去，让对方分享；need 问的是需要什么，不是在问爱好。",
      },
      {
        title: "午饭后的一杯茶",
        first: ["What do you drink after lunch?", "午饭后你喝什么？"],
        last: ["Me too. Shall we make a pot?", "我也是。我们泡一壶好吗？"],
        wrong: ["soup", "bread"],
        explanation:
          "Tea 是茶，视频中 drink tea 表示喝茶；soup 是汤，bread 是面包，把词和下午喝茶的生活场景联系起来。",
      },
    ],
  },
  {
    unitId: "routine",
    topic: "life",
    clips: [
      {
        title: "说出你的起床时间",
        first: ["Do you get up early on workdays?", "工作日你起得早吗？"],
        last: [
          "That gives you time for breakfast.",
          "这样你就有时间吃早餐了。",
        ],
        wrong: ["I go to bed at seven.", "I get home at seven."],
        explanation:
          "Get up 是起床，go to bed 是上床睡觉，get home 是到家。相同的 seven 搭配不同动作，意思完全不同。",
      },
      {
        title: "见面前，问清几点开始",
        first: ["I have a class this evening.", "我今晚有一节课。"],
        last: [
          "At six, so I will leave at five.",
          "六点开始，所以我五点出发。",
        ],
        wrong: ["What time is it now?", "Where do you start?"],
        explanation:
          "What time do you start? 询问活动开始时间；What time is it now? 问现在几点，不能替代对课程安排的提问。",
      },
      {
        title: "用 morning 介绍日常习惯",
        first: ["How do you start your day?", "你的一天通常怎样开始？"],
        last: ["That sounds like a peaceful start.", "听起来是个平静的开始。"],
        wrong: ["evening", "afternoon"],
        explanation:
          "Morning 指早晨或上午。In the morning 表示在早晨，与 evening 晚上、afternoon 下午区分开。",
      },
    ],
  },
  {
    unitId: "ordering",
    topic: "life",
    clips: [
      {
        title: "餐厅里礼貌地要一份汤",
        first: [
          "Would you like something warm to eat?",
          "你想吃点热的东西吗？",
        ],
        last: [
          "Certainly. We have vegetable soup today.",
          "当然。今天有蔬菜汤。",
        ],
        wrong: ["Could I see the bill?", "Where is my spoon?"],
        explanation:
          "Could I have some soup? 用于礼貌提出食物需求；bill 是账单，spoon 是勺子，不能替代点汤的请求。",
      },
      {
        title: "给午餐加一杯果汁",
        first: [
          "What would you like to drink with your meal?",
          "你想配餐喝点什么？",
        ],
        last: ["Apple or orange juice?", "苹果汁还是橙汁？"],
        wrong: ["I would like the menu.", "I drink juice every morning."],
        explanation:
          "I’d like a glass of juice. 说明现在想点一杯果汁；drink every morning 只讲习惯，不能清楚说明这次点什么。",
      },
      {
        title: "不急着点单，先看菜单",
        first: ["Welcome! How can I help you?", "欢迎！有什么可以帮你的吗？"],
        last: ["Of course. Take your time choosing.", "当然。你可以慢慢选。"],
        wrong: ["receipt", "deadline"],
        explanation:
          "Menu 是菜单，Could I see the menu? 是请求查看菜单。Receipt 是收据，deadline 是截止时间，不属于这个请求。",
      },
    ],
  },
  {
    unitId: "shopping",
    topic: "life",
    clips: [
      {
        title: "付款前问能否刷卡",
        first: ["Your notebook is five pounds.", "你的笔记本是五英镑。"],
        last: ["Yes. Please put your card here.", "可以。请把卡放在这里。"],
        wrong: ["Can I have another notebook?", "Where did I put my card?"],
        explanation:
          "Can I pay by card? 询问付款方式；have another notebook 是再要一个笔记本，不能代替是否接受刷卡的提问。",
      },
      {
        title: "结账后记得要小票",
        first: ["Your payment has gone through.", "你的付款已经成功了。"],
        last: [
          "Here it is. Keep it in case you need it.",
          "给你。保留着，以备需要。",
        ],
        wrong: ["Could I have a cheaper one?", "Can I change the colour?"],
        explanation:
          "Receipt 是小票或收据，Could I have a receipt? 适合在付款后提出；更换颜色、找便宜款是其他购物意图。",
      },
      {
        title: "喜欢一个本子，先问价格",
        first: [
          "These notebooks come in three colours.",
          "这些笔记本有三种颜色。",
        ],
        last: ["Each one is five pounds.", "每本都是五英镑。"],
        wrong: ["size", "colour"],
        explanation:
          "Price 表示价格。What is the price of…? 询问商品多少钱，不是在问 size 尺寸或 colour 颜色。",
      },
    ],
  },
  {
    unitId: "directions",
    topic: "travel",
    clips: [
      {
        title: "问路时再确认远不远",
        first: ["The library is beside the river.", "图书馆在河边。"],
        last: ["No. It is only a five-minute walk.", "不远。步行只要五分钟。"],
        wrong: ["Is the river clean?", "What is the library called?"],
        explanation:
          "Is it far from here? 用来确认距离；对方用 five-minute walk 回答路程，询问名称或河水情况不能得到相同信息。",
      },
      {
        title: "用银行帮朋友找到公园",
        first: [
          "I can see the bank, but where is the park?",
          "我看见银行了，但公园在哪里？",
        ],
        last: [
          "Great. I just need to cross the road.",
          "太好了。我只需要过马路。",
        ],
        wrong: ["It opens at nine.", "It is a large bank."],
        explanation:
          "Opposite 表示在对面。It’s opposite the bank. 利用已经看见的地标说明公园位置，不是在介绍营业时间。",
      },
      {
        title: "街角，是一个好找的地标",
        first: ["Where can I buy some bread?", "我在哪里可以买到面包？"],
        last: ["I see it now. Thank you!", "我现在看见了。谢谢！"],
        wrong: ["river", "station"],
        explanation:
          "Corner 是街角或拐角。On the corner 说明商店所在的位置；这里不是 river 河流，也不是 station 车站。",
      },
    ],
  },
  {
    unitId: "clarifying",
    topic: "social",
    clips: [
      {
        title: "没听清时，请对方再说一次",
        first: [
          "Our group meets at quarter past eight.",
          "我们小组八点一刻集合。",
        ],
        last: [
          "Of course. We meet at eight fifteen.",
          "当然。我们八点十五分集合。",
        ],
        wrong: ["Could you leave now?", "Could you call me tomorrow?"],
        explanation:
          "Could you say that again? 是请求重复刚才的话，适合没有听清时使用；不是请对方离开或明天打电话。",
      },
      {
        title: "对方说太快，可以礼貌提出来",
        first: [
          "Let me explain all the steps to you.",
          "我来把所有步骤给你讲一下。",
        ],
        last: [
          "Certainly. Let us start with step one.",
          "当然。我们从第一步开始。",
        ],
        wrong: ["Could you speak louder?", "Could you stop the lesson?"],
        explanation:
          "More slowly 是更慢一些。Speak louder 是说大声一点，stop the lesson 是停止课程；听不清语速时要表达准确需求。",
      },
      {
        title: "确认地址，不靠猜测",
        first: [
          "The address is eighteen Baker Street.",
          "地址是贝克街十八号。",
        ],
        last: ["Sure. Eighteen Baker Street.", "当然。贝克街十八号。"],
        wrong: ["spell", "change"],
        explanation:
          "Repeat 是重复。Could you repeat the address? 请对方重说地址；spell 是逐字母拼写，change 是改变。",
      },
    ],
  },
];
