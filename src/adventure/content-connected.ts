import { line, type RawEncounter } from "./content-shared";

export const connectedEncounters: RawEncounter[] = [
  {
    id: "camp-plans",
    stage: 5,
    title: "暮色集合点",
    npc: "Ava · 队伍联络员",
    scene: "下一段路需要大家配合。提出计划，再确认时间或分工。",
    unitId: "plans",
    intents: [
      {
        id: "collect",
        title: "安排领取物资 · 60金币",
        reward: "coins",
        steps: [
          line(
            "We need to collect our supplies. When are you free?",
            "建议明天上午去领取物资。",
            "Let's collect the supplies tomorrow morning.",
            "我们明天上午去领取物资吧。",
            [
              "We can collect the supplies tomorrow morning.",
              "Shall we collect the supplies tomorrow morning?",
            ],
          ),
          line(
            "Good idea. Shall we meet at nine?",
            "同意九点，并说出集合地点北门。",
            "Nine is fine. Let's meet at the north gate.",
            "九点可以。我们在北门见吧。",
            [
              "Nine is fine. We can meet at the north gate.",
              "Let's meet at the north gate at nine.",
            ],
          ),
        ],
      },
      {
        id: "check",
        title: "安排检查装备 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "Some of our equipment needs a check.",
            "建议出发前检查装备。",
            "We should check our equipment before we leave.",
            "我们应该在出发前检查装备。",
            [
              "Let's check our equipment before we leave.",
              "We need to check our equipment before leaving.",
            ],
          ),
          line(
            "I can check the ropes. What can you do?",
            "你来检查灯，回应自己的分工。",
            "I can check the lights.",
            "我可以检查灯。",
            ["I'll check the lights.", "Let me check the lights."],
          ),
        ],
      },
      {
        id: "break",
        title: "商量休息时间 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "We have a long walk ahead. Any suggestions?",
            "建议先休息十分钟。",
            "Let's take a ten-minute break first.",
            "我们先休息十分钟吧。",
            [
              "We should take a ten-minute break first.",
              "Can we take a ten-minute break first?",
            ],
          ),
          line(
            "That sounds good. Then we can leave at three.",
            "确认三点出发。",
            "So we're leaving at three, right?",
            "所以我们三点出发，对吗？",
            ["We're leaving at three, right?", "We'll leave at three, right?"],
          ),
        ],
      },
    ],
  },
  {
    id: "camp-help",
    stage: 6,
    title: "回声维修屋",
    npc: "Ben · 营地维修员",
    scene: "旅途遇到了问题。说清困难，提出具体请求，然后回应对方的安排。",
    unitId: "study",
    intents: [
      {
        id: "carry",
        title: "请人帮忙搬物资 · 60金币",
        reward: "coins",
        steps: [
          line(
            "You look busy. Is everything all right?",
            "箱子太重，请对方帮你搬一下。",
            "This box is heavy. Could you help me carry it?",
            "这个箱子很重。你能帮我搬一下吗？",
            [
              "Could you help me carry this heavy box?",
              "Can you help me carry this box? It's heavy.",
            ],
          ),
          line(
            "Of course. Where should we put it?",
            "请把箱子放在门旁边。",
            "Please put it next to the door.",
            "请把它放在门旁边。",
            [
              "Let's put it next to the door.",
              "Could you put it next to the door, please?",
            ],
          ),
        ],
      },
      {
        id: "repair",
        title: "请维修员检查工具 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "What seems to be the problem?",
            "灯不亮了，请维修员检查一下。",
            "The light isn't working. Could you check it?",
            "灯不亮了。你能检查一下吗？",
            [
              "My light isn't working. Can you check it?",
              "Could you check this light? It isn't working.",
            ],
          ),
          line(
            "I can fix it, but it will take twenty minutes.",
            "表示可以等二十分钟，并感谢。",
            "I can wait twenty minutes. Thank you.",
            "我可以等二十分钟，谢谢。",
            [
              "That's fine. I can wait twenty minutes.",
              "Twenty minutes is fine. Thank you.",
            ],
          ),
        ],
      },
      {
        id: "learn",
        title: "请队友讲解地图 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "Have you worked out the route yet?",
            "你不明白地图上的标记，请对方解释。",
            "I don't understand this sign. Could you explain it?",
            "我不明白这个标记。你能解释一下吗？",
            [
              "Could you explain this sign? I don't understand it.",
              "Can you explain this sign to me?",
            ],
          ),
          line(
            "It means the path is closed. We need another route.",
            "用自己的话确认需要换一条路线。",
            "So we need to take a different route.",
            "所以我们需要走另一条路线。",
            [
              "We need a different route, right?",
              "So we should take another route.",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "camp-experiences",
    stage: 7,
    title: "极光故事篝火",
    npc: "Iris · 极光向导",
    scene: "队友想了解你的旅途经验。回应经历，再补充一个具体信息，让交流继续。",
    unitId: "life-experiences",
    intents: [
      {
        id: "market",
        title: "分享交易经验 · 60金币",
        reward: "coins",
        steps: [
          line(
            "Have you ever bought anything at a night market?",
            "按角色卡回答：去过夜市，并买过食物。",
            "Yes, I've bought food at a night market.",
            "是的，我在夜市买过食物。",
            [
              "Yes, I have. I've bought food at a night market.",
              "I've bought food at a night market before.",
            ],
          ),
          line(
            "What did you buy on your last visit?",
            "按角色卡补充：上次买了面包和水果。",
            "I bought some bread and fruit.",
            "我买了一些面包和水果。",
            [
              "I bought bread and fruit.",
              "On my last visit, I bought some bread and fruit.",
            ],
          ),
        ],
      },
      {
        id: "safe",
        title: "分享互助经历 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "Have you ever helped someone during a trip?",
            "按角色卡回答：你帮过一位迷路的旅人。",
            "Yes, I've helped a traveller who was lost.",
            "是的，我帮助过一位迷路的旅人。",
            [
              "I've helped a traveller who was lost.",
              "Yes, I have helped a lost traveller.",
            ],
          ),
          line(
            "How did you help them?",
            "按角色卡补充：你带对方去了车站。",
            "I took them to the station.",
            "我带对方去了车站。",
            [
              "I showed them the way to the station.",
              "I helped them get to the station.",
            ],
          ),
        ],
      },
      {
        id: "rest",
        title: "分享休息经验 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "Have you ever travelled a long way on foot?",
            "按角色卡回答：你曾徒步去过山里。",
            "Yes, I've walked in the mountains before.",
            "是的，我以前在山里徒步过。",
            [
              "I've walked in the mountains before.",
              "Yes, I have walked in the mountains.",
            ],
          ),
          line(
            "What helped you when you were tired?",
            "按角色卡补充：短暂休息后感觉好多了。",
            "I felt better after a short break.",
            "短暂休息后，我感觉好多了。",
            [
              "A short break helped me feel better.",
              "I took a short break and felt better.",
            ],
          ),
        ],
      },
    ],
  },
  {
    id: "camp-reasons",
    stage: 8,
    title: "星门决策桌",
    npc: "Kai · 远征队长",
    scene: "最后一段旅程有几种选择。表达你的决定，解释理由，并回应队友的顾虑。",
    unitId: "connected-opinions",
    intents: [
      {
        id: "supplies",
        title: "解释补给选择 · 60金币",
        reward: "coins",
        steps: [
          line(
            "Should we leave now or collect more supplies?",
            "按角色卡选择先拿补给，因为前路很长。",
            "I'd collect more supplies because the journey is long.",
            "我会多拿些补给，因为旅程很长。",
            [
              "We should collect more supplies because the journey is long.",
              "I think we need more supplies because the journey is long.",
            ],
          ),
          line(
            "But that will take more time. Is it worth it?",
            "回应：虽然需要时间，但这样更安全。",
            "Although it takes time, it will make the journey safer.",
            "虽然这需要时间，但会让旅程更安全。",
            [
              "It takes time, but it will make the journey safer.",
              "Although it takes more time, the journey will be safer.",
            ],
          ),
        ],
      },
      {
        id: "repair",
        title: "解释安全优先 · 修复25生命",
        reward: "repair",
        steps: [
          line(
            "We can repair the gate or save our materials. What do you think?",
            "提出先修城门，并说明它保护大家。",
            "We should repair the gate because it protects everyone.",
            "我们应该修好城门，因为它保护所有人。",
            [
              "I'd repair the gate because it protects everyone.",
              "I think we should repair the gate because it protects everyone.",
            ],
          ),
          line(
            "What if we need those materials later?",
            "回应：以后可以再收集，安全更重要。",
            "We can collect more later, but safety comes first.",
            "我们以后可以再收集，但安全第一。",
            [
              "We can get more materials later, but safety comes first.",
              "Safety comes first. We can collect more later.",
            ],
          ),
        ],
      },
      {
        id: "rest",
        title: "解释休息安排 · 恢复3能量",
        reward: "energy",
        steps: [
          line(
            "Should we keep walking or stop for a break?",
            "建议休息，因为队伍已经很累。",
            "I suggest a break because the team is tired.",
            "我建议休息一下，因为队伍很累。",
            [
              "We should take a break because the team is tired.",
              "Let's take a break because everyone is tired.",
            ],
          ),
          line(
            "Will we still arrive before dark?",
            "说明休息很短，之后可以继续前进。",
            "If we take a short break, we can still arrive before dark.",
            "如果我们短暂休息，仍能在天黑前到达。",
            [
              "We can still arrive before dark if we take a short break.",
              "Yes. A short break won't stop us arriving before dark.",
            ],
          ),
        ],
      },
    ],
  },
];
