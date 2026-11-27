import type { CoachExpression, CoachTask, ExpressionId } from "./types";
import type { ScenarioId } from "../conversation/content-types";
type TaskInput = [ScenarioId, string, string, string, string[]];
function expression(
  id: ExpressionId,
  title: string,
  pattern: string,
  meaning: string,
  inputs: TaskInput[],
): CoachExpression {
  const tasks = inputs.map(
    ([context, partner, prompt, focus, accepted], i) => ({
      id: `${id}-${i + 1}`,
      expressionId: id,
      context,
      partner,
      prompt,
      focus,
      accepted,
    }),
  );
  return { id, title, pattern, meaning, example: tasks[0].accepted[0], tasks };
}
export const coachExpressions: CoachExpression[] = [
  expression(
    "request",
    "礼貌提出请求",
    "Could I have …?",
    "清楚说出想要什么。",
    [
      [
        "cafe",
        "What would you like?",
        "你想要一杯水，请礼貌地告诉店员。",
        "说明要水，不能只说 please。",
        ["Could I have some water, please?", "I'd like some water, please."],
      ],
      [
        "hotel",
        "How can I help you?",
        "向酒店前台要一条毛巾。",
        "说出需要毛巾。",
        ["Could I have a towel, please?", "I'd like a towel, please."],
      ],
    ],
  ),
  expression(
    "clarify",
    "没听清时追问",
    "Could you … again?",
    "主动请求重复或解释。",
    [
      [
        "directions",
        "Turn left after the bridge.",
        "没听清路线，请对方再说一遍。",
        "需要提出重复请求。",
        ["Could you say that again, please?", "Can you repeat that, please?"],
      ],
      [
        "work",
        "Send the report before noon.",
        "对方说得太快，请放慢一点。",
        "请对方放慢语速。",
        [
          "Could you speak more slowly, please?",
          "Can you say that more slowly, please?",
        ],
      ],
    ],
  ),
  expression(
    "confirm",
    "核对关键信息",
    "So, … right?",
    "把时间、地点等再确认一次。",
    [
      [
        "appointment",
        "We can meet at three.",
        "确认见面时间是三点。",
        "需要明确提到三点。",
        ["So, three o'clock, right?", "We are meeting at three, right?"],
      ],
      [
        "transport",
        "Your train leaves from platform two.",
        "确认火车在二号站台。",
        "需要明确提到二号站台。",
        [
          "So, platform two, right?",
          "The train leaves from platform two, right?",
        ],
      ],
    ],
  ),
  expression(
    "change",
    "调整原来的选择",
    "Could I change …?",
    "在情况变化时提出新选择。",
    [
      [
        "cafe",
        "Your coffee is ready to order.",
        "你改变主意，想把咖啡换成茶。",
        "需要说明新的饮料是茶。",
        [
          "Could I change it to tea, please?",
          "Actually, I'd like tea instead.",
        ],
      ],
      [
        "appointment",
        "Shall we meet on Monday?",
        "周一不方便，请改到周二。",
        "需要说清新的日期是周二。",
        ["Could we meet on Tuesday instead?", "Can we change it to Tuesday?"],
      ],
    ],
  ),
  expression(
    "reason",
    "解释自己的理由",
    "… because …",
    "用一个原因让对方理解选择。",
    [
      [
        "restaurant",
        "Why would you like the soup?",
        "你觉得冷，所以想喝汤。",
        "把冷和选择汤联系起来。",
        ["I'd like soup because I'm cold.", "I want soup because I feel cold."],
      ],
      [
        "weekend",
        "Why do you want to stay home?",
        "你累了，所以想留在家里。",
        "说明疲倦这个原因。",
        [
          "I want to stay home because I'm tired.",
          "I'd like to stay home because I feel tired.",
        ],
      ],
    ],
  ),
  expression(
    "compare",
    "比较两个选择",
    "… is … than …",
    "说明两个选择有什么差别。",
    [
      [
        "shopping",
        "Which bag would you choose?",
        "蓝色包比红色包便宜，说出这个比较。",
        "包含两种包和更便宜的关系。",
        [
          "The blue bag is cheaper than the red one.",
          "The blue one costs less than the red one.",
        ],
      ],
      [
        "transport",
        "Should we take the bus or walk?",
        "坐公交比步行快，说出比较。",
        "把公交与步行按速度比较。",
        [
          "Taking the bus is faster than walking.",
          "The bus is quicker than walking.",
        ],
      ],
    ],
  ),
  expression(
    "preference",
    "表达个人偏好",
    "I'd prefer …",
    "告诉对方更喜欢哪个选择。",
    [
      [
        "hotel",
        "Would you like a quiet room or a room near the lift?",
        "你更想要安静的房间。",
        "明确选择安静的房间。",
        ["I'd prefer a quiet room.", "I'd like a quiet room, please."],
      ],
      [
        "social",
        "Do you prefer films or books?",
        "告诉新朋友你更喜欢读书。",
        "明确选择书或阅读。",
        ["I prefer books.", "I prefer reading books."],
      ],
    ],
  ),
  expression(
    "describe",
    "描述具体特征",
    "It is …",
    "说出帮助对方辨认的特征。",
    [
      [
        "help",
        "What does your bag look like?",
        "你的包又小又黑，描述这两个特征。",
        "同时说明大小和颜色。",
        ["It is small and black.", "My bag is small and black."],
      ],
      [
        "shopping",
        "What kind of shirt are you looking for?",
        "你想找一件白色长袖衬衫。",
        "同时说清颜色和长袖。",
        [
          "I'm looking for a white shirt with long sleeves.",
          "I'd like a white long-sleeved shirt.",
        ],
      ],
    ],
  ),
  expression(
    "past",
    "讲一件过去的事",
    "I went … yesterday.",
    "把已经发生的事情讲清楚。",
    [
      [
        "story",
        "What did you do yesterday?",
        "你昨天去了公园。",
        "说明昨天去公园这件事。",
        ["I went to the park yesterday.", "Yesterday, I visited the park."],
      ],
      [
        "social",
        "What did you do last weekend?",
        "你上周末看望了朋友。",
        "说明看望朋友和上周末。",
        [
          "I visited a friend last weekend.",
          "Last weekend, I went to see a friend.",
        ],
      ],
    ],
  ),
  expression("plan", "说出未来计划", "I'm going to …", "告诉对方准备做什么。", [
    [
      "weekend",
      "What are your plans for tomorrow?",
      "你明天打算去博物馆。",
      "说明明天要去博物馆。",
      [
        "I'm going to visit the museum tomorrow.",
        "I plan to go to the museum tomorrow.",
      ],
    ],
    [
      "work",
      "When will you send the report?",
      "你打算今晚发送报告。",
      "明确报告和今晚。",
      [
        "I'm going to send the report tonight.",
        "I'll send the report tonight.",
      ],
    ],
  ]),
  expression(
    "offer",
    "主动提供帮助",
    "Would you like me to …?",
    "用具体行动帮助对方。",
    [
      [
        "help",
        "This bag is very heavy.",
        "你可以帮忙拿包，主动提出帮助。",
        "明确提出帮忙拿包。",
        [
          "Would you like me to carry your bag?",
          "Can I help you carry the bag?",
        ],
      ],
      [
        "work",
        "I cannot find the meeting room.",
        "你愿意带同事去会议室。",
        "提出带对方去会议室。",
        [
          "I can show you the meeting room.",
          "Would you like me to show you the meeting room?",
        ],
      ],
    ],
  ),
  expression(
    "problem",
    "说明遇到的问题",
    "There is a problem with …",
    "说清问题，让对方能帮忙。",
    [
      [
        "hotel",
        "Is everything okay with your room?",
        "房间的灯坏了，告诉前台。",
        "明确灯不工作这个问题。",
        [
          "The light in my room is not working.",
          "There is a problem with the light in my room.",
        ],
      ],
      [
        "transport",
        "How can I help you?",
        "你错过了火车，需要帮助。",
        "说明错过火车。",
        ["I missed my train.", "I've missed my train and need some help."],
      ],
    ],
  ),
];
export function getCoachExpression(id: string) {
  return coachExpressions.find((x) => x.id === id);
}
export function getCoachTask(id: string): CoachTask | undefined {
  return coachExpressions.flatMap((x) => x.tasks).find((x) => x.id === id);
}
export function getCoachNarration(): string[] {
  return [
    ...new Set(
      coachExpressions.flatMap((x) =>
        x.tasks.flatMap((t) => [t.partner, ...t.accepted]),
      ),
    ),
  ];
}
