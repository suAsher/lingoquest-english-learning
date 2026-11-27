import { buildSentenceUnit } from "./build-unit";

export const quantityUnit = buildSentenceUnit({
  id: "quantity",
  day: 16,
  title: "把数量说清楚",
  theme: "购物与准备",
  emoji: "🥣",
  goal: "区分可数和不可数名词，用 how many、how much 和 enough 准备一顿饭。",
  words: [
    {
      key: "ingredient",
      english: "ingredient",
      meaning: "原料；食材",
      phonetic: "/ɪnˈɡriːdiənt/",
      example: "We need one more ingredient.",
      translation: "我们还需要一种食材。",
    },
    {
      key: "flour",
      english: "flour",
      meaning: "面粉",
      phonetic: "/ˈflaʊə/",
      example: "There is some flour in the bag.",
      translation: "袋子里有一些面粉。",
    },
    {
      key: "bottle",
      english: "bottle",
      meaning: "瓶子；一瓶",
      phonetic: "/ˈbɒtəl/",
      example: "Please bring two bottles of water.",
      translation: "请带两瓶水来。",
    },
    {
      key: "enough",
      english: "enough",
      meaning: "足够的；足够",
      phonetic: "/ɪˈnʌf/",
      example: "There is enough soup for everyone.",
      translation: "汤足够每个人喝。",
    },
    {
      key: "how-much",
      english: "How much flour do we need?",
      meaning: "我们需要多少面粉？",
      phonetic: "/haʊ mʌtʃ ˈflaʊə də wi niːd/",
      example: "How much flour do we need for the bread?",
      translation: "做面包我们需要多少面粉？",
    },
    {
      key: "enough-bowls",
      english: "We have enough bowls.",
      meaning: "我们的碗够用。",
      phonetic: "/wi hæv ɪˈnʌf bəʊlz/",
      example: "We have enough bowls, but we need more spoons.",
      translation: "我们的碗够用，但还需要更多勺子。",
    },
  ],
  slides: [
    {
      title: "先看能不能直接数",
      body: "Bowl、onion 等可数名词有单复数；flour、water 在本课中作不可数名词。不能直接说 two flours 表示两份面粉，要借助数量或容器，例如 two bags of flour。",
      en: "We have six bowls and some flour.",
      zh: "我们有六个碗和一些面粉。",
      tip: "容器可以数，里面的物质通常用 of 连接：two bottles of water。",
    },
    {
      title: "多少与够不够",
      body: "How many 后接复数可数名词；how much 后接不可数名词。Enough 放在本课的名词前，说明数量满足需要；not enough 表示还不够。",
      en: "How many bowls do we need? Is there enough water?",
      zh: "我们需要多少个碗？水够吗？",
      tip: "先确定问的是 bowls 还是 water，再选择 many 或 much。",
    },
    {
      title: "从短文里核对采购清单",
      body: "社区午餐要招待六个人，现有六个碗、四把勺子和半袋面粉。不要把已有数量与需要补买的数量混在一起。",
      en: "There are six bowls but only four spoons. The flour is enough. Ben needs two more spoons and one onion.",
      zh: "有六个碗，但只有四把勺子。面粉够用。Ben 还需要两把勺子和一个洋葱。",
      tip: "读 only、more 和 enough 时，把每一种物品单独记录。",
    },
  ],
  checks: [
    {
      type: "choice",
      prompt: "想问需要多少鸡蛋，应选择哪个词组？",
      english: "____ eggs do we need?",
      translation: "我们需要多少鸡蛋？",
      options: ["How much", "How many", "How long"],
      answer: "How many",
      explanation:
        "Eggs 是复数可数名词，问数量用 How many；How much 在本课用于 flour 等不可数名词。",
    },
    {
      type: "listen",
      prompt: "听采购说明：还缺几把勺子？",
      english:
        "We have four spoons, but six people are coming. Please buy two more spoons.",
      translation: "我们有四把勺子，但会来六个人。请再买两把勺子。",
      options: ["Two.", "Four.", "Six."],
      answer: "Two.",
      explanation:
        "Six 是用餐人数，four 是已有勺子数，two more 是还要补的数量。",
    },
    {
      type: "build",
      prompt: "用容器表达水的数量",
      english: "We need two bottles of water.",
      translation: "我们需要两瓶水。",
      options: ["We", "need", "two", "bottles", "of", "water."],
      answer: "We need two bottles of water.",
      explanation:
        "数的是 bottles，所以用复数；water 作为物质名词放在 of 后，不加 s。",
    },
    {
      type: "choice",
      prompt: "根据短文，Ben 为什么不用买面粉？",
      english: "Half a bag is enough for their bread.",
      translation: "半袋面粉足够做他们的面包。",
      options: [
        "There is enough flour.",
        "Nobody wants bread.",
        "The shop has no flour.",
      ],
      answer: "There is enough flour.",
      explanation: "短文明确说半袋面粉已够用，并没有说不吃面包或商店没有面粉。",
    },
    {
      type: "choice",
      prompt: "在商店问牛奶数量，补全正确问句。",
      english: "How ____ milk would you like?",
      translation: "你想要多少牛奶？",
      options: ["many", "much", "any"],
      answer: "much",
      explanation:
        "Milk 在这里是不可数名词，问数量用 how much；如果问几盒牛奶则可问 how many cartons。",
    },
    {
      type: "build",
      prompt: "说明碗已足够，不用再买",
      english: "We have enough bowls for everyone.",
      translation: "我们的碗足够每个人用。",
      options: ["We", "have", "enough", "bowls", "for", "everyone."],
      answer: "We have enough bowls for everyone.",
      explanation:
        "Enough 放在复数名词 bowls 前，for everyone 说明“足够谁使用”。",
    },
  ],
  scenario: {
    title: "给六个人准备社区午餐",
    subtitle:
      "角色卡：六个人来吃饭。你有六个碗、四把勺子和半袋面粉，面粉够用；还要买两把勺子和一个洋葱。",
    location: "社区厨房与小商店",
    steps: [
      {
        character: "Jo · 厨房伙伴",
        line: "How many people are coming?",
        translation: "会有多少人来？",
        prompt: "告诉 Jo，会来六个人。",
        options: [
          {
            text: "Six people are coming.",
            correct: true,
            reply: "Then we need six places at the table.",
            explanation: "Six people 回答了人数，后续才核对餐具数量。",
          },
          {
            text: "We have four spoons.",
            correct: false,
            reply: "That is our spoon count. How many guests are coming?",
            explanation: "勺子数量不是来吃饭的人数。",
          },
          {
            text: "We need one onion.",
            correct: false,
            reply: "We will add that to the list. What is the guest count?",
            explanation: "这句说食材需求，没有回答来客人数。",
          },
        ],
      },
      {
        character: "Jo · 厨房伙伴",
        line: "Should we buy more bowls?",
        translation: "我们应该再买些碗吗？",
        prompt: "按角色卡说明碗已经够用。",
        options: [
          {
            text: "Yes, we only have two bowls.",
            correct: false,
            reply: "I counted six bowls on the shelf.",
            explanation: "角色卡有六个碗，正好够六个人。",
          },
          {
            text: "No, we have enough bowls.",
            correct: true,
            reply: "Good. Let us check the spoons instead.",
            explanation: "Enough bowls 说明已有碗的数量满足用餐人数。",
          },
          {
            text: "How much flour do we need?",
            correct: false,
            reply: "We can check the flour next. Do we need bowls?",
            explanation: "问题正在核对碗，换问面粉没有完成这一步。",
          },
        ],
      },
      {
        character: "Shop assistant · 店员",
        line: "How many spoons would you like?",
        translation: "你想买几把勺子？",
        prompt: "已有四把，需要六把；告诉店员要买两把。",
        options: [
          {
            text: "I would like two spoons, please.",
            correct: true,
            reply: "Here are two spoons. Anything else?",
            explanation: "补足差额是 two spoons，不是重新买六把。",
          },
          {
            text: "I would like six spoons, please.",
            correct: false,
            reply: "Are you buying a whole new set? You said you had four.",
            explanation: "已有四把，只需要补两把即可够六个人用。",
          },
          {
            text: "I would like some flour, please.",
            correct: false,
            reply: "Do you still need the two spoons?",
            explanation: "角色卡的面粉够用，这里应先回应勺子的数量。",
          },
        ],
        acceptedAnswers: [
          "I would like two spoons, please.",
          "Two spoons, please.",
          "I'd like two spoons, please.",
        ],
      },
      {
        character: "Shop assistant · 店员",
        line: "Do you need anything for the soup?",
        translation: "做汤还需要什么吗？",
        prompt: "按角色卡，再买一个洋葱。",
        options: [
          {
            text: "One onion, please.",
            correct: true,
            reply: "Here you are. Enjoy your lunch together.",
            explanation: "给出 one onion，准确表达要补买的食材和数量。",
          },
          {
            text: "Six bowls, please.",
            correct: false,
            reply: "I thought your kitchen already had enough bowls.",
            explanation: "碗已经够用，做汤还缺的是一个洋葱。",
          },
          {
            text: "Two bags of flour, please.",
            correct: false,
            reply: "That is a lot of flour. Is it on your list?",
            explanation: "角色卡说面粉够用，不需要额外购买。",
          },
        ],
        acceptedAnswers: [
          "One onion, please.",
          "I need one onion, please.",
          "I'd like one onion, please.",
        ],
      },
    ],
  },
  speaking: {
    prompt:
      "计划一次两到四个人的小聚餐：说出人数、已有的两种东西、还需要的数量；问朋友一个 how many 或 how much 问题。",
    modelAnswer:
      "Three friends are coming for dinner. I have enough bowls and some rice. I need three tomatoes and one bottle of juice. How much rice do we need?",
    translation:
      "三位朋友会来吃晚饭。我的碗够用，也有一些米。我需要三个番茄和一瓶果汁。我们需要多少米？",
    checklist: [
      "分清了可数与不可数名词。",
      "用数字或容器说清一项需要的数量。",
      "用 enough 说明一项已经够用的东西。",
    ],
    seconds: 60,
  },
  study: {
    title: "Lunch for six · 六个人的午餐",
    paragraphs: [
      {
        en: "Ben and Jo are making lunch for six neighbours. On the shelf, there are six bowls but only four spoons. Jo writes a short shopping list before they leave the kitchen.",
        zh: "Ben 和 Jo 正在给六位邻居做午餐。架子上有六个碗，但只有四把勺子。离开厨房前，Jo 写了一张简短的购物清单。",
      },
      {
        en: "They have half a bag of flour. It is enough for their bread. They also have some carrots, but they need one onion for the soup.",
        zh: "他们有半袋面粉，足够做面包。他们也有一些胡萝卜，不过做汤还需要一个洋葱。",
      },
      {
        en: "At the shop, Ben asks for two more spoons and one onion. Jo checks the list again. They can carry everything home in one small bag.",
        zh: "在商店，Ben 要再买两把勺子和一个洋葱。Jo 又检查了一遍清单。一个小袋子就能把所有东西提回家。",
      },
    ],
    grammar: [
      {
        title: "how many 与 how much",
        explanation:
          "在本课的数量问题中，可直接逐个数的复数名词用 many，例如 bowls；水、面粉等物质用 much。询问价格的 How much…? 是另一种常见用法。",
        examples: [
          { en: "How many spoons do we need?", zh: "我们需要几把勺子？" },
          { en: "How much flour do we need?", zh: "我们需要多少面粉？" },
        ],
        contrast: {
          wrong: "How many flour do we need?",
          correct: "How much flour do we need?",
          reason:
            "这里问面粉本身的量，flour 不直接逐个数，应使用 much。若问袋数，可说 how many bags of flour。",
        },
      },
      {
        title: "容器数量与 enough",
        explanation:
          "数量 + 复数容器 + of + 物质可表达具体份量。Enough 放在名词前，意思是数量够用；这里要结合用餐人数判断是否足够。",
        examples: [
          { en: "We need two bottles of water.", zh: "我们需要两瓶水。" },
          {
            en: "We have enough bowls for six people.",
            zh: "我们的碗够六个人用。",
          },
        ],
        contrast: {
          wrong: "We need two bottle of water for the recipe.",
          correct: "We need two bottles of water for the recipe.",
          reason:
            "Two 后的可数容器名词要用复数 bottles，物质名词 water 保持不变；of 连接容器与里面的水。",
        },
      },
    ],
    retellCues: [
      "Six neighbours and the kitchen shelf",
      "Four spoons: what is missing?",
      "Enough flour, but one onion is needed",
      "The final shopping bag",
    ],
    transferPrompt:
      "换成一次真实购物：说出你已经有的东西、还缺的数量，并问一个数量问题。可以选择食材、文具或旅行用品。",
  },
});
