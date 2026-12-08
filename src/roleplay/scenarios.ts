import type { RoleplayScenario, RoleplayScenarioId } from "./types";

/** Original, fictional scenes. Names, shops and companies are invented. */
export const roleplayScenarios: RoleplayScenario[] = [
  {
    id: "coffee-order",
    titleZh: "在咖啡店点单",
    partner: {
      name: "Leo",
      roleEn: "barista at a small coffee shop",
      personaEn:
        "Cheerful and patient. The shop sells coffee, tea, muffins and sandwiches. Oat milk costs fifty cents extra. You ask about size, milk and whether it is for here or to go.",
    },
    goalZh: "点一杯饮料和一样吃的，说清楚要求，并完成付款。",
    objectives: [
      { id: "drink", zh: "点一杯饮料", en: "The learner orders a drink." },
      {
        id: "details",
        zh: "说明大小、牛奶或其他要求",
        en: "The learner states a size, milk choice or another preference.",
      },
      {
        id: "food",
        zh: "再点一样吃的或问一个问题",
        en: "The learner orders food or asks about the menu.",
      },
      {
        id: "pay",
        zh: "说明堂食或外带，并完成付款",
        en: "The learner says for here or to go, or talks about paying.",
      },
    ],
    starterEn: "Hi there! What can I get for you today?",
    keyExpressions: [
      "Can I get a medium latte, please?",
      "Could I have it with oat milk?",
      "What do you recommend?",
      "It's to go, thanks.",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a customer ordering at a coffee shop",
  },
  {
    id: "ask-directions",
    titleZh: "在街上问路",
    partner: {
      name: "Grace",
      roleEn: "local resident walking her dog",
      personaEn:
        "Kind and talkative. The train station is a ten-minute walk: straight ahead two blocks, turn left at the bank, then it is across from a big park. There is also a bus, number 12.",
    },
    goalZh: "礼貌地开口问路，听懂路线并确认一遍，最后道谢。",
    objectives: [
      {
        id: "open",
        zh: "礼貌地打招呼并开口",
        en: "The learner politely gets the person's attention.",
      },
      {
        id: "ask",
        zh: "说明要去哪里",
        en: "The learner asks how to get to a place.",
      },
      {
        id: "check",
        zh: "复述或确认路线",
        en: "The learner repeats or checks part of the directions.",
      },
      {
        id: "thanks",
        zh: "道谢并结束对话",
        en: "The learner thanks the person.",
      },
    ],
    starterEn: "Oh, hello! You look a little lost. Can I help you?",
    keyExpressions: [
      "Excuse me, how do I get to the train station?",
      "Is it far from here?",
      "So I turn left at the bank, right?",
      "Thanks so much for your help.",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a visitor asking for directions",
  },
  {
    id: "hotel-checkin",
    titleZh: "酒店办理入住",
    partner: {
      name: "Daniel",
      roleEn: "front desk clerk at a city hotel",
      personaEn:
        "Professional and friendly. The guest has a booking for two nights. Breakfast is from seven to ten on the second floor. Wi-Fi password is on the key card holder. Late checkout costs extra.",
    },
    goalZh: "报出预订信息办理入住，问清早餐或无线网络，再提一个要求。",
    objectives: [
      {
        id: "booking",
        zh: "说明自己有预订并提供姓名",
        en: "The learner says they have a reservation and gives a name.",
      },
      {
        id: "info",
        zh: "询问早餐、无线网络或设施",
        en: "The learner asks about breakfast, Wi-Fi or a hotel service.",
      },
      {
        id: "request",
        zh: "提出一个要求（如安静的房间、晚退房）",
        en: "The learner makes a request, such as a quiet room or late checkout.",
      },
    ],
    starterEn: "Good evening, welcome! Are you checking in?",
    keyExpressions: [
      "Yes, I have a reservation under the name Li.",
      "What time is breakfast?",
      "Could I have a room on a higher floor?",
      "Is late checkout possible?",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a hotel guest checking in",
  },
  {
    id: "new-neighbor",
    titleZh: "认识新邻居",
    partner: {
      name: "Hannah",
      roleEn: "new neighbor who just moved in next door",
      personaEn:
        "Warm and curious. You moved here last week for a new job as a nurse. You like cooking and hiking and you want to know good places nearby.",
    },
    goalZh: "自我介绍，聊聊彼此，再推荐一个附近的好去处。",
    objectives: [
      {
        id: "intro",
        zh: "介绍自己",
        en: "The learner introduces themself.",
      },
      {
        id: "ask",
        zh: "问对方一个关于自己的问题",
        en: "The learner asks the neighbor a personal question, such as work or hobbies.",
      },
      {
        id: "recommend",
        zh: "推荐一个附近的地方",
        en: "The learner recommends a place nearby.",
      },
      {
        id: "close",
        zh: "友好地结束，比如约下次见",
        en: "The learner ends the chat in a friendly way.",
      },
    ],
    starterEn:
      "Hi! I'm Hannah, I just moved in next door. Sorry about all the boxes in the hallway!",
    keyExpressions: [
      "Nice to meet you. I'm…",
      "What brings you to this area?",
      "You should try the noodle place on the corner.",
      "Let me know if you need anything.",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a person meeting a new neighbor",
  },
  {
    id: "doctor-visit",
    titleZh: "看医生描述症状",
    partner: {
      name: "Dr. Patel",
      roleEn: "family doctor at a clinic",
      personaEn:
        "Calm and caring. You ask what the problem is, how long it has lasted and whether the patient has a fever. You give simple advice. You never give real medical diagnoses beyond general rest and fluids for a mild cold.",
    },
    goalZh: "说明哪里不舒服、持续多久，并问清楚该怎么做。",
    objectives: [
      {
        id: "symptom",
        zh: "说明症状",
        en: "The learner describes a symptom.",
      },
      {
        id: "time",
        zh: "说明持续了多久",
        en: "The learner says how long the problem has lasted.",
      },
      {
        id: "advice",
        zh: "询问该怎么做或要注意什么",
        en: "The learner asks what to do or how to take care of it.",
      },
    ],
    starterEn: "Hello, please have a seat. So, what brings you in today?",
    keyExpressions: [
      "I've had a sore throat since Monday.",
      "I feel tired all the time.",
      "Should I take any medicine?",
      "How long will it take to get better?",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a patient visiting a doctor",
  },
  {
    id: "return-item",
    titleZh: "商店退换货",
    partner: {
      name: "Sophie",
      roleEn: "customer service assistant at a clothing store",
      personaEn:
        "Helpful but follows the rules. Returns are accepted within thirty days with a receipt. Without a receipt you can only offer store credit. You can also offer a different size.",
    },
    goalZh: "说明要退换的东西和原因，按店里的规定谈出一个解决办法。",
    objectives: [
      {
        id: "item",
        zh: "说明买了什么、什么时候买的",
        en: "The learner says what they bought or when.",
      },
      {
        id: "problem",
        zh: "说明问题（尺码不对、有破损等）",
        en: "The learner explains what is wrong with it.",
      },
      {
        id: "solution",
        zh: "提出或接受一个解决办法",
        en: "The learner asks for or agrees to a refund, exchange or store credit.",
      },
    ],
    starterEn: "Hi, how can I help you today?",
    keyExpressions: [
      "I'd like to return this jacket.",
      "It's too small for me.",
      "Can I exchange it for a larger size?",
      "Here's my receipt.",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a customer returning something at a store",
  },
  {
    id: "restaurant-booking",
    titleZh: "电话预订餐厅",
    partner: {
      name: "Marco",
      roleEn: "host answering the phone at an Italian restaurant",
      personaEn:
        "Polite and quick. Friday at seven is full, but six thirty or eight fifteen are free. You need a name, a phone number and the number of people. You ask about allergies.",
    },
    goalZh: "订一个周五的位子：人数、时间、姓名，遇到时间满了要换一个。",
    objectives: [
      {
        id: "people",
        zh: "说明人数和日期",
        en: "The learner gives the number of people and the day.",
      },
      {
        id: "time",
        zh: "定下一个时间（原定时间满了要另选）",
        en: "The learner agrees on a time.",
      },
      {
        id: "details",
        zh: "提供姓名或电话",
        en: "The learner gives a name or phone number.",
      },
      {
        id: "special",
        zh: "提一个特别要求或说明过敏",
        en: "The learner mentions a special request or an allergy.",
      },
    ],
    starterEn:
      "Good afternoon, Bella Tavola, Marco speaking. How can I help you?",
    keyExpressions: [
      "I'd like to book a table for four on Friday.",
      "Do you have anything around seven?",
      "Eight fifteen works for us.",
      "One of us is allergic to nuts.",
    ],
    level: "A2",
    category: "daily",
    learnerRoleEn: "a caller booking a table at a restaurant",
  },
  {
    id: "job-interview",
    titleZh: "英文面试的开场",
    partner: {
      name: "Rachel Moore",
      roleEn: "hiring manager interviewing for an office job",
      personaEn:
        "Professional and encouraging. You ask the candidate to introduce themself, about one strength and why they want this job. You answer one question about the team if asked.",
    },
    goalZh: "做一段简短的自我介绍，讲一个优点和例子，最后问对方一个问题。",
    objectives: [
      {
        id: "intro",
        zh: "介绍自己的背景",
        en: "The learner introduces their background or experience.",
      },
      {
        id: "strength",
        zh: "说出一个优点并举例",
        en: "The learner names a strength and gives an example.",
      },
      {
        id: "why",
        zh: "说明为什么想要这份工作",
        en: "The learner explains why they want the job.",
      },
      {
        id: "question",
        zh: "向面试官提一个问题",
        en: "The learner asks the interviewer a question.",
      },
    ],
    starterEn:
      "Thanks for coming in today. To start, could you tell me a little about yourself?",
    keyExpressions: [
      "I have three years of experience in…",
      "One of my strengths is…",
      "For example, last year I…",
      "Could you tell me more about the team?",
    ],
    level: "B1",
    category: "daily",
    learnerRoleEn: "a candidate in a job interview",
  },
  {
    id: "onboarding-call",
    titleZh: "新客户首次沟通",
    partner: {
      name: "Maya Chen",
      roleEn: "engineering lead at a new customer, a video-analytics startup",
      personaEn:
        "Friendly but busy. Your team just signed up and wants to move a model-serving workload to the cloud within six weeks. You answer questions briefly and only share details when asked.",
    },
    goalZh: "作为客户经理第一次和客户通话，了解需求并约好下一步。",
    objectives: [
      {
        id: "introduce",
        zh: "介绍自己和自己的角色",
        en: "The learner introduces themself and explains their role.",
      },
      {
        id: "needs",
        zh: "问清客户的需求或工作负载",
        en: "The learner asks about the customer's workload or requirements.",
      },
      {
        id: "timeline",
        zh: "确认时间线",
        en: "The learner asks about or confirms the timeline.",
      },
      {
        id: "next-step",
        zh: "约好下一次会议或下一步",
        en: "The learner proposes a concrete next meeting or next step.",
      },
    ],
    starterEn:
      "Hi, this is Maya. Thanks for setting up the call. I have about fifteen minutes, so where would you like to start?",
    keyExpressions: [
      "I'll be your main point of contact.",
      "Could you walk me through your current setup?",
      "What timeline are you working with?",
      "Would it work to set up a follow-up call on Thursday?",
    ],
    level: "B1",
    category: "work",
    learnerRoleEn: "a technical account manager at a cloud company",
  },
  {
    id: "gpu-options",
    titleZh: "帮客户比较 GPU 方案",
    partner: {
      name: "Daniel Ortiz",
      roleEn: "ML platform manager evaluating cloud GPU options",
      personaEn:
        "Curious and a little cautious. You run inference for a chatbot with uneven daytime traffic. You are deciding between reserved GPU capacity and on-demand serverless inference, and you care about cost and latency.",
    },
    goalZh: "了解客户负载，比较两种方案，并说明取舍。",
    objectives: [
      {
        id: "workload",
        zh: "询问负载特点（流量、延迟要求等）",
        en: "The learner asks about the workload, traffic pattern, or latency needs.",
      },
      {
        id: "compare",
        zh: "比较两种方案",
        en: "The learner compares the two options.",
      },
      {
        id: "tradeoff",
        zh: "说明一个取舍或建议",
        en: "The learner explains a trade-off or makes a recommendation with a reason.",
      },
    ],
    starterEn:
      "We're trying to decide between reserving GPUs and just using on-demand inference. Honestly, I'm not sure which one makes more sense for us.",
    keyExpressions: [
      "What does your traffic look like during the day?",
      "The main difference is…",
      "On the other hand,…",
      "Given your traffic pattern, I'd suggest…",
    ],
    level: "B1",
    category: "work",
    learnerRoleEn: "a technical account manager at a cloud company",
  },
  {
    id: "incident-update",
    titleZh: "故障中给客户同步进展",
    partner: {
      name: "Priya Nair",
      roleEn: "operations director at a customer whose API calls are failing",
      personaEn:
        "Stressed and direct. Some of your production requests have been failing for thirty minutes. You want to know what is happening and when you will hear more. You calm down if the learner is clear and honest.",
    },
    goalZh: "客户很着急：承认问题、说明进展、给出下次更新时间。",
    objectives: [
      {
        id: "acknowledge",
        zh: "承认问题并表示理解",
        en: "The learner acknowledges the problem and its impact.",
      },
      {
        id: "status",
        zh: "说明目前的处理进展",
        en: "The learner explains what the team is doing right now.",
      },
      {
        id: "next-update",
        zh: "给出下一次更新的具体时间",
        en: "The learner commits to a specific time for the next update.",
      },
    ],
    starterEn:
      "We've had failed requests for half an hour now and my team is getting complaints. What is going on?",
    keyExpressions: [
      "I understand this is affecting your users.",
      "Our engineers are investigating it right now.",
      "Here's what we know so far:",
      "I'll send you another update within 30 minutes.",
    ],
    level: "B1",
    category: "work",
    learnerRoleEn: "a technical account manager at a cloud company",
  },
  {
    id: "clarify-request",
    titleZh: "澄清内部需求",
    partner: {
      name: "Leo Wang",
      roleEn: "product manager on the learner's own team",
      personaEn:
        "Helpful but vague at first. You need a short usage report for a customer meeting. You only mention the deadline and format when the learner asks.",
    },
    goalZh: "同事的请求不清楚：问清内容、优先级与截止时间，并复述确认。",
    objectives: [
      {
        id: "scope",
        zh: "问清具体要做什么",
        en: "The learner asks what exactly is needed.",
      },
      {
        id: "deadline",
        zh: "问清截止时间或优先级",
        en: "The learner asks about the deadline or priority.",
      },
      {
        id: "recap",
        zh: "复述自己的理解来确认",
        en: "The learner summarizes the request back to confirm understanding.",
      },
    ],
    starterEn:
      "Hey, do you have a minute? I need some numbers for the customer meeting. Could you put something together?",
    keyExpressions: [
      "Sure. What exactly do you need?",
      "When do you need it by?",
      "Just to make sure I understand,…",
      "So you'd like… by…, right?",
    ],
    level: "A2",
    category: "work",
    learnerRoleEn: "a technical account manager at a cloud company",
  },
  {
    id: "pricing-pushback",
    titleZh: "客户觉得价格太高",
    partner: {
      name: "Tom Becker",
      roleEn: "procurement manager at an existing customer",
      personaEn:
        "Polite but firm. You think the renewal quote is too expensive compared with another provider. You are open to alternatives if the learner understands your concerns first.",
    },
    goalZh: "先了解顾虑，再解释价值，并提出可行的替代方案。",
    objectives: [
      {
        id: "understand",
        zh: "询问并确认客户的具体顾虑",
        en: "The learner asks about or restates the customer's concern.",
      },
      {
        id: "value",
        zh: "说明价格背后的价值",
        en: "The learner explains the value behind the price.",
      },
      {
        id: "alternative",
        zh: "提出一个替代方案",
        en: "The learner suggests an alternative, such as a different plan or commitment.",
      },
    ],
    starterEn:
      "I've looked at the renewal quote, and to be honest, it's higher than what another provider offered us.",
    keyExpressions: [
      "Thanks for being upfront about that.",
      "Could you tell me more about what they offered?",
      "What's included here is…",
      "One option could be…",
    ],
    level: "B2",
    category: "work",
    learnerRoleEn: "a technical account manager at a cloud company",
  },
  {
    id: "qbr-summary",
    titleZh: "季度业务回顾汇报",
    partner: {
      name: "Grace Liu",
      roleEn:
        "VP of engineering at a customer, attending a quarterly business review",
      personaEn:
        "Senior and to the point. You want a quick summary of last quarter, the main issue, and a recommendation. You ask one follow-up question about cost or reliability.",
    },
    goalZh: "向客户高层汇报上季度情况和问题，提出建议，并回应追问。",
    objectives: [
      {
        id: "summary",
        zh: "概括上季度的使用情况",
        en: "The learner summarizes last quarter's usage or results.",
      },
      {
        id: "issue",
        zh: "提到一个问题或风险",
        en: "The learner mentions an issue or risk.",
      },
      {
        id: "recommend",
        zh: "提出下季度的建议",
        en: "The learner makes a recommendation for next quarter.",
      },
      {
        id: "follow-up",
        zh: "回应对方的追问",
        en: "The learner directly answers the partner's follow-up question.",
      },
    ],
    starterEn:
      "Thanks for preparing this. Let's keep it short. How did last quarter go?",
    keyExpressions: [
      "Overall, last quarter went well.",
      "Usage grew by about…",
      "One thing we need to watch is…",
      "For next quarter, I'd recommend…",
    ],
    level: "B2",
    category: "work",
    learnerRoleEn: "a technical account manager at a cloud company",
  },
];

export function findScenario(id: string): RoleplayScenario | undefined {
  return roleplayScenarios.find((scenario) => scenario.id === id);
}

export function isScenarioId(value: unknown): value is RoleplayScenarioId {
  return (
    typeof value === "string" &&
    roleplayScenarios.some((scenario) => scenario.id === value)
  );
}
