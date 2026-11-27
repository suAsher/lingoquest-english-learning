import type { TurnResolver } from "../content-types";
import { choice } from "./shared";

const settings = {
  practice: {
    when: "last Saturday",
    first: "the park",
    firstZh: "公园",
    second: "the art museum",
    secondZh: "美术馆",
    issue: "it started to rain",
    issueZh: "突然下雨",
    response: "we found a place to sit inside",
    alternative: "we went home early",
    responseZh: "找到室内座位",
    alternativeZh: "提前回家",
    reason: "it was close to home",
    reasonZh: "离家近",
    otherReason: "my friend wanted to go",
    otherReasonZh: "朋友想去",
  },
  baseline: {
    when: "last weekend",
    first: "the concert",
    firstZh: "音乐会",
    second: "the street market",
    secondZh: "街头集市",
    issue: "the concert started late",
    issueZh: "音乐会延迟开始",
    response: "we waited for it to start",
    alternative: "we left before it started",
    responseZh: "等到开始",
    alternativeZh: "开场前离开",
    reason: "I liked the music",
    reasonZh: "喜欢这里的音乐",
    otherReason: "my family invited me",
    otherReasonZh: "家人邀请我",
  },
  followup: {
    when: "yesterday",
    first: "the aquarium",
    firstZh: "水族馆",
    second: "the garden",
    secondZh: "花园",
    issue: "the ticket line was very long",
    issueZh: "买票队伍很长",
    response: "we bought tickets online",
    alternative: "we came back later",
    responseZh: "改为网上购票",
    alternativeZh: "晚一点再来",
    reason: "I wanted to take photos",
    reasonZh: "想拍照",
    otherReason: "my sister wanted to visit",
    otherReasonZh: "妹妹想去",
  },
} as const;
const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

export const resolveStory: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (!c) return null;
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "past",
      partner: `What did you do ${c.when}? Did you go to ${c.first} or ${c.second}?`,
      intent: `聊聊过去的一次出行：你去了${c.firstZh}，还是${c.secondZh}？`,
      focus: "用过去发生的事情回应，明确说出去了哪里。",
      choices: [
        choice(
          "first-place",
          `去了${c.firstZh}`,
          [`I went to ${c.first}.`, `I went to ${c.first} with a friend.`],
          { place: c.first, experience: "not discussed" },
          "problem",
        ),
        choice(
          "second-place",
          `去了${c.secondZh}`,
          [`I went to ${c.second}.`, `I went to ${c.second} with a friend.`],
          { place: c.second, experience: "no problem mentioned" },
          "reason",
        ),
      ],
    };
  if (![c.first, c.second].includes(slots.place as typeof c.first)) return null;
  if (nodeId === "problem") {
    if (slots.place !== c.first || slots.experience !== "not discussed")
      return null;
    return {
      id: nodeId,
      expressionId: "problem",
      partner: `At ${slots.place}, ${c.issue}. What did you do?`,
      intent: `那次遇到了${c.issueZh}。说说你后来怎么处理。`,
      focus: "说明问题后的实际行动，用过去时把经历接下去。",
      choices: [
        choice(
          "handled",
          c.responseZh,
          [
            `${sentence(c.response)}.`,
            `${sentence(c.issue)}, so ${c.response}.`,
          ],
          { experience: c.response },
          "reason",
        ),
        choice(
          "changed",
          c.alternativeZh,
          [
            `${sentence(c.alternative)}.`,
            `${sentence(c.issue)}, so ${c.alternative}.`,
          ],
          { experience: c.alternative },
          "reason",
        ),
      ],
    };
  }
  if (
    !(
      (slots.place === c.first &&
        [c.response, c.alternative].includes(
          slots.experience as typeof c.response,
        )) ||
      (slots.place === c.second && slots.experience === "no problem mentioned")
    )
  )
    return null;
  if (nodeId === "reason")
    return {
      id: nodeId,
      expressionId: "reason",
      partner: `Why did you choose ${slots.place}?`,
      intent: `解释为什么选择${slots.place === c.first ? c.firstZh : c.secondZh}。`,
      focus: "补充一个原因，而不是再次重复去过的地点。",
      choices: [
        choice(
          "own-reason",
          c.reasonZh,
          [
            `I chose it because ${c.reason}.`,
            `We went there because ${c.reason}.`,
          ],
          { reason: c.reason },
          "recommend",
        ),
        choice(
          "someone-else",
          c.otherReasonZh,
          [
            `I chose it because ${c.otherReason}.`,
            `We went there because ${c.otherReason}.`,
          ],
          { reason: c.otherReason },
          "recommend",
        ),
      ],
    };
  if (![c.reason, c.otherReason].includes(slots.reason as typeof c.reason))
    return null;
  if (nodeId === "recommend")
    return {
      id: nodeId,
      expressionId: "describe",
      partner: `You chose ${slots.place} because ${slots.reason}. How was it?`,
      intent: "给这次经历一个具体评价，说明喜欢的地方或不足。",
      focus: "用一句描述让朋友理解感受，只有好或不好还不够具体。",
      choices: [
        choice(
          "enjoyed",
          "很有意思，愿意推荐",
          [
            "It was interesting, and I enjoyed it.",
            "I had a good time because it was interesting.",
          ],
          { verdict: "interesting" },
          "plan",
        ),
        choice(
          "crowded",
          "人太多，体验一般",
          [
            "It was too crowded for me.",
            "There were too many people, so I didn't enjoy it much.",
          ],
          { verdict: "too crowded" },
          "plan",
        ),
      ],
    };
  if (!["interesting", "too crowded"].includes(slots.verdict)) return null;
  if (nodeId === "plan")
    return {
      id: nodeId,
      expressionId: "plan",
      partner: `You found ${slots.place} ${slots.verdict}. Would you go back at a quieter time or try somewhere new?`,
      intent: "根据刚才的经历，说说下次想再去，还是换个地方。",
      focus: "说出下一次的打算，让过去的经历自然接到后续交流。",
      choices: [
        choice(
          "return",
          "换个安静时段再去",
          [
            "I'd like to go back at a quieter time.",
            "I plan to visit again when it's quieter.",
          ],
          { nextPlan: "return when quieter" },
          null,
        ),
        choice(
          "new-place",
          "下次换一个新地方",
          [
            "I'd like to try somewhere new next time.",
            "I plan to visit a different place next time.",
          ],
          { nextPlan: "try somewhere new" },
          null,
        ),
      ],
    };
  return null;
};
