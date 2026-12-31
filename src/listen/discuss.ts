/**
 * Follow-up questions for the discussion course, written in advance. Nothing here is graded or
 * stored: a phrase check can find "because" or "for example", not judge an argument.
 */
import { grammarSlip, slipText } from "../study/grammar";

export interface Prompt {
  en: string;
  zh: string;
}
export interface Discussion {
  /** Answered from memory, without options. `line` is the sentence that proves it. */
  challenge: Prompt & { line: number; answerZh: string };
  /** Each one pushes the answer to the course question a step further. */
  followUps: [Prompt, Prompt];
}

const discussions: Record<string, Discussion> = {
  "ideas-1": {
    challenge: {
      en: "Why does Zoe think working from home isn't always greener?",
      zh: "佐伊为什么觉得在家办公未必更环保？她在回应谁的观点？",
      line: 10,
      answerZh:
        "家家户户整天开暖气也耗能。她在回应阿尔琼“路上车少、污染就少”的说法。",
    },
    followUps: [
      {
        en: "Which jobs can't be done from home? Explain why with one example.",
        zh: "哪些工作不能在家做？用一个例子说明原因。",
      },
      {
        en: "Some people say young staff learn less at home. Do you agree?",
        zh: "有人说新人在家办公学得更少。你同意吗？先回应，再说你的看法。",
      },
    ],
  },
  "ideas-2": {
    challenge: {
      en: "Why does Zoe say AI is not like a calculator?",
      zh: "佐伊为什么说 AI 和计算器不一样？",
      line: 7,
      answerZh: "计算器总是对的，AI 有时会编造不存在的依据。",
    },
    followUps: [
      {
        en: "Which part of homework should students always do themselves? Why?",
        zh: "作业的哪一部分学生必须自己做？为什么？",
      },
      {
        en: "If a school bans AI completely, what problems could that cause?",
        zh: "如果学校完全禁止 AI，会带来什么问题？",
      },
    ],
  },
  "ideas-3": {
    challenge: {
      en: "What does Arjun say cities offer that small towns don't?",
      zh: "阿尔琼说城市有哪些小镇没有的好处？",
      line: 4,
      answerZh: "机会多得多：更好的工作、更好的医院，各方面选择也更多。",
    },
    followUps: [
      {
        en: "What would make young people stay in a small town? Give an example.",
        zh: "怎样才能让年轻人留在小镇？举一个例子。",
      },
      {
        en: "Remote work lets people live anywhere. Will villages grow again?",
        zh: "远程工作让人可以住在任何地方。乡村会重新热闹起来吗？",
      },
    ],
  },
  "ideas-4": {
    challenge: {
      en: "How can one person's choice affect a company, according to Arjun?",
      zh: "按阿尔琼的说法，个人的选择怎样影响商家？",
      line: 8,
      answerZh: "如果没有人买塑料瓶，商店就不会再卖。",
    },
    followUps: [
      {
        en: "Green products often cost more. Who should pay for that?",
        zh: "环保产品往往更贵。多出来的钱应该由谁承担？",
      },
      {
        en: "Describe one green habit that also saves money.",
        zh: "说一个既环保又省钱的习惯，讲清楚为什么省钱。",
      },
    ],
  },
  "ideas-5": {
    challenge: {
      en: "What does Zoe think the real problem is, if not the apps?",
      zh: "佐伊认为真正的问题不在应用本身，而在哪里？",
      line: 9,
      answerZh: "在于我们用得太多，而不是应用本身。",
    },
    followUps: [
      {
        en: "Whose fault is it when people can't stop scrolling? Why?",
        zh: "人们刷手机停不下来，是谁的责任？为什么？",
      },
      {
        en: "Would a phone-free rule work in your family? Explain.",
        zh: "“不许看手机”的规定在你家行得通吗？说说理由。",
      },
    ],
  },
  "ideas-6": {
    challenge: {
      en: "Why does Zoe say the big exam in China is fair, and what is wrong with it?",
      zh: "佐伊为什么说中国的大考公平？它又有什么不足？",
      line: 10,
      answerZh:
        "公平在于所有人考同一份卷子。不足是更看重死记硬背，而不是创造力。",
    },
    followUps: [
      {
        en: "How would you mark a group project fairly?",
        zh: "小组作业怎样打分才公平？说一个具体做法。",
      },
      {
        en: "Some say exams teach you to work under pressure. Is that enough?",
        zh: "有人说考试能锻炼抗压能力。这个理由够吗？",
      },
    ],
  },
  "ideas-7": {
    challenge: {
      en: "Why doesn't tourism always make local people richer, according to Zoe?",
      zh: "按佐伊的说法，旅游为什么不一定让当地人更富？",
      line: 6,
      answerZh: "大部分钱没有留在当地，大型连锁酒店拿走了很大一部分。",
    },
    followUps: [
      {
        en: "Should popular places charge a tourist tax? Think of both sides.",
        zh: "热门景点该不该收旅游税？两方面都说一说。",
      },
      {
        en: "What can a visitor do to help the local community?",
        zh: "游客可以怎样帮到当地人？举一个例子。",
      },
    ],
  },
  "ideas-8": {
    challenge: {
      en: "What must happen before people leave their cars at home, says Tom?",
      zh: "汤姆认为要做到什么，人们才会不开车？",
      line: 5,
      answerZh: "公共交通必须可靠。",
    },
    followUps: [
      {
        en: "A car costs more, but many people still want one. Why?",
        zh: "养车更花钱，可很多人还是想买。为什么？",
      },
      {
        en: "Which would help your city more: more buses or more bike lanes?",
        zh: "对你的城市来说，多开公交和多建自行车道，哪个更有用？",
      },
    ],
  },
  "ideas-9": {
    challenge: {
      en: "Why does Arjun think working longer isn't the same as working better?",
      zh: "阿尔琼为什么认为工作时间长不等于效率高？",
      line: 6,
      answerZh: "人会累，也会出错。",
    },
    followUps: [
      {
        en: "Which jobs would a four-day week not suit? How could they rest more?",
        zh: "哪些工作不适合一周上四天班？他们可以怎样多休息？",
      },
      {
        en: "Should it be illegal for bosses to email staff at night?",
        zh: "上司夜里发工作邮件该不该算违法？说明理由和例外。",
      },
    ],
  },
  "ideas-10": {
    challenge: {
      en: "Why is Tom only a bit worried about AI?",
      zh: "汤姆为什么只是有点担心 AI？",
      line: 7,
      answerZh:
        "技术变化时总会出现新工作。他爷爷是印刷工，那个行业后来几乎消失了。",
    },
    followUps: [
      {
        en: "Which skill will still matter in ten years? Give a reason.",
        zh: "哪种能力十年后依然重要？给一个理由。",
      },
      {
        en: "Plans often change. Is it still worth making a ten-year plan?",
        zh: "计划常常赶不上变化。还值得做十年计划吗？",
      },
    ],
  },
};

