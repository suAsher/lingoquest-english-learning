import type { PracticeUnit } from "../content-types";

export const unit: PracticeUnit = {
  id: "plans",
  version: 1,
  title: "计划有变也能商量",
  goal: "说明明天的安排，无法赴约时说清楚，再提出替代方案。",
  prerequisites: ["appointments", "routines"],
  expressions: [
    {
      phraseId: "practice-going-to",
      english: "I'm going to visit a friend tomorrow.",
      meaning: "我打算明天去看望朋友。",
      tip: "I'm going to 后接动作；tomorrow 说明计划发生在明天。",
    },
    {
      phraseId: "practice-cant-make-it",
      english: "I can't make it.",
      meaning: "我去不了了。",
      tip: "这句可表示无法赴约；可补 I'm sorry 表达歉意，再给替代方案。",
    },
    {
      phraseId: "practice-instead",
      english: "Can we meet on Sunday instead?",
      meaning: "我们可以改到周日见吗？",
      tip: "Instead 表示改为另一个选择；星期前用 on。",
    },
  ],
  dialogue: [
    {
      speaker: "Alex",
      en: "What are you going to do tomorrow?",
      zh: "你明天打算做什么？",
    },
    {
      speaker: "Lin",
      en: "I'm going to visit a friend tomorrow.",
      zh: "我打算明天去看望朋友。",
    },
    {
      speaker: "Alex",
      en: "Can we still meet on Saturday?",
      zh: "我们周六还能见吗？",
    },
    {
      speaker: "Lin",
      en: "I'm sorry, I can't make it.",
      zh: "抱歉，我去不了了。",
    },
    {
      speaker: "Alex",
      en: "When would work for you?",
      zh: "你什么时候方便？",
    },
    {
      speaker: "Lin",
      en: "Can we meet on Sunday instead?",
      zh: "我们可以改到周日见吗？",
    },
    {
      speaker: "Alex",
      en: "Sunday works for me.",
      zh: "我周日可以。",
    },
  ],
  listen: {
    prompt: "两人最终决定哪天见面？",
    options: ["周日", "周六", "没有改时间"],
    answer: "周日",
    explanation: "林不能按原计划周六赴约，提出 Sunday instead，Alex 同意了。",
  },
  guided: [
    {
      id: "plans-guided-1",
      phraseId: "practice-going-to",
      situation: "你明天打算看望朋友。",
      partner: "What are you going to do tomorrow?",
      intent: "说明明天打算去看望一个朋友。",
      accepted: [
        "I'm going to visit a friend tomorrow.",
        "Tomorrow, I'm going to visit a friend.",
      ],
      focus: "是否说明计划动作 visit a friend 和时间 tomorrow？",
      omission: {
        example: "I visited a friend.",
        reason: "这是已经发生的事，不是明天的计划。",
      },
      success: "对方知道了你明天的安排。",
    },
    {
      id: "plans-guided-2",
      phraseId: "practice-cant-make-it",
      situation: "原定周六聚会，你现在无法参加。",
      partner: "Will you be there on Saturday?",
      intent: "礼貌说明自己去不了了。",
      accepted: [
        "I'm sorry, I can't make it.",
        "Sorry, I can't make it on Saturday.",
      ],
      focus: "是否明确说明不能赴约，而不只是说抱歉？",
      omission: {
        example: "Sorry.",
        reason: "仅道歉没有说明还能不能参加。",
      },
      success: "对方知道需要重新商量安排。",
    },
  ],
  challenge: [
    {
      id: "plans-challenge-1",
      phraseId: "practice-instead",
      situation: "对方询问另一个时间，你周日有空。",
      partner: "When can we meet instead?",
      intent: "提议改到周日见面。",
      accepted: [
        "Can we meet on Sunday instead?",
        "Could we meet on Sunday instead?",
      ],
      focus: "是否提出 Sunday 作为明确替代时间？",
      omission: {
        example: "Maybe another day.",
        reason: "另一天太模糊，还无法形成新安排。",
      },
      success: "对方可以确认周日是否方便。",
    },
    {
      id: "plans-challenge-2",
      phraseId: "practice-going-to",
      situation: "朋友问明天安排，你打算待在家里。",
      partner: "Any plans for tomorrow?",
      intent: "告诉对方明天打算待在家里。",
      accepted: [
        "I'm going to stay at home tomorrow.",
        "Tomorrow, I'm going to stay at home.",
      ],
      focus: "是否说明 stay at home 这个计划及 tomorrow？",
      omission: {
        example: "I stay at home.",
        reason: "这通常描述习惯，未明确明天的计划。",
      },
      success: "朋友知道你明天准备在家。",
    },
  ],
  transfer: [
    {
      id: "plans-transfer-1",
      phraseId: "practice-cant-make-it",
      situation: "你临时需要工作，不能参加今晚的晚餐。",
      partner: "Can you join us for dinner tonight?",
      intent: "道歉并说明今晚去不了了。",
      accepted: [
        "Sorry, I can't make it tonight.",
        "I'm sorry, I can't make it.",
      ],
      focus: "是否表达不能参加，而不是含糊拖延？",
      omission: {
        example: "Dinner tonight.",
        reason: "重复时间和活动，未说明能否参加。",
      },
      success: "朋友可以调整今晚的安排。",
    },
    {
      id: "plans-transfer-2",
      phraseId: "practice-instead",
      situation: "今晚无法见面，你想改到周一。",
      partner: "What day would be better?",
      intent: "提议改到周一见面。",
      accepted: [
        "Can we meet on Monday instead?",
        "Could we meet on Monday instead?",
      ],
      focus: "是否根据新情境提出 Monday？",
      omission: {
        example: "Can we meet on Sunday?",
        reason: "本轮可用时间是周一，照背周日不能完成意图。",
      },
      success: "对方可以考虑周一的新安排。",
    },
    {
      id: "plans-transfer-3",
      phraseId: "practice-going-to",
      situation: "同事问明天有什么安排，本轮角色明天去市场。",
      partner: "What are your plans for tomorrow?",
      intent: "告诉同事明天打算去市场。",
      accepted: [
        "I'm going to the market tomorrow.",
        "I'm going to visit the market tomorrow.",
      ],
      focus: "是否明确表达 tomorrow 的计划和 market？",
      omission: {
        example: "I went to the market.",
        reason: "过去式说明已经去过，不能表达明天计划。",
      },
      success: "同事知道你明天准备去市场。",
    },
  ],
};
