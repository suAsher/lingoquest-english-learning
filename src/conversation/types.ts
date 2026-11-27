import type { ScenarioId, VariantId, Slots } from "./content-types";
export type ConversationKind = "practice" | "baseline" | "followup";
export type ConversationSource = "text" | "transcript" | "self";
export interface ConversationResponse {
  nodeId: string;
  partner: string;
  response: string;
  choiceId: string;
  source: ConversationSource;
  modality: "write" | "speak";
  hints: 0 | 1 | 2;
  retries: number;
  day: string;
}
export interface ConversationFeedback {
  status: "accepted" | "unverified" | "retry";
  message: string;
  response: string;
  choiceId: string | null;
  day: string;
  source: ConversationSource;
  modality: "write" | "speak";
  hints: 0 | 1 | 2;
}
export interface ConversationSession {
  id: number;
  scenarioId: ScenarioId;
  variant: VariantId;
  kind: ConversationKind;
  day: string;
  completedDay: string | null;
  nodeId: string;
  slots: Slots;
  modality: "write" | "speak";
  draft: string;
  hints: 0 | 1 | 2;
  retries: number;
  feedback: ConversationFeedback | null;
  turns: ConversationResponse[];
  recordings: { nodeId: string; recordingId: string }[];
  complete: boolean;
}
export interface ConversationWeek {
  startedDay: string;
  baseline: ConversationSession;
  followup: ConversationSession | null;
}
export interface ConversationState {
  sequence: number;
  active: ConversationSession | null;
  history: ConversationSession[];
  week: ConversationWeek | null;
  practiceDays: string[];
}
export interface ConversationStats {
  turns: number;
  withoutHints: number;
  selfChecks: number;
  textChecks: number;
  transcribed: number;
  retries: number;
  speaking: number;
}
export interface ConversationWeekSummary {
  status:
    | "not-started"
    | "baseline-in-progress"
    | "waiting"
    | "ready"
    | "complete";
  availableDay: string | null;
  daysRemaining: number;
  baseline: ConversationSession | null;
  followup: ConversationSession | null;
  baselineStats: ConversationStats | null;
  followupStats: ConversationStats | null;
}
type At = { sessionId: number; nodeId: string };
export type ConversationAction =
  | { type: "start"; scenarioId: ScenarioId; kind: ConversationKind }
  | (At & { type: "draft"; value: string })
  | (At & { type: "modality"; value: "write" | "speak" })
  | (At & { type: "hint"; level: 1 | 2 })
  | (At & { type: "submit"; value?: string; input?: "typed" | "transcript" })
  | (At & {
      type: "spoken";
      choiceId?: string;
      assessment: "met" | "retry" | "unsure";
    })
  | (At & { type: "assess"; choiceId: string })
  | (At & { type: "recording"; recordingId: string })
  | (At & { type: "retry" | "next" });
