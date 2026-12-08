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
