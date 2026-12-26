import { CORE_SIZE, coreBands as vocabBands, seeded } from "./engine";
import type { PlacementResult, VocabBandId } from "./types";

export const PLACEMENT_PER_BAND = 6;

export interface PlacementListening {
  id: number;
  text: string;
  questionZh: string;
  options: string[];
  answer: number;
}

/** Four short passages, slow and simple to natural and dense. Audio: /media/vocab/p/<id>.m4a */
export const placementListening: PlacementListening[] = [
  {
    id: 1,
    text: "Hi, I'm Anna. I'm from Canada. I work in a bank.",
    questionZh: "Anna 在哪里工作？",
    options: ["学校", "银行", "医院"],
    answer: 1,
  },
  {
    id: 2,
    text: "Excuse me, is there a coffee shop near here? Yes. Go straight and turn right. It's next to the bookstore.",
    questionZh: "咖啡店在哪里？",
    options: ["书店旁边", "银行对面", "车站里面"],
    answer: 0,
  },
  {
    id: 3,
    text: "I was going to take the nine o'clock train, but it was cancelled, so I had to wait an hour for the next one.",
    questionZh: "说话的人遇到了什么事？",
    options: [
      "错过火车，改坐了公交",
      "提前一小时到了车站",
      "火车取消，多等了一小时",
    ],
    answer: 2,
  },
  {
    id: 4,
    text: "We'd planned to launch the product this month, but after the test results came in, the team decided to push it back until the problems are fixed.",
    questionZh: "产品发布怎么样了？",
    options: ["推迟到问题解决之后", "本月按计划发布", "已经取消"],
    answer: 0,
  },
];

export interface PlacementSentence {
  id: number;
  zh: string;
  answer: string;
}

export const placementSentences: PlacementSentence[] = [
  { id: 1, zh: "我的名字是 Lin。", answer: "My name is Lin." },
  { id: 2, zh: "你住在哪里？", answer: "Where do you live?" },
  { id: 3, zh: "我通常七点起床。", answer: "I usually get up at seven." },
  {
    id: 4,
    zh: "你能告诉我怎么去那里吗？",
    answer: "Could you tell me how to get there?",
  },
  {
    id: 5,
    zh: "她在这里工作三年了。",
    answer: "She has worked here for three years.",
  },
  {
    id: 6,
    zh: "如果明天下雨，我们就待在家里。",
    answer: "If it rains tomorrow, we will stay at home.",
  },
];

export const sentenceTokens = (sentence: string) =>
  sentence
    .replace(/[.?!,]/g, "")
    .split(/\s+/)
    .filter(Boolean);

export interface PlacementSample {
  /** Ranks tested by sound only, then by sight; no word appears in both. */
  sound: number[];
  sight: number[];
}

/** Random words from every band; a different draw each attempt. */
export function samplePlacement(seed: number): PlacementSample {
  const random = seeded(seed);
  const sound: number[] = [],
    sight: number[] = [];
  for (const band of vocabBands) {
    const picked = new Set<number>();
    while (picked.size < PLACEMENT_PER_BAND * 2)
      picked.add(band.from + Math.floor(random() * (band.to - band.from + 1)));
    const list = [...picked];
    sound.push(...list.slice(0, PLACEMENT_PER_BAND));
    sight.push(...list.slice(PLACEMENT_PER_BAND));
  }
  return { sound, sight };
}

/** `true` correct, `false` wrong, `null` "don't know" (no guessing penalty). */
export type PlacementAnswer = boolean | null;

const wordsPerPart = PLACEMENT_PER_BAND * vocabBands.length;
export const placementTotal =
  2 * wordsPerPart + placementListening.length + placementSentences.length;
/** Questions that need no sound: words by eye and sentences to arrange. */
export const placementTextTotal = wordsPerPart + placementSentences.length;
const phases = ["sound", "sight", "listening", "sentences"] as const;
const textFirst = ["sight", "sentences", "sound", "listening"] as const;

