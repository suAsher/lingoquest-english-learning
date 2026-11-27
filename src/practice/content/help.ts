import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "help",
  version: 1,
  title: "说清问题并求助",
  goal: "主动寻求帮助，描述哪里遇到困难，不认识词时尝试简单绕述。",
  prerequisites: ["introductions", "directions"],
  expressions: [
    {
      phraseId: "expr-help",
      english: "Can you help me?",
      meaning: "你能帮帮我吗？",
      tip: "先用这句开启求助，再说明具体问题，便于对方提供帮助。",
    },
    {
      phraseId: "practice-cant-open",
      english: "I can't open the door.",
      meaning: "我打不开门。",
      tip: "Can't 表示不能或做不到；后接动作原形，如 open。",
    },
    {
      phraseId: "practice-something-for",
      english: "It's something for opening a bottle.",
      meaning: "它是用来开瓶子的东西。",
      tip: "不知道物品英文名时，可以说它用来做什么；for 后的动作使用 -ing。",
    },
  ],
  dialogue: [
    {
      speaker: "访客",
      en: "Excuse me. Can you help me?",
      zh: "打扰一下，你能帮帮我吗？",
    },
    {
      speaker: "工作人员",
      en: "Of course. What's the problem?",
      zh: "当然，遇到什么问题了？",
    },
    {
      speaker: "访客",
      en: "I can't open the door.",
      zh: "我打不开门。",
    },
    {
      speaker: "工作人员",
      en: "Let me check your key.",
      zh: "我检查一下你的钥匙。",
    },
    {
      speaker: "访客",
      en: "Thank you. Could you show me?",
      zh: "谢谢。你能示范一下吗？",
    },
    {
      speaker: "工作人员",
      en: "Yes. Turn the key to the right.",
      zh: "可以，把钥匙往右转。",
    },
  ],
  listen: {
    prompt: "访客需要什么帮助？",
    options: ["打开门", "寻找咖啡馆", "购买新钥匙"],
    answer: "打开门",
    explanation: "访客说 I can't open the door，工作人员因此检查钥匙并示范。",
  },
  guided: [
    {
      id: "help-guided-1",
      phraseId: "expr-help",
      situation: "你在酒店遇到困难，工作人员还不知道你需要帮助。",
      partner: "Hello!",
      intent: "礼貌向工作人员求助。",
      accepted: ["Can you help me?", "Could you help me, please?"],
      focus: "是否明确提出帮助请求？",
      omission: {
        example: "Hello.",
        reason: "打招呼还没有让对方知道你需要帮助。",
      },
      success: "工作人员可以询问你遇到了什么问题。",
    },
    {
      id: "help-guided-2",
      phraseId: "practice-cant-open",
      situation: "你已经拿到房卡，但房门一直打不开。",
      partner: "What's the problem?",
      intent: "告诉对方你打不开门。",
      accepted: ["I can't open the door.", "The door won't open."],
      focus: "是否说明 door 和打不开这个具体问题？",
      omission: {
        example: "There's a problem.",
        reason: "只说有问题，对方还不知道该检查哪里。",
      },
      success: "工作人员可以检查门或钥匙。",
    },
  ],
  challenge: [
    {
      id: "help-challenge-1",
      phraseId: "practice-something-for",
      situation: "你想找开瓶器，但忘了它的英语名称。",
      partner: "What are you looking for?",
      intent: "用用途说明：找一个能打开瓶子的东西。",
      accepted: [
        "I'm looking for something to open a bottle.",
        "I need something for opening a bottle.",
      ],
      focus: "是否说出用途 open a bottle，而不只说东西？",
      omission: {
        example: "I need something.",
        reason: "这不能让对方推断你需要哪种物品。",
      },
      success: "对方可以根据用途帮你找开瓶工具。",
    },
    {
      id: "help-challenge-2",
      phraseId: "practice-cant-open",
      situation: "你想登录页面，但网页一直打不开。",
      partner: "What can't you do?",
      intent: "说明你打不开这个网页。",
      accepted: ["I can't open this page.", "This page won't open."],
      focus: "是否把问题对象换成 this page？",
      omission: {
        example: "I can't.",
        reason: "没有动作与对象，无法知道你哪里做不到。",
      },
      success: "对方知道要检查网页或网络。",
    },
  ],
  transfer: [
    {
      id: "help-transfer-1",
      phraseId: "expr-help",
      situation: "在图书馆，你想请工作人员帮忙找一本书。",
      partner: "Good morning.",
      intent: "先礼貌请求帮助。",
      accepted: ["Can you help me?", "Could you help me, please?"],
      focus: "是否清楚开启求助，让对方愿意继续询问？",
      omission: {
        example: "Good morning.",
        reason: "问候之后仍需说明你在寻求帮助。",
      },
      success: "工作人员可以继续了解你要找的书。",
    },
    {
      id: "help-transfer-2",
      phraseId: "practice-something-for",
      situation: "你需要剪纸，却忘了剪刀的英文。",
      partner: "What do you need?",
      intent: "用用途说明你需要能剪纸的东西。",
      accepted: [
        "I need something to cut paper.",
        "I'm looking for something for cutting paper.",
      ],
      focus: "是否说清 cut paper 这个用途？",
      omission: {
        example: "I need paper.",
        reason: "这说的是要纸，未表达需要剪纸工具。",
      },
      success: "对方可以据此拿来剪刀。",
    },
    {
      id: "help-transfer-3",
      phraseId: "practice-cant-open",
      situation: "你试图打开旅行箱，但箱子卡住了。",
      partner: "What do you need help with?",
      intent: "说明你打不开这个包。",
      accepted: ["I can't open this bag.", "This bag won't open."],
      focus: "是否说明 bag 和打不开这个具体困难？",
      omission: {
        example: "My bag.",
        reason: "只给出物品，未说明它出了什么问题。",
      },
      success: "对方知道可以帮你检查包的拉链或锁。",
    },
  ],
};