export const discussionFor = (id: string): Discussion | null =>
  discussions[id] ?? null;

const PARTS = [
  {
    zh: "观点",
    ask: "先用一句话说出你的看法，比如 I think … 或 In my opinion …",
    find: /\b(?:i (?:do ?n[o']t )?(?:think|believe|agree|disagree|prefer|feel|doubt|guess|reckon)|i'd (?:say|choose|prefer)|personally|in my (?:opinion|view)|from my (?:point of view|perspective)|should(?:n't)?|it depends)\b/,
  },
  {
    zh: "理由",
    ask: "补一个理由，比如 because … 或 That's why …",
    find: /\b(?:because|since|as a result|that's why|the (?:main )?reason|due to|which means|so that|so)\b/,
  },
  {
    zh: "例子",
    ask: "再举一个例子，比如 For example, … 或说说你身边的人",
    find: /\b(?:for (?:example|instance)|such as|like (?:a|an|the|my|when)|when i|my (?:friend|cousin|company|boss|school|city|family|mother|father|colleague|grand\w+)|in my (?:city|town|company|school|country|family))\b/,
  },
] as const;

export interface ArgumentCheck {
  parts: { zh: string; found: boolean }[];
  message: string;
}

/** Looks for the usual signal phrases only, and says so. */
export function checkArgument(answer: string): ArgumentCheck {
  const text = answer.toLowerCase().replace(/[’‘]/g, "'");
  const parts = PARTS.map(({ zh, find }) => ({ zh, found: find.test(text) }));
  const next = PARTS.find((_, index) => !parts[index].found);
  const short = (text.match(/[a-z]+/g) ?? []).length < 12;
  const slip = grammarSlip(answer);
  return {
    parts,
    message: slip
      ? slipText(slip)
      : next
        ? `${next.ask}。这里只找提示词，换了说法也可能已经说到。`
        : short
          ? "观点、理由和例子都提到了，再展开一两句会更充分。"
          : "观点、理由和例子都有了。读一遍，看看例子是不是真的支持你的理由。",
  };
}
