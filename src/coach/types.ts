import type { ExpressionId, ScenarioId } from "../conversation/content-types";
export type { ExpressionId } from "../conversation/content-types";
export type CoachSource = "text" | "transcript" | "self";
export interface CoachTask {
  id: string;
  expressionId: ExpressionId;
  context: ScenarioId;
  partner: string;
  prompt: string;
  focus: string;
  accepted: string[];
}
export interface CoachExpression {
  id: ExpressionId;
  title: string;
  pattern: string;
  meaning: string;
  example: string;
  tasks: CoachTask[];
}
export interface CoachEvidence {
  id: string;
  expressionId: ExpressionId;
  context: ScenarioId;
  day: string;
  source: CoachSource;
  modality: "write" | "speak";
  hints: 0 | 1 | 2;
  retries: number;
  response: string;
  taskId?: string;
}
export interface CoachFeedback {
  status: "accepted" | "unverified" | "retry";
  message: string;
  response: string;
  source: CoachSource;
  day: string;
  hints: 0 | 1 | 2;
  retries: number;
  modality: "write" | "speak";
}
export interface CoachSession {
  id: number;
  expressionId: ExpressionId;
  taskId: string;
  day: string;
  completedDay: string | null;
  modality: "write" | "speak";
  draft: string;
  hints: 0 | 1 | 2;
  retries: number;
  feedback: CoachFeedback | null;
  complete: boolean;
}
export interface CoachState {
  minutes: 2 | 10 | 20;
  sequence: number;
  active: CoachSession | null;
  history: CoachSession[];
  evidence: CoachEvidence[];
  practiceDays: string[];
}
export type CoachAction =
  | { type: "minutes"; value: 2 | 10 | 20 }
  | { type: "start"; expressionId?: ExpressionId }
  | ({ sessionId: number } & (
      | { type: "draft"; value: string }
      | { type: "modality"; value: "write" | "speak" }
      | { type: "hint"; level: 1 | 2 }
      | { type: "submit"; value?: string; input?: "typed" | "transcript" }
      | { type: "spoken"; assessment: "met" | "retry" | "unsure" }
      | { type: "retry" | "next" }
    ));
export interface CoachLibraryRow extends CoachExpression {
  stage: "unseen" | "contact" | "helped" | "independent";
  dueDay: string | null;
  interval: number;
  lastDay: string | null;
  attempts: number;
  helped: number;
  independent: number;
  speaking: number;
  textChecks: number;
  selfChecks: number;
  transcribed: number;
  contexts: string[];
}
export interface DailyCoachPlan {
  minutes: 2 | 10 | 20;
  day: string;
  complete: boolean;
  reviewTarget: number;
  conversationTarget: number;
  reviewDone: number;
  conversationDone: number;
  review: { expressionId: ExpressionId; reason: string } | null;
  conversation: { scenarioId: ScenarioId; reason: string } | null;
  resumeReview: boolean;
  resumeConversation: boolean;
}
