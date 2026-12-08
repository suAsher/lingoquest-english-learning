/** AI role-play. AI output is advice with quoted evidence, never a score or level. */
export type RoleplayScenarioId =
  | "coffee-order"
  | "ask-directions"
  | "hotel-checkin"
  | "new-neighbor"
  | "doctor-visit"
  | "return-item"
  | "restaurant-booking"
  | "job-interview"
  | "onboarding-call"
  | "gpu-options"
  | "incident-update"
  | "clarify-request"
  | "pricing-pushback"
  | "qbr-summary";

export type RoleplaySource = "typed" | "transcript" | "edited";
export type ObjectiveStatus = "open" | "likely_met";
export type SuggestionCategory =
  | "grammar"
  | "word_choice"
  | "naturalness"
  | "politeness"
  | "missing_info";

export interface RoleplayObjective {
  id: string;
  zh: string;
  en: string;
}

export interface RoleplayScenario {
  id: RoleplayScenarioId;
  titleZh: string;
  /** Fictional person only; no real customer data ships with the app. */
  partner: { name: string; roleEn: string; personaEn: string };
  goalZh: string;
  objectives: RoleplayObjective[];
  /** Fixed opening line so starting a session never calls the model. */
  starterEn: string;
  keyExpressions: string[];
  level: "A2" | "B1" | "B2";
  /** Everyday life or the learner's workplace; decides the group and the learner's part. */
  category: "daily" | "work";
  /** Who the learner plays, in English, e.g. "a customer ordering coffee". */
  learnerRoleEn: string;
}

export interface RoleplayTurn {
  id: string;
  role: "user" | "partner";
  text: string;
  source?: RoleplaySource;
  at: string;
}

export interface RoleplayDebrief {
  objectives: { id: string; met: boolean; evidence: string | null }[];
  suggestions: {
    original: string;
    better: string;
    whyZh: string;
    category: SuggestionCategory;
  }[];
  expressions: { en: string; zh: string; example: string }[];
  summaryZh: string;
}

export interface RoleplaySession {
  id: string;
  scenarioId: RoleplayScenarioId;
  status: "active" | "finished";
  turns: RoleplayTurn[];
  objectives: Record<string, ObjectiveStatus>;
  debrief: RoleplayDebrief | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoleplaySummary {
  id: string;
  scenarioId: RoleplayScenarioId;
  status: "active" | "finished";
  userTurns: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoleplayCapabilities {
  enabled: boolean;
  reason: "not_configured" | "quota_reached" | null;
  remainingTurns: number;
  dailyTurns: number;
  consentVersion: string;
  maxUserTurns: number;
  maxTurnChars: number;
}

export type CardRecall = "recalled" | "partial" | "forgot";

export interface PersonalCard {
  id: string;
  en: string;
  zh: string;
  example: string;
  origin: { scenarioId: RoleplayScenarioId; sessionId: string };
  srs: {
    interval: number;
    dueDay: string;
    lastDay: string | null;
    reviews: number;
  };
  createdAt: string;
}

export interface CardDeck {
  cards: PersonalCard[];
  revision: number;
}
