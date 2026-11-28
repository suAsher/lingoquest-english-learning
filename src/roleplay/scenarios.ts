import type { RoleplayScenario, RoleplayScenarioId } from "./types";

/** Original, fictional workplace scenes. Names and companies are invented. */
export const roleplayScenarios: RoleplayScenario[] = [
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
