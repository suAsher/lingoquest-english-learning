import type { ConversationChoice, Slots, VariantId } from "../content-types";

export const conversationVariants: VariantId[] = [
  "practice",
  "baseline",
  "followup",
];
export function choice(
  id: string,
  labelZh: string,
  accepted: string[],
  updates: Slots,
  next: string | null,
): ConversationChoice {
  return { id, labelZh, accepted, updates, next };
}
export const yes = ["Yes, that's right. Thank you.", "That's correct. Thanks."];
