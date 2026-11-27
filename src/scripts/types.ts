export type ScriptSource = "recognition" | "edited" | "typed" | "self";
export interface ScriptAttempt {
  id: string;
  at: string;
  scope: "sentence" | "full";
  index: number | null;
  source: ScriptSource;
  expectedWords: number;
  matchedWords: number;
  missingWords: number;
  extraWords: number;
  changedWords: number;
  /** Explicit learner self-check; a transcript match never implies completion. */
  completed: boolean;
}
export interface ScriptStudy {
  sentenceChecks: number[];
  focusSentences: number[];
  attempts: ScriptAttempt[];
}
export interface ScriptInput {
  title: string;
  text: string;
  study: ScriptStudy;
}
export interface ScriptDocument extends ScriptInput {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
}
export interface ScriptRepository {
  list(): Promise<ScriptDocument[]>;
  create(input: ScriptInput, requestId?: string): Promise<ScriptDocument>;
  update(
    id: string,
    expectedRevision: number,
    input: ScriptInput,
  ): Promise<ScriptDocument>;
  remove(id: string, expectedRevision: number): Promise<void>;
}
export interface ScriptDifference {
  kind: "match" | "missing" | "extra" | "changed";
  expected: string | null;
  actual: string | null;
  expectedIndex: number | null;
  actualIndex: number | null;
}
export interface ScriptComparison {
  tokens: ScriptDifference[];
  expectedWords: number;
  matchedWords: number;
  missingWords: number;
  extraWords: number;
  changedWords: number;
}