export interface PlacementDraft {
  seed: number;
  phase: (typeof phases)[number] | "result";
  index: number;
  sound: PlacementAnswer[];
  sight: PlacementAnswer[];
  listening: PlacementAnswer[];
  sentences: boolean[];
  built: number[];
  /** Started where sound could not be played: the listening half waits. */
  order?: "text";
  /** The learner has chosen to go on with the listening half. */
  audio?: boolean;
}

/** Only the reading half is answered. Listening is untested, not failed. */
export const readingOnly = (draft: PlacementDraft) =>
  draft.order === "text" && !draft.audio;

export const placementTextAnswered = (
  draft: Pick<PlacementDraft, "sight" | "sentences">,
) => draft.sight.length + draft.sentences.length;

/** Puts listening off in a test already under way. Its answers so far are kept for later. */
export function switchToText(draft: PlacementDraft): PlacementDraft | null {
  if (draft.phase !== "sound" && draft.phase !== "listening") return null;
  return loadDraftAnswers({
    ...draft,
    order: "text",
    audio: undefined,
    built: [],
  });
}

/** How the entry to the level test should describe a saved draft. */
export function placementLabel(draft: PlacementDraft | null): string {
  if (!draft) return `选做定级 · ${placementTotal} 题约 8 分钟，可先做文字题`;
  const answered = draftAnswered(draft);
  const text = placementTextAnswered(draft);
  if (answered === placementTotal) return "查看定级结果";
  if (draft.order === "text" && text === placementTextTotal)
    return draft.audio
      ? `补测听力 · ${placementTotal - answered} 题`
      : "查看文字部分的结果";
  return readingOnly(draft)
    ? `继续定级 · ${text}/${placementTextTotal}`
    : `继续定级 · ${answered}/${placementTotal}`;
}

export const draftAnswered = (draft: PlacementDraft) =>
  draft.sound.length +
  draft.sight.length +
  draft.listening.length +
  draft.sentences.length;

/** Restore only a contiguous sequence of answers, deriving the next question from it. */
export function loadDraftAnswers(value: unknown): PlacementDraft | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as PlacementDraft;
  if (!Number.isSafeInteger(raw.seed)) return null;
  const lengths = {
    sound: wordsPerPart,
    sight: wordsPerPart,
    listening: placementListening.length,
    sentences: placementSentences.length,
  };
  const order = raw.order === "text" ? textFirst : phases;
  const audio = raw.order === "text" && raw.audio === true;
  let phase: PlacementDraft["phase"] = "result";
  let index = 0;
  for (const name of order) {
    const answers = raw[name];
    if (
      !Array.isArray(answers) ||
      answers.length > lengths[name] ||
      answers.some(
        (answer) =>
          typeof answer !== "boolean" &&
          (name === "sentences" || answer !== null),
      )
    )
      return null;
    // Listening answered before switching to the reading half waits for its turn.
    const early =
      raw.order === "text" &&
      (name === "sound" ||
        (name === "listening" && raw.sound.length === lengths.sound));
    if (phase !== "result" && answers.length && !early) return null;
    if (phase === "result" && answers.length < lengths[name]) {
      // The reading half ends in its own result until listening is chosen.
      const listens = name === "sound" || name === "listening";
      if (raw.order === "text" && listens && !audio)
        return raw.built?.length ||
          (raw.listening?.length && raw.sound.length < lengths.sound)
          ? null
          : textResult(raw);
      phase = name;
      index = answers.length;
    }
  }
  const built = raw.built ?? [];
  const size =
    phase === "sentences"
      ? sentenceTokens(placementSentences[index].answer).length
      : 0;
  if (
    !Array.isArray(built) ||
    new Set(built).size !== built.length ||
    built.some((id) => !Number.isInteger(id) || id < 0 || id >= size)
  )
    return null;
  const { seed, sound, sight, listening, sentences } = raw;
  return {
    seed,
    phase,
    index,
    sound,
    sight,
    listening,
    sentences,
    built,
    ...(raw.order === "text" ? { order: "text" as const } : {}),
    ...(audio ? { audio } : {}),
  };
}

