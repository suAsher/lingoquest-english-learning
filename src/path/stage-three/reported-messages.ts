import { buildUnit, question, turn, word } from "./build-unit";

export const reportedMessagesUnit = buildUnit({
  id: "reported-messages",
  day: 25,
  title: "把别人的话转达清楚",
  theme: "基础间接引语",
  emoji: "💬",
  location: "转达改期信息",
  goal: "用 said that 转述过去收到的信息，正确调整人物、时间和基础时态。",
  words: [
    word(
      "message",
      "消息；口信",
      "/ˈmesɪdʒ/",
      "Her message said the meeting was on Friday.",
      "她的消息说会议在周五。",
    ),
    word(
      "reschedule",
      "重新安排时间",
      "/ˌriːˈʃedjuːl/",
      "We need to reschedule the meeting.",
      "我们需要重新安排会议时间。",
    ),
    word(
      "available",
      "有空的；可用的",
      "/əˈveɪləbl/",
      "She said she was available after lunch.",
      "她说她午饭后有空。",
    ),
    word(
      "forward",
      "转发",
      "/ˈfɔːwəd/",
      "Please forward the message to our group.",
      "请把消息转发到我们群里。",
    ),
    word(
      "She said that the meeting was on Friday.",
      "她说会议在周五。",
      "",
      "She said that the meeting was on Friday.",
      "她说会议在周五。",
      true,
    ),
    word(
      "He said he would send the address.",
      "他说他会发送地址。",
      "",
      "He said he would send the address.",
      "他说他会发送地址。",
      true,
    ),
  ],
  slides: [
    {
      title: "从原话变成转述",
      body: "转达过去收到的消息，可用 said (that)…。以过去视角转述时，常把 am / is 改成 was，把 will 改成 would；要根据原意调整人称。",
      en: "Nora said, 'The meeting is on Friday.' → She said that the meeting was on Friday.",
      zh: "Nora 说：‘会议在周五。’→ 她说会议在周五。",
      tip: "本单元练常见过去视角转述，不把时态变化说成所有语境下的绝对规则。",
    },
    {
      title: "谁做什么，不要转错",
      body: "如果原话是 I will send the address，转述说话者是男性时可说 He said he would send the address。不要误说成“我会发”。",
      en: "He said he would send the address.",
      zh: "他说他会发送地址。",
      tip: "Said 后可省 that；told 常需要对象，例如 told me。",
    },
    {
      title: "给接收者明确时间",
      body: "转述 tomorrow、here 等词时，要看你现在的时间地点。直接说 Friday at two 往往比含糊的 tomorrow 更清楚。",
      en: "She said the meeting was on Friday at two.",
      zh: "她说会议在周五两点。",
      tip: "重要信息可以请对方确认，再转发原消息。",
    },
  ],
  checks: [
    question(
      "choice",
      "昨天 Nora 说 I am free after lunch。用过去视角转述。",
      "Report Nora's earlier message.",
      "转述 Nora 早先的消息。",
      [
        "She said she was free after lunch.",
        "She said I was free after lunch.",
        "She said she were free after lunch.",
      ],
      "She said she was free after lunch.",
      "Nora 原话的 I 指 Nora，转述时用 she；过去视角下 am 改为 was。",
    ),
    question(
      "listen",
      "听口信：谁将发送地址？",
      "He said he would send the address.",
      "他说他会发送地址。",
      ["说原话的那位男性", "正在听消息的所有人", "咖啡馆的每位顾客"],
      "说原话的那位男性",
      "He said he would… 保留“他承诺发送”的意思。",
    ),
    question(
      "build",
      "拼出会议改期口信",
      "She said that the meeting was on Friday.",
      "她说会议在周五。",
      ["She", "said", "that", "the", "meeting", "was", "on", "Friday."],
      "She said that the meeting was on Friday.",
      "Said that 引出所转述的内容。",
    ),
    question(
      "choice",
      "精读中 Nora 为什么再发一条清楚的信息？",
      "Why did Nora send a clear final message?",
      "Nora 为什么发送最后一条清楚的消息？",
      ["有人错过了前一条更新", "她想让大家去错地方", "她决定不再开会"],
      "有人错过了前一条更新",
      "有同伴没看见改期更新，因此需要把日期、时间和地点再次说清楚。",
    ),
    question(
      "choice",
      "原话 I will bring the map，转述一位男性昨天的承诺。",
      "Keep the speaker and action unchanged.",
      "保持说话者与动作的对应关系。",
      [
        "He said he would bring the map.",
        "He said I will bring his map yesterday.",
        "He said he would brought the map.",
      ],
      "He said he would bring the map.",
      "Will 在这里变 would，would 后接原形 bring，人称指向原说话者。",
    ),
    question(
      "build",
      "拼出转述承诺的句子",
      "He said he would send the address.",
      "他说他会发送地址。",
      ["He", "said", "he", "would", "send", "the", "address."],
      "He said he would send the address.",
      "Would 后用动词原形 send。",
    ),
  ],
  steps: [
    turn(
      "What did Nora say about the meeting?",
      "Nora 对会议时间说了什么？",
      "角色卡：Nora 的消息说明会议在周五。",
      "She said that the meeting was on Friday.",
      "Friday works for me.",
      "准确转述日期。",
      [
        ["She said that the meeting was on Monday.", "日期与角色卡不符。"],
        ["I said I was a meeting.", "没有传达会议日期，意思也不成立。"],
      ],
    ),
    turn(
      "Did she mention a time?",
      "她提到具体时间了吗？",
      "角色卡：周五两点。",
      "She said it was at two.",
      "I will put that in my calendar.",
      "It 指前面提到的会议，补充两点这一信息。",
      [
        ["She said it was at midnight.", "角色卡是下午两点，不是午夜。"],
        ["She said time is a person.", "句子没有表达有用的时间信息。"],
      ],
    ),
    turn(
      "What did Ben promise to do?",
      "Ben 答应做什么？",
      "角色卡：Ben 说 I will send the address。输入 He said he would send the address.。",
      "He said he would send the address.",
      "Great. Then everyone can find the room.",
      "正确调整人称，并用 would send 转述承诺。",
      [
        ["He said I would cancel the meeting.", "改变了人物与承诺的内容。"],
        ["He said he would sent the address.", "Would 后需要原形 send。"],
      ],
      [
        "He said he would send the address.",
        "He said that he would send the address.",
      ],
    ),
    turn(
      "Can you repeat Nora's main message?",
      "你能再说一次 Nora 的主要消息吗？",
      "角色卡：会议在周五。输入 She said that the meeting was on Friday.。",
      "She said that the meeting was on Friday.",
      "Thanks. I have the correct day now.",
      "转述原信息，不添加未经确认的内容。",
      [
        ["She said the meeting was yesterday.", "与周五这一给定日期不符。"],
        ["She said the meeting will was Friday.", "Will was 的组合不成立。"],
      ],
      [
        "She said that the meeting was on Friday.",
        "She said the meeting was on Friday.",
      ],
    ),
  ],
  study: {
    title: "One Message, Three Versions",
    paragraphs: [
      {
        en: "On Wednesday, Nora sent her project group a message: the meeting was moving from Thursday to Friday. She explained that the community room would not be available on Thursday.",
        zh: "周三，Nora 给项目小组发消息：会议从周四改到周五。她解释说，社区活动室周四不能使用。",
      },
      {
        en: "Ben read the update and told a friend about the new day. He said he would send the address after lunch, because the new room was upstairs.",
        zh: "Ben 读了更新，并告诉一位朋友 Nora 改了日期。他说午饭后会发地址，因为新房间在楼上。",
      },
      {
        en: "Another member missed the first message and thought the meeting was still on Thursday. Instead of blaming anyone, Nora sent one clear note with Friday, two o'clock, and the full address.",
        zh: "另一位成员没看到第一条消息，以为会议仍在周四。Nora 没有责备任何人，而是发了一条清楚的说明，列出周五、两点和完整地址。",
      },
      {
        en: "At the meeting, everyone agreed to forward important updates to the same group. Reporting a message means keeping its meaning accurate, not simply changing a few words.",
        zh: "开会时，大家同意把重要更新转发到同一个群。转述消息意味着准确保留原意，而不只是改动几个词。",
      },
    ],
    grammar: [
      {
        title: "过去视角转述：said (that)…",
        explanation:
          "转述过去的话时常做时态后移；本单元先练 is / am → was。仍然有效的信息在某些语境下可不后移。",
        examples: [
          { en: "She said the room was available.", zh: "她说房间可用。" },
          { en: "He said he was busy.", zh: "他说他很忙。" },
        ],
        contrast: {
          wrong: "She said I was busy.",
          correct: "She said she was busy.",
          reason:
            "如果原话的 I 指她本人，转述时应保留这个人物指向，不能变成我。",
        },
      },
      {
        title: "转述未来承诺：will → would",
        explanation: "从过去视角转述当时对未来的承诺，常用 would + 动词原形。",
        examples: [
          { en: "He said he would send the address.", zh: "他说他会发地址。" },
          {
            en: "She said she would call after lunch.",
            zh: "她说她午饭后会打电话。",
          },
        ],
        contrast: {
          wrong: "He said he would sent the address.",
          correct: "He said he would send the address.",
          reason: "Would 后应接原形 send，不是过去式 sent。",
        },
      },
    ],
    retellCues: [
      "Nora's change from Thursday to Friday",
      "Ben's promise about the address",
      "A member who missed the update",
      "The clear final message and a better group habit",
    ],
    transferPrompt:
      "转述一条真实或虚构的改期通知：保持日期、人物和行动准确，说明谁答应做什么。",
  },
  speaking: {
    prompt:
      "转述一次计划变更。先交代谁说了什么、原安排如何变化，再转达一项承诺，最后用明确日期和时间确认新安排。",
    modelAnswer:
      "Yesterday, Mia told our group that the practice session was on Saturday instead of Friday. She said the usual room was not available. Leo said he would book another room and send the details after lunch. I checked the message and asked whether the starting time was still ten. Mia confirmed it was. I forwarded the clear final plan so nobody would have to guess.",
    translation:
      "昨天 Mia 告诉小组，练习从周五改到了周六。她说原来的房间不能用。Leo 说他会预约另一个房间，并在午饭后发送详情。我查看消息，并询问开始时间是否仍是十点。Mia 确认是的。我转发了清楚的最终计划，让大家不必猜测。",
    checklist: [
      "我准确保留了原消息中的人物、日期和行动。",
      "我用 said (that) 转述，并尝试 would + 原形表达承诺。",
      "我给出了接收者可以直接使用的明确安排。",
    ],
    seconds: 90,
  },
});
