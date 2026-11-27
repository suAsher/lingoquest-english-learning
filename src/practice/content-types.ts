/** Authored language content, independent of persisted learner evidence. */
export interface PracticeExpression {
  phraseId: string;
  english: string;
  meaning: string;
  tip: string;
}

export interface PracticeTurn {
  id: string;
  phraseId: string;
  situation: string;
  partner: string;
  intent: string;
  accepted: string[];
  focus: string;
  omission: { example: string; reason: string };
  success: string;
}

export interface PracticeUnit {
  id: string;
  version: 1;
  title: string;
  goal: string;
  prerequisites: string[];
  expressions: PracticeExpression[];
  dialogue: { speaker: string; en: string; zh: string }[];
  listen: {
    prompt: string;
    options: string[];
    answer: string;
    explanation: string;
  };
  guided: PracticeTurn[];
  challenge: PracticeTurn[];
  transfer: PracticeTurn[];
}
