/**
 * "接话闯关": the written branching dialogues of the web app, one reply at a time. The learner
 * chooses what to say and builds the sentence; the other person answers that choice. Everything
 * is authored in advance.
 */
import {
  conversationScenarios,
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import type {
  ScenarioId,
  Slots,
  VariantId,
} from "../conversation/content-types";

export const talkScenes = conversationScenarios.map(({ id, title, goal }) => ({
  id,
  title,
  goal,
}));
/** The same scene with other conditions, for coming back. */
export const talkVariants: VariantId[] = ["practice", "baseline", "followup"];

export const talkStart = (id: ScenarioId, variant: VariantId) =>
  createConversationContext(id, variant);
export const talkTurn = (
  id: ScenarioId,
  variant: VariantId,
  node: string,
  slots: Slots,
) => getConversationTurn(id, variant, node, slots);

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
/** Any accepted wording is right, not only the one the tiles were cut from. */
export const talkMatches = (accepted: readonly string[], built: string) =>
  accepted.some((line) => plain(line) === plain(built));
