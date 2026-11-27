/** Authored finite conversations, independent of learner progress or scoring. */
export type ScenarioId =
  | "cafe"
  | "directions"
  | "appointment"
  | "shopping"
  | "hotel"
  | "restaurant"
  | "transport"
  | "help"
  | "social"
  | "work"
  | "story"
  | "weekend";
export type ExpressionId =
  | "request"
  | "clarify"
  | "confirm"
  | "change"
  | "reason"
  | "compare"
  | "preference"
  | "describe"
  | "past"
  | "plan"
  | "offer"
  | "problem";
export type VariantId = "practice" | "baseline" | "followup";
export type Slots = Record<string, string>;

export interface ConversationChoice {
  id: string;
  labelZh: string;
  accepted: string[];
  updates: Slots;
  next: string | null;
}
export interface ConversationTurn {
  id: string;
  /** Communication purpose; a completed turn is evidence, not mastery. */
  expressionId?: ExpressionId;
  partner: string;
  intent: string;
  /** One concrete information check, not a pronunciation/fluency judgment. */
  focus: string;
  choices: ConversationChoice[];
}
export interface ConversationScenario {
  id: ScenarioId;
  title: string;
  goal: string;
}
export interface ConversationContext {
  nodeId: string;
  slots: Slots;
}
export type TurnResolver = (
  variant: VariantId,
  nodeId: string,
  slots: Slots,
) => ConversationTurn | null;
