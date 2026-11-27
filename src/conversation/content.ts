import type {
  ConversationContext,
  ConversationScenario,
  ConversationTurn,
  ScenarioId,
  Slots,
  TurnResolver,
  VariantId,
  ExpressionId,
} from "./content-types";
import { resolveCafe } from "./content/cafe";
import { resolveDirections } from "./content/directions";
import { resolveAppointment } from "./content/appointment";
import { conversationVariants } from "./content/shared";
import { resolveShopping } from "./content/shopping";
import { resolveHotel } from "./content/hotel";
import { resolveRestaurant } from "./content/restaurant";
import { resolveTransport } from "./content/transport";
import { resolveHelp } from "./content/help";
import { resolveSocial } from "./content/social";
import { resolveWork } from "./content/work";
import { resolveStory } from "./content/story";
import { resolveWeekend } from "./content/weekend";

export const conversationScenarios: ConversationScenario[] = [
  {
    id: "cafe",
    title: "把一杯饮料点清楚",
    goal: "说明饮料、杯型和堂食或带走；遇到缺货时调整选择，再核对订单。",
  },
  {
    id: "directions",
    title: "问清楚怎样到达",
    goal: "询问目的地的路线，没听清时请求重复，再确认方向和出行方式。",
  },
  {
    id: "appointment",
    title: "约个方便的时间",
    goal: "提出见面日期，遇到时间冲突时协商，再确认时间和地点。",
  },
  {
    id: "shopping",
    title: "买到合适的衣服",
    goal: "说明需求、比较选择，遇到缺货时调整，再确认购买。",
  },
  {
    id: "hotel",
    title: "顺利入住酒店",
    goal: "核对预订，解释房间需求，协商调整并确认入住信息。",
  },
  {
    id: "restaurant",
    title: "把这顿饭安排好",
    goal: "说明用餐人数和口味限制，调整菜品并确认安排。",
  },
  {
    id: "transport",
    title: "坐上合适的车",
    goal: "确认目的地和班次，遇到时间变化时选择替代方案。",
  },
  {
    id: "help",
    title: "把求助说清楚",
    goal: "描述丢失的物品和经过，提供线索并确认下一步。",
  },
  {
    id: "social",
    title: "把初次见面聊下去",
    goal: "介绍自己、聊共同兴趣，接着追问并回应邀请。",
  },
  {
    id: "work",
    title: "把工作安排沟通清楚",
    goal: "澄清任务和截止时间，说明困难、协商帮助。",
  },
  {
    id: "story",
    title: "分享一次小经历",
    goal: "讲清发生了什么、为什么，回应追问并补充细节。",
  },
  {
    id: "weekend",
    title: "一起商量周末计划",
    goal: "比较选择、表达偏好和原因，遇到变化时一起调整。",
  },
];
const resolvers: Record<ScenarioId, TurnResolver> = {
  cafe: resolveCafe,
  directions: resolveDirections,
  appointment: resolveAppointment,
  shopping: resolveShopping,
  hotel: resolveHotel,
  restaurant: resolveRestaurant,
  transport: resolveTransport,
  help: resolveHelp,
  social: resolveSocial,
  work: resolveWork,
  story: resolveStory,
  weekend: resolveWeekend,
};
const firstNodes: Record<ScenarioId, string> = {
  cafe: "order",
  directions: "destination",
  appointment: "day",
  shopping: "need",
  hotel: "need",
  restaurant: "need",
  transport: "need",
  help: "need",
  social: "need",
  work: "need",
  story: "need",
  weekend: "need",
};

const legacyExpressions: Partial<
  Record<ScenarioId, Record<string, ExpressionId>>
> = {
  cafe: {
    order: "request",
    stock: "change",
    size: "preference",
    service: "preference",
    confirm: "confirm",
  },
  directions: {
    destination: "request",
    route: "clarify",
    repeat: "clarify",
    travel: "preference",
    confirm: "confirm",
  },
  appointment: {
    day: "plan",
    reschedule: "change",
    time: "plan",
    place: "plan",
    confirm: "confirm",
  },
};

export function getConversationScenario(
  id: string,
): ConversationScenario | undefined {
  return conversationScenarios.find((scene) => scene.id === id);
}
export function createConversationContext(
  scenarioId: ScenarioId,
  variant: VariantId,
): ConversationContext {
  if (
    !getConversationScenario(scenarioId) ||
    !conversationVariants.includes(variant)
  )
    throw new Error("对话场景无效。");
  return { nodeId: firstNodes[scenarioId], slots: {} };
}
export function getConversationTurn(
  scenarioId: ScenarioId,
  variant: VariantId,
  nodeId: string,
  slots: Slots,
): ConversationTurn | null {
  if (
    !getConversationScenario(scenarioId) ||
    !conversationVariants.includes(variant)
  )
    return null;
  const turn = resolvers[scenarioId](variant, nodeId, slots);
  if (!turn) return null;
  const expressionId =
    turn.expressionId ?? legacyExpressions[scenarioId]?.[nodeId];
  return expressionId ? { ...turn, expressionId } : turn;
}

/** Walk every authored branch and slot combination; includes held-out checkpoint audio. */
export function getConversationNarration(): string[] {
  const lines = new Set<string>();
  for (const scene of conversationScenarios)
    for (const variant of conversationVariants) {
      const start = createConversationContext(scene.id, variant);
      const visit = (node: string, slots: Slots, depth: number) => {
        if (depth >= 5) throw new Error("对话路径超过五轮，请检查内容。");
        const turn = getConversationTurn(scene.id, variant, node, slots);
        if (!turn) throw new Error("对话内容存在断开的分支。");
        lines.add(turn.partner);
        for (const choice of turn.choices) {
          choice.accepted.forEach((line) => lines.add(line));
          if (choice.next)
            visit(choice.next, { ...slots, ...choice.updates }, depth + 1);
        }
      };
      visit(start.nodeId, start.slots, 0);
    }
  return [...lines];
}
