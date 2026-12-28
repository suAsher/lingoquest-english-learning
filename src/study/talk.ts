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
import { sentenceTokens } from "../vocab/placement-model";
import { checkOrder } from "./talk-order";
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

export interface TalkCheck {
  right: boolean;
  /** What to tell the learner. Empty for the wording of the recording. */
  message: string;
}

/**
 * Judges the sentence built from the tiles of `line`. Any natural order of these words is right,
 * and so is any other accepted wording that happens to use the same words.
 */
export function talkCheck(
  accepted: readonly string[],
  line: string,
  built: string,
): TalkCheck {
  const checks = [line, ...accepted].map((text) => checkOrder(text, built));
  if (checks[0].verdict === "same") return { right: true, message: "" };
  if (checks.some(({ verdict }) => verdict === "same" || verdict === "other"))
    return { right: true, message: `这样说也自然。录音里说的是：${line}` };
  if (checks[0].verdict === "reversed")
    return {
      right: false,
      message: "单词都对，但意思正好反了。看看“你想说”，是谁比谁好。",
    };
  const start = built.split(" ").slice(0, checks[0].fits).join(" ");
  return {
    right: false,
    message: start
      ? `语序还差一点。“${start}”放对了，从后面一个词开始调整。`
      : `语序还差一点。试试用“${sentenceTokens(line)[0]}”开头。`,
  };
}
