import { createCoachState, ingestConversationEvidence } from "../coach/engine";
import type { Progress } from "../learning/types";
import { applyConversationAction, createConversationState } from "./engine";
import type { ConversationAction } from "./types";

export function applyConversationToProgress(
  progress: Progress,
  action: ConversationAction,
): Progress {
  const before = progress.conversation ?? createConversationState();
  const conversation = applyConversationAction(before, action);
  return conversation === before
    ? progress
    : {
        ...progress,
        conversation,
        coach:
          action.type === "next"
            ? ingestConversationEvidence(
                progress.coach ?? createCoachState(),
                conversation,
              )
            : progress.coach,
      };
}
