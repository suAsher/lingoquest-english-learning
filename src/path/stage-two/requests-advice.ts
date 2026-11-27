import { buildSentenceUnit } from "./build-unit";

export const requestsAdviceUnit = buildSentenceUnit({
  id: "requests-advice",
  day: 20,
  title: "礼貌请求，也给出有用建议",
  theme: "请求、规则与建议",
  emoji: "🏛️",
  goal: "分清 could I 的请求、have to 的要求和 should 的建议，完成一次场馆咨询。",
  words: [
    {
      key: "permission",
      english: "permission",
      meaning: "许可；允许",
      phonetic: "/pəˈmɪʃən/",
      example: "I need permission to use this room.",
      translation: "我需要得到许可才能使用这个房间。",
    },
    {
      key: "entrance",
      english: "entrance",
      meaning: "入口",
      phonetic: "/ˈentrəns/",
      example: "The main entrance is beside the garden.",
      translation: "正门在花园旁边。",
    },
    {
      key: "allowed",
      english: "allowed",
      meaning: "被允许的",
      phonetic: "/əˈlaʊd/",
      example: "Food is not allowed in the reading room.",
      translation: "阅览室内不允许带食物。",
    },
    {
      key: "advice",
      english: "advice",
      meaning: "建议",
      phonetic: "/ədˈvaɪs/",
      example: "Thank you for your useful advice.",
      translation: "谢谢你有用的建议。",
    },
    {
      key: "borrow-umbrella",
      english: "Could I borrow your umbrella?",
      meaning: "我可以借一下你的伞吗？",
      phonetic: "/kʊd aɪ ˈbɒrəʊ jɔːr ʌmˈbrelə/",
      example: "Could I borrow your umbrella until this afternoon?",
      translation: "我可以把你的伞借到今天下午吗？",
    },
    {
      key: "ask-reception",
      english: "You should ask at reception.",
      meaning: "你应该去前台问问。",
      phonetic: "/ju ʃʊd ɑːsk ət rɪˈsepʃən/",
      example: "You should ask at reception before using the room.",
      translation: "使用房间前，你应该先去前台问问。",
    },
  ],
  slides: [
    {
      title: "请求：让对方容易回应",
      body: "Could I + 动词原形可礼貌询问自己能否做某事。Could you…? 则请求对方行动。这里的 could 不表示在讲过去的事情，而是缓和请求。",
      en: "Could I use this room? Could you show me the entrance?",
      zh: "我可以用这个房间吗？你能指给我入口在哪里吗？",
      tip: "分清 I 与 you：是问自己能不能做，还是请对方帮忙。",
    },
    {
      title: "要求和建议并不相同",
      body: "Have to 表示本场景的规则要求；should 表示建议。You don't have to… 是不必，不等于禁止；禁止可明确说 You mustn't… 或这里的 is not allowed。",
      en: "You have to sign in. You should leave your wet coat here.",
      zh: "你必须登记。建议你把湿外套留在这里。",
      tip: "不要把所有提醒都理解成硬性规定；需要时追问 Is that a rule?。",
    },
    {
      title: "短文：第一次去社区学习室",
      body: "读懂前台的两种信息：必须做的是登记，建议做的是把湿外套放好。Nadia 没带伞，最后用礼貌请求解决了一个现实需要。",
      en: "Nadia visits a community study room on a rainy morning. She has to sign in before entering. A worker suggests leaving her wet coat by the entrance. Nadia politely asks to borrow an umbrella for the trip home.",
      zh: "Nadia 在一个雨天上午来到社区学习室。进入前她必须登记。员工建议她把湿外套留在入口旁。Nadia 礼貌地询问能否借一把伞回家。",
      tip: "复述时把规则、建议和请求分开说，避免让听者混淆。",
    },
  ],
  checks: [
    {
      type: "choice",
      prompt: "想礼貌询问自己能否借一本书，选出正确请求。",
      english: "____ borrow this book for a week?",
      translation: "我可以把这本书借一周吗？",
      options: ["Could I", "Could you", "I could to"],
      answer: "Could I",
      explanation:
        "自己是借书的人，用 Could I borrow…?；Could you borrow…? 则请求对方去借。",
    },
    {
      type: "listen",
      prompt: "听场馆提醒：哪一件事是规则要求？",
      english:
        "You have to sign in, but you don't have to leave your bag here.",
      translation: "你必须登记，但不必把包留在这里。",
      options: ["Signing in.", "Leaving your bag.", "Buying a new bag."],
      answer: "Signing in.",
      explanation:
        "Have to sign in 是明确要求；don't have to leave 表示不必留下包，不是必须留下。",
    },
    {
      type: "build",
      prompt: "礼貌请求别人指一下入口",
      english: "Could you show me the entrance?",
      translation: "你能指给我入口在哪里吗？",
      options: ["Could", "you", "show", "me", "the", "entrance?"],
      answer: "Could you show me the entrance?",
      explanation:
        "需要对方提供帮助，所以用 Could you + show，而不是 Could I。",
    },
    {
      type: "choice",
      prompt: "根据短文，Nadia 进入学习室前必须做什么？",
      english: "She has to sign in before entering.",
      translation: "她进入前必须登记。",
      options: ["Sign in.", "Buy an umbrella.", "Leave before lunch."],
      answer: "Sign in.",
      explanation:
        "Sign in 是短文明确写出的进入要求，借伞与回家有关，不是入场条件。",
    },
    {
      type: "choice",
      prompt: "工作人员说“不必带自己的笔”，这意味着什么？",
      english: "You don't have to bring your own pen.",
      translation: "你不必带自己的笔。",
      options: [
        "Bringing a pen is optional.",
        "Bringing a pen is forbidden.",
        "You must buy a pen.",
      ],
      answer: "Bringing a pen is optional.",
      explanation:
        "Don't have to 表示没有必要，不是禁止；若要表达禁止，应使用明确的禁止说法。",
    },
    {
      type: "build",
      prompt: "给出一个建议，而不是声称硬性规定",
      english: "You should ask at reception first.",
      translation: "你应该先去前台问问。",
      options: ["You", "should", "ask", "at", "reception", "first."],
      answer: "You should ask at reception first.",
      explanation:
        "Should 后接原形 ask，表达建议。它不自动等于 have to 表示的场馆要求。",
    },
  ],
  scenario: {
    title: "在社区学习室问清规则",
    subtitle:
      "角色卡：你是 Nadia。第一次来学习室，想用一间房间；进入前必须登记，食物不能带入。朋友问如何申请房间，你建议先问前台；下雨了，你想向朋友借伞到下午。",
    location: "社区中心前台",
    steps: [
      {
        character: "Receptionist · 前台人员",
        line: "Hello. How can I help you?",
        translation: "你好。有什么可以帮你的吗？",
        prompt: "礼貌询问自己能否使用这个房间。",
        options: [
          {
            text: "Could I use this room?",
            correct: true,
            reply: "Let me check the booking list for you.",
            explanation: "Could I use…? 礼貌询问自己能否使用房间。",
          },
          {
            text: "Could you use this room?",
            correct: false,
            reply:
              "I work at reception. Are you asking to use the room yourself?",
            explanation: "Could you use…? 是请对方用房间，不是询问自己的许可。",
          },
          {
            text: "I use every room without asking.",
            correct: false,
            reply: "Please check with reception before entering a booked room.",
            explanation: "未经询问直接使用所有房间不符合角色卡的咨询需求。",
          },
        ],
      },
      {
        character: "Receptionist · 前台人员",
        line: "Before you go in, you have to sign in here.",
        translation: "进去之前，你必须在这里登记。",
        prompt: "表明你理解并会登记。",
        options: [
          {
            text: "All right. I'll sign in here.",
            correct: true,
            reply: "Thank you. Please write your name on this line.",
            explanation: "回应规则要求，并明确表示会在这里登记。",
          },
          {
            text: "So signing in is forbidden.",
            correct: false,
            reply: "No, signing in is required, not forbidden.",
            explanation: "Have to 是必须，不能理解成禁止。",
          },
          {
            text: "I should bring food into the room.",
            correct: false,
            reply: "Food is not allowed in the room.",
            explanation: "这既没回应登记要求，也违背了不能带入食物的规则。",
          },
        ],
      },
      {
        character: "Lena · 同来的朋友",
        line: "I want to book another room. What should I do?",
        translation: "我想再订一间房。我该怎么办？",
        prompt: "给朋友建议：先去前台问问。",
        options: [
          {
            text: "You should ask at reception.",
            correct: true,
            reply: "Good idea. I will ask about the available times.",
            explanation:
              "Should ask 给出可执行的建议，适合回应 What should I do?。",
          },
          {
            text: "You don't have to ask anyone, ever.",
            correct: false,
            reply: "But someone needs to check which rooms are free.",
            explanation: "未经核对就使用房间不是角色卡中的建议。",
          },
          {
            text: "You should to close the building.",
            correct: false,
            reply: "I only need a room, not to close the centre.",
            explanation: "Should 后不接 to，而且关闭大楼也不是合理建议。",
          },
        ],
        acceptedAnswers: [
          "You should ask at reception.",
          "You should ask at reception first.",
          "Ask at reception first.",
        ],
      },
      {
        character: "Lena · 同来的朋友",
        line: "It is raining again. Did you bring an umbrella?",
        translation: "又下雨了。你带伞了吗？",
        prompt: "你没带伞，礼貌问朋友能不能借她的伞。",
        options: [
          {
            text: "Could I borrow your umbrella?",
            correct: true,
            reply: "Of course. Please bring it back this afternoon.",
            explanation: "Could I borrow…? 询问自己能否借用对方的物品。",
          },
          {
            text: "Could you borrow my umbrella?",
            correct: false,
            reply: "I have my own umbrella. Do you need to borrow it?",
            explanation: "这句变成让对方借你的伞，与角色卡的需求相反。",
          },
          {
            text: "You have to buy a new umbrella now.",
            correct: false,
            reply: "Mine works well. You can borrow it if you need it.",
            explanation: "你需要借伞，不需要把自己的需求变成要求朋友购物。",
          },
        ],
        acceptedAnswers: [
          "Could I borrow your umbrella?",
          "Could I borrow your umbrella until this afternoon?",
          "May I borrow your umbrella?",
        ],
      },
    ],
  },
  speaking: {
    prompt:
      "设想第一次去一个场馆或活动：礼貌提出一个请求，说明一项必须遵守的要求，再给新朋友一个建议。分清谁做什么。",
    modelAnswer:
      "Could I use this desk? I have to sign in before I start. Food is not allowed in this room. For a quieter place, you should ask at reception. Could you show me where to put my bag?",
    translation:
      "我可以用这张桌子吗？开始之前我必须登记。这个房间不允许带食物。要找更安静的地方，你应该去前台问问。你能告诉我包该放在哪里吗？",
    checklist: [
      "用 Could I 或 Could you 清楚表达了请求对象。",
      "用 have to 说清了一项要求。",
      "用 should 给出了一个建议，没有混同为禁止。",
    ],
    seconds: 60,
  },
  study: {
    title: "A first visit in the rain · 雨中的第一次来访",
    paragraphs: [
      {
        en: "Nadia arrives at the community centre on a rainy morning. She wants to use a study room, but she does not know the rules. She politely asks at reception before entering.",
        zh: "Nadia 在一个下雨的上午来到社区中心。她想使用一间学习室，但不清楚规则。进入之前，她礼貌地去前台询问。",
      },
      {
        en: "The worker explains that visitors have to sign in. Food is not allowed inside. He also suggests leaving wet coats near the entrance, away from the books.",
        zh: "工作人员说明来访者必须登记，食物不能带入室内。他还建议把湿外套留在入口附近，离书远一点。",
      },
      {
        en: "After studying, Nadia sees more rain outside. 'Could I borrow your umbrella?' she asks her friend. Her friend agrees, and Nadia promises to return it that afternoon.",
        zh: "学习结束后，Nadia 看到外面雨又大了。“我可以借一下你的伞吗？”她问朋友。朋友同意了，Nadia 答应当天下午归还。",
      },
    ],
    grammar: [
      {
        title: "Could I 与 Could you：行动者不同",
        explanation:
          "礼貌请求中，Could I…? 问自己是否可以做某事；Could you…? 请对方行动。本课用 could 表示礼貌语气，并非叙述过去。",
        examples: [
          { en: "Could I borrow your umbrella?", zh: "我可以借一下你的伞吗？" },
          {
            en: "Could you show me the entrance?",
            zh: "你能指给我入口在哪里吗？",
          },
        ],
        contrast: {
          wrong: "Could I to borrow your umbrella?",
          correct: "Could I borrow your umbrella?",
          reason:
            "Could 后用动词原形 borrow，不带 to。先选对行动者 I，再把请求结构说完整。",
        },
      },
      {
        title: "have to、don't have to 与 should",
        explanation:
          "Have to 表示本情景的要求；don't have to 表示不必，并不是禁止；should 常用于给建议。具体场馆规则仍应向工作人员确认。",
        examples: [
          {
            en: "You have to sign in, but you don't have to book a desk.",
            zh: "你必须登记，但不必预订桌位。",
          },
          {
            en: "You should leave your wet coat near the entrance.",
            zh: "建议你把湿外套留在入口附近。",
          },
        ],
        contrast: {
          wrong: "You should to ask at reception.",
          correct: "You should ask at reception.",
          reason:
            "Should 和 could 一样，后面直接接动词原形。本句是建议 ask，不在 should 后额外加 to。",
        },
      },
    ],
    retellCues: [
      "A rainy morning and an unfamiliar room",
      "Required: sign in; not allowed: food",
      "A suggestion about wet coats",
      "A polite request and an afternoon promise",
    ],
    transferPrompt:
      "换一个你熟悉的地方，告诉第一次来的人一项规则和一个有用建议，再用礼貌问句提出你自己的一个需要。",
  },
});