const textResult = ({
  seed,
  sound,
  sight,
  listening,
  sentences,
}: PlacementDraft): PlacementDraft => ({
  seed,
  phase: "result",
  index: 0,
  sound,
  sight,
  listening,
  sentences,
  built: [],
  order: "text",
});

export const placementDraftKey = (accountId?: string) =>
  accountId
    ? `lq-vocab-placement-draft:${accountId}`
    : "lq-vocab-placement-draft";

export function loadPlacementDraft(accountId?: string): PlacementDraft | null {
  const draftKey = placementDraftKey(accountId);
  // Older builds used sessionStorage. A session fallback also works in private windows.
  for (const store of ["sessionStorage", "localStorage"] as const) {
    try {
      const draft = loadDraftAnswers(
        JSON.parse(window[store].getItem(draftKey) ?? "null"),
      );
      if (draft) return draft;
    } catch {
      /* Storage may be disabled or data malformed. */
    }
  }
  return null;
}

export function savePlacementDraft(draft: PlacementDraft, accountId?: string) {
  const draftKey = placementDraftKey(accountId);
  for (const store of ["localStorage", "sessionStorage"] as const) {
    try {
      window[store].setItem(draftKey, JSON.stringify(draft));
      if (store === "localStorage") {
        try {
          window.sessionStorage.removeItem(draftKey);
        } catch {
          /* Not available. */
        }
      }
      return store;
    } catch {
      /* Try the next available store. */
    }
  }
  return null;
}

export function clearPlacementDraft(accountId?: string) {
  const draftKey = placementDraftKey(accountId);
  for (const store of ["localStorage", "sessionStorage"] as const) {
    try {
      window[store].removeItem(draftKey);
    } catch {
      /* Storage unavailable. */
    }
  }
}

function bandRates(
  ranks: number[],
  answers: PlacementAnswer[],
): Record<VocabBandId, number> {
  const rates = {} as Record<VocabBandId, number>;
  for (const band of vocabBands) {
    let total = 0,
      right = 0,
      wrong = 0;
    ranks.forEach((rank, index) => {
      if (rank < band.from || rank > band.to) return;
      total++;
      if (answers[index] === true) right++;
      else if (answers[index] === false) wrong++;
    });
    // Four options: a wrong pick suggests guessing, so discount a third of a right answer for each.
    rates[band.id] = total ? Math.max(0, (right - wrong / 3) / total) : 0;
  }
  return rates;
}

function estimate(rates: Record<VocabBandId, number>): number {
  const total = vocabBands.reduce(
    (sum, band) => sum + (band.to - band.from + 1) * rates[band.id],
    0,
  );
  return Math.min(CORE_SIZE, Math.round(total / 50) * 50);
}

export function scorePlacement(input: {
  sample: PlacementSample;
  sound: PlacementAnswer[];
  sight: PlacementAnswer[];
  listening: PlacementAnswer[];
  sentences: boolean[];
  at: string;
}): PlacementResult {
  const soundRates = bandRates(input.sample.sound, input.sound);
  const sightRates = bandRates(input.sample.sight, input.sight);
  // Start new words at the first band the learner does not yet mostly recognise by sight.
  const band = vocabBands.find((item) => sightRates[item.id] < 0.7);
  return {
    at: input.at,
    heard: estimate(soundRates),
    seen: estimate(sightRates),
    listening: {
      answered: input.listening.length,
      correct: input.listening.filter((value) => value === true).length,
    },
    sentences: {
      answered: input.sentences.length,
      correct: input.sentences.filter(Boolean).length,
    },
    startRank: band ? band.from : vocabBands[vocabBands.length - 1].from,
  };
}
