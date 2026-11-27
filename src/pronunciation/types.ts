export type PronunciationKind = "word" | "sentence";
export type PronunciationProvider = "azure" | "local";
export type PronunciationConsentVersion =
  | "azure-pronunciation-v1"
  | "local-pronunciation-v1";
export type ComparisonStatus = "matched" | "review" | "uncertain";

export interface PronunciationCapabilities {
  enabled: boolean;
  reason: "not_configured" | "quota_reached" | null;
  provider: PronunciationProvider;
  locale: "en-US";
  maxSeconds: 30;
  maxReferenceChars: 500;
  maxWords: 60;
  consentVersion: PronunciationConsentVersion;
}

export interface PronunciationWord {
  word: string;
  accuracy: number | null;
  errorType: "None" | "Mispronunciation" | "Omission" | "Insertion" | "Unknown";
  phonemes: { phoneme: string; accuracy: number | null }[];
  comparison?: {
    status: ComparisonStatus;
    expected: string[];
    heard: string[];
  };
}

export interface PronunciationResult {
  id: string;
  provider: PronunciationProvider;
  locale: "en-US";
  referenceText: string;
  recognizedText: string;
  kind: PronunciationKind;
  status: "assessed" | "unrecognized";
  scores: {
    accuracy: number | null;
    fluency: number | null;
    completeness: number | null;
    pronunciation: number | null;
  };
  words: PronunciationWord[];
  comparison?: { status: ComparisonStatus; method: "phoneme-comparison-v1" };
}

export interface PronunciationRequest {
  requestId: string;
  referenceText: string;
  kind: PronunciationKind;
  audioBase64: string;
  consentVersion: PronunciationConsentVersion;
}
