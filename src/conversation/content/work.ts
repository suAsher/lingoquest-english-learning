import type { TurnResolver } from "../content-types";
import { choice } from "./shared";

const settings = {
  practice: {
    task: "the team notes",
    deadline: "four p.m.",
    later: "five p.m.",
    obstacle: "you have a meeting until three thirty",
    firstScope: "the decisions",
    firstZh: "讨论的决定",
    secondScope: "the next steps",
    secondZh: "接下来要做的事",
    support: "check the names",
    supportZh: "核对人名",
  },
  baseline: {
    task: "the sales chart",
    deadline: "Friday",
    later: "Monday",
    obstacle: "the final numbers will arrive on Monday",
    firstScope: "this month",
    firstZh: "这个月的情况",
    secondScope: "the last three months",
    secondZh: "最近三个月的情况",
    support: "check the numbers",
    supportZh: "核对数字",
  },
  followup: {
    task: "the welcome email",
    deadline: "ten a.m.",
    later: "eleven a.m.",
    obstacle: "we will not have the room number until eleven",
    firstScope: "the first meeting",
    firstZh: "第一次会议",
    secondScope: "the first day",
    secondZh: "第一天的安排",
    support: "check the address",
    supportZh: "核对地址",
  },
} as const;

export const resolveWork: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (!c) return null;
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "clarify",
      partner: `Could you prepare ${c.task}? We need the main points. What would you like to check first?`,
      intent: "同事请你准备一份材料。先问清内容，或询问截止时间。",
      focus: "用一个具体问题确认任务要求，避免没弄清楚就答应完成。",
      choices: [
        choice(
          "scope",
          "先问需要包含什么",
          [
            `What should ${c.task} include?`,
            `Could you tell me what to include in ${c.task}?`,
          ],
          { task: c.task, scope: "the main points" },
          "clarify",
        ),
        choice(
          "deadline",
          "先问什么时候需要",
          [
            `When do you need ${c.task}?`,
            `What is the deadline for ${c.task}?`,
          ],
          { task: c.task, scope: "the main points" },
          "time",
        ),
      ],
    };
  if (
    slots.task !== c.task ||
    !["the main points", c.firstScope, c.secondScope].includes(slots.scope)
  )
    return null;
  if (nodeId === "clarify")
    return {
      id: nodeId,
      expressionId: "describe",
      partner: `For ${c.task}, you can focus on ${c.firstScope} or ${c.secondScope}. Which part will you cover?`,
      intent: `明确材料要写${c.firstZh}，还是${c.secondZh}。`,
      focus: "说清你会覆盖的内容，让同事知道最终会收到什么。",
      choices: [
        choice(
          "first-scope",
          `我写${c.firstZh}`,
          [
            `I'll focus on ${c.firstScope}.`,
            `I'll include information about ${c.firstScope}.`,
          ],
          { scope: c.firstScope },
          "time",
        ),
        choice(
          "second-scope",
          `我写${c.secondZh}`,
          [
            `I'll focus on ${c.secondScope}.`,
            `I'll include information about ${c.secondScope}.`,
          ],
          { scope: c.secondScope },
          "time",
        ),
      ],
    };
  if (nodeId === "time")
    return {
      id: nodeId,
      expressionId: "plan",
      partner: `I need ${c.task} by ${c.deadline}, but ${c.obstacle}. What can you send me?`,
      intent: "原定时间有困难。协商晚一点交完整材料，或按原时间先交草稿。",
      focus: "同时说清交什么和什么时候交，让对方能安排接下来的工作。",
      choices: [
        choice(
          "later",
          "晚一点交完整材料",
          [
            `I can send the full version by ${c.later}.`,
            `I'll have the complete version ready by ${c.later}.`,
          ],
          { deadline: c.later, format: "the full version" },
          "support",
        ),
        choice(
          "draft",
          "原定时间先交草稿",
          [
            `I can send a draft by ${c.deadline}.`,
            `I'll have a first draft ready by ${c.deadline}.`,
          ],
          { deadline: c.deadline, format: "a draft" },
          "support",
        ),
      ],
    };
  if (
    !(
      (slots.deadline === c.later && slots.format === "the full version") ||
      (slots.deadline === c.deadline && slots.format === "a draft")
    )
  )
    return null;
  if (nodeId === "support")
    return {
      id: nodeId,
      expressionId: "request",
      partner: `${slots.format === "a draft" ? "A draft" : "The full version"} of ${slots.task} by ${slots.deadline} works. How can I help?`,
      intent: `同事愿意帮忙。请对方${c.supportZh}，或检查文字。`,
      focus: "提出具体的帮助请求，不能只说需要帮助却不说明要做什么。",
      choices: [
        choice(
          "details",
          `请帮我${c.supportZh}`,
          [`Could you ${c.support}, please?`, `Can you help me ${c.support}?`],
          { support: c.support },
          "confirm",
        ),
        choice(
          "writing",
          "请帮我检查文字",
          [
            "Could you check the writing, please?",
            "Can you help me check the writing?",
          ],
          { support: "check the writing" },
          "confirm",
        ),
      ],
    };
  if (![c.support, "check the writing"].includes(slots.support)) return null;
  if (nodeId === "confirm")
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `You'll send ${slots.format} of ${slots.task} about ${slots.scope} by ${slots.deadline}. I'll ${slots.support}. Will you email it or use our shared folder?`,
      intent: "任务、时间和帮助已经确定。最后确认发送方式。",
      focus: "明确说出邮件或共享文件夹，并再次确认交付时间。",
      choices: [
        choice(
          "email",
          "按约定时间发邮件",
          [
            `I'll email it by ${slots.deadline}.`,
            `I'll send it by email before ${slots.deadline}.`,
          ],
          { channel: "email" },
          null,
        ),
        choice(
          "folder",
          "按约定时间放到共享文件夹",
          [
            `I'll put it in our shared folder by ${slots.deadline}.`,
            `I'll share it in the folder before ${slots.deadline}.`,
          ],
          { channel: "shared folder" },
          null,
        ),
      ],
    };
  return null;
};
